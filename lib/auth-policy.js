export const ADMIN_EMAIL = 'ravishkaoffc@gmail.com';
export const TOTP_SESSION_PREFIX = 'totp_';
export const MFA_LIFETIME_MS = 8 * 60 * 60 * 1000;
export function isOwner(user) {
  return user?.email?.toLowerCase() === ADMIN_EMAIL && user.emailVerified === true;
}
export function hasMfa(session, now = Date.now()) {
  const time = new Date(session?.adminMfaAt ?? 0).getTime();
  return session?.token?.startsWith(TOTP_SESSION_PREFIX) && Number.isFinite(time) && time > 0 && time <= now && now - time < MFA_LIFETIME_MS;
}
export function assertAdmin(session, {requireMfa = true} = {}) {
  const expiresAt = new Date(session?.session?.expiresAt ?? 0).getTime();
  if (!isOwner(session?.user) || !Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    throw Object.assign(new Error('Sign in with the administrator Google account.'), {status: 401});
  }
  if (requireMfa && !hasMfa(session.session)) throw Object.assign(new Error('Sign in with your security key or verify a Google Authenticator code.'), {status: 403});
  return session;
}
