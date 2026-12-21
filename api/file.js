import {get, head} from '@vercel/blob';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {database} from '../lib/db.js';
import {reply, failure, method} from '../lib/http.js';
import {validMediaId, mediaTypes} from '../lib/validation.js';

async function findAttachment(id) {
  const sql = database();
  const rows = await sql`SELECT item FROM portfolio_entries
    CROSS JOIN LATERAL jsonb_array_elements(document->'media') AS item
    WHERE item->>'id' = ${id} LIMIT 1`;
  return rows[0]?.item;
}

function byteRange(value, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(value);
  if (!match || (!match[1] && !match[2])) return null;
  let start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  let end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (![start, end].every(Number.isSafeInteger) || start < 0 || start > end || start >= size) return null;
  return {start, end};
}

export function createFileHandler({lookup = findAttachment, headBlob = head, getBlob = get} = {}) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.method !== 'GET' && req.method !== 'HEAD') return method(res, 'GET, HEAD');
    const id = req.query.id;
    if (!validMediaId(id)) return reply(res, 404, {error: 'File not found.'});
    try {
      // Recheck publication on every request, including video ranges and HEAD requests.
      const attachment = await lookup(id);
      if (!attachment) return reply(res, 404, {error: 'File not found.'});
      let metadata;
      try { metadata = await headBlob(id); }
      catch (error) {
        if (error.name === 'BlobNotFoundError') return reply(res, 404, {error: 'File not found.'});
        throw error;
      }
      const range = req.method === 'GET' && req.headers.range ? byteRange(req.headers.range, metadata.size) : undefined;
      if (range === null) {
        res.setHeader('Content-Range', `bytes */${metadata.size}`);
        return res.status(416).end();
      }
      const inline = /\.(jpg|jpeg|png|webp|gif|mp4|webm)$/.test(id);
      const filename = encodeURIComponent(attachment.name).replace(/['()*]/g, char => '%' + char.charCodeAt(0).toString(16));
      const headers = {
        'Content-Type': mediaTypes[id.split('.').pop()],
        'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${filename}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': range ? range.end - range.start + 1 : metadata.size,
      };
      if (range) headers['Content-Range'] = `bytes ${range.start}-${range.end}/${metadata.size}`;
      if (req.method === 'HEAD') {
        for (const [key, value] of Object.entries(headers)) res.setHeader(key, value);
        return res.status(200).end();
      }
      const blob = await getBlob(id, {
        access: 'private',
        ...(range ? {headers: {Range: `bytes=${range.start}-${range.end}`}} : {}),
      });
      if (!blob) return reply(res, 404, {error: 'File not found.'});
      if (!blob.stream || (range && blob.headers.get('content-range') !== headers['Content-Range'])) {
        await blob.stream?.cancel();
        throw new Error('Unexpected storage response.');
      }
      for (const [key, value] of Object.entries(headers)) res.setHeader(key, value);
      res.status(range ? 206 : 200);
      // Stream files without buffering them or exposing the private storage URL/token.
      await pipeline(Readable.fromWeb(blob.stream), res);
    } catch (error) {
      if (res.headersSent) {res.destroy(error); return;}
      return failure(res, error);
    }
  };
}
export default createFileHandler();
