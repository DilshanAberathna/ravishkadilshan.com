import {head} from '@vercel/blob';
import {database} from '../lib/db.js';
import {reply, failure, method} from '../lib/http.js';
import {validMediaId} from '../lib/validation.js';
export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return method(res, 'GET, HEAD');
  const id = req.query.id;
  if (!validMediaId(id)) return reply(res, 404, {error: 'File not found.'});
  try {
    const sql = database();
    const rows = await sql`SELECT 1 FROM portfolio_entries WHERE document->'media' @> ${JSON.stringify([{id}])}::jsonb LIMIT 1`;
    if (!rows.length) return reply(res, 404, {error: 'File not found.'});
    let blob;
    try { blob = await head(id); } catch { return reply(res, 404, {error: 'File not found.'}); }
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const imageOrVideo = /\.(jpg|jpeg|png|webp|gif|mp4|webm)$/.test(id);
    return res.redirect(307, imageOrVideo ? blob.url : blob.downloadUrl);
  } catch (error) { return failure(res, error); }
}
