import {fromNodeHeaders} from 'better-auth/node';
import {getAuth, factors} from '../lib/auth.js';
import {assertAdmin, hasMfa} from '../lib/auth-policy.js';
import {reply, failure, method} from '../lib/http.js';
export default async function handler(req, res) {
  if (req.method !== 'GET') return method(res, 'GET');
  try {
    const auth = getAuth();
    const current = await auth.api.getSession({headers: fromNodeHeaders(req.headers)});
    const origin = new URL(auth.options.baseURL).origin;
    if (!current) return reply(res, 200, {authenticated: false, origin});
    assertAdmin(current, {requireMfa: false});
    const configured = await factors(await auth.$context, current.user.id);
    return reply(res, 200, {authenticated: true, verified: hasMfa(current.session), origin,
      email: current.user.email, ...configured});
  } catch (error) { return failure(res, error); }
}
