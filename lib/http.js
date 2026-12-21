import {timingSafeEqual} from 'node:crypto';
export function authorize(req) {
  const expected = process.env.PORTFOLIO_ADMIN_TOKEN;
  if (!expected || expected.length < 32) throw Object.assign(new Error('Admin access is not configured.'), {status: 503});
  const value = req.headers.authorization ?? '';
  const a = Buffer.from(value);
  const b = Buffer.from('Bearer ' + expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw Object.assign(new Error('Sign in to continue.'), {status: 401});
}
export function reply(res, status, value) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.status(status).json(value);
}
export function failure(res, error) {
  return reply(res, error.status ?? 503, {error: error.status ? error.message : 'Storage is unavailable. Check the deployment configuration.'});
}
export function method(res, allowed) {
  res.setHeader('Allow', allowed);
  return reply(res, 405, {error: 'Method not allowed.'});
}
