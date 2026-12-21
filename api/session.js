import {authorize, reply, failure, method} from '../lib/http.js';
export default function handler(req, res) {
  if (req.method !== 'POST') return method(res, 'POST');
  try { authorize(req); return reply(res, 200, {authenticated: true}); }
  catch (error) { return failure(res, error); }
}
