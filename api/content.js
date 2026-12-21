import {head} from '@vercel/blob';
import {content, updateContent} from '../lib/db.js';
import {authorize, reply, failure, method} from '../lib/http.js';
import {validateEntry} from '../lib/validation.js';
export function createContentHandler({authorizeRequest = authorize} = {}) {
  return async function handler(req, res) {
    try {
      if (req.method === 'GET') return reply(res, 200, await content());
      if (req.method !== 'POST') return method(res, 'GET, POST');
      await authorizeRequest(req);
      if (!req.headers['content-type']?.startsWith('application/json')) return reply(res, 415, {error: 'JSON required.'});
      if (Number(req.headers['content-length']) > 150000) return reply(res, 413, {error: 'Entry is too large.'});
      const payload = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      if (Buffer.byteLength(JSON.stringify(payload) ?? '') > 150000) return reply(res, 413, {error: 'Entry is too large.'});
      const entry = validateEntry(payload);
      if (payload.action === 'publish') {
        try { await Promise.all(entry.media.map(item => head(item.id))); }
        catch { return reply(res, 400, {error: 'An attachment is missing. Upload it again.'}); }
      }
      return reply(res, 200, await updateContent(payload.action, entry));
    } catch (error) {
      if (error instanceof SyntaxError) return reply(res, 400, {error: 'Invalid JSON.'});
      return failure(res, error);
    }
  };
}

export default createContentHandler();
