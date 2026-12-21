import {fromNodeHeaders} from 'better-auth/node';
import {getAuth, factors} from './auth.js';
import {assertAdmin} from './auth-policy.js';
export function createAuthorizer(authProvider = getAuth) {
  return async function authorizeRequest(req) {
    // Old admin-key headers no longer grant access.
    const auth = authProvider();
    const session = await auth.api.getSession({headers: fromNodeHeaders(req.headers)});
    assertAdmin(session);
    const configured = await factors(await auth.$context, session.user.id);
    if (!configured.passkeys || !configured.authenticator) {
      throw Object.assign(new Error('Finish enrolling your security key and Authenticator backup.'), {status: 403});
    }
    if (req.headers.origin !== new URL(auth.options.baseURL).origin) {
      throw Object.assign(new Error('Request origin is not allowed.'), {status: 403});
    }
    return session;
  };
}
export const authorize = createAuthorizer();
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
