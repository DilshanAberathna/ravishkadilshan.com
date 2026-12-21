import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {betterAuth} from 'better-auth';
import {serializeSignedCookie} from 'better-call';
import {createOTP} from '@better-auth/utils/otp';
import {base32} from '@better-auth/utils/base32';
import {authDatabase} from '../test-support/auth-db.js';
import {authOptions, authConfigurationIssues} from '../lib/auth.js';
import {createAuthorizer} from '../lib/http.js';
import {createContentHandler} from '../api/content.js';
import {ADMIN_EMAIL} from '../lib/auth-policy.js';
const secret = 'test-only-auth-secret-generated-for-integration-tests-123456789';
const origin = 'http://localhost:3000';
const {pg, db} = authDatabase();
let auth, context, user, cookie, session;
const authorize = createAuthorizer(() => auth);
async function call(path, body, currentCookie = cookie, ip = '127.0.0.1') {
  const response = await auth.handler(new Request(origin + '/api/auth' + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {origin, cookie: currentCookie || '', 'content-type': 'application/json', 'x-forwarded-for': ip},
    ...(body === undefined ? {} : {body: JSON.stringify(body)}),
  }));
  const setCookies = response.headers.getSetCookie();
  for (const value of setCookies) {
    if (value.startsWith(context.authCookies.sessionToken.name + '=')) cookie = value.split(';')[0];
  }
  let data;
  try {data = await response.json();} catch {data = null;}
  return {response, data};
}
async function sessionCookie(token) {
  return (await serializeSignedCookie(context.authCookies.sessionToken.name, token, secret, {path: '/'})).split(';')[0];
}
function req(overrides = {}) {return {headers: {origin, cookie}, ...overrides};}
before(async () => {
  process.env.BETTER_AUTH_URL = origin;
  await pg.exec(await readFile(new URL('../auth-schema.sql', import.meta.url), 'utf8'));
  auth = betterAuth(authOptions({db, type: 'postgres'}, {
    secret, socialProviders: {google: {clientId: 'test-client', clientSecret: 'test-secret'}},
    logger: {disabled: true},
  }));
  context = await auth.$context;
  user = await context.internalAdapter.createUser({email: ADMIN_EMAIL, emailVerified: true, name: 'Admin'});
  session = await context.internalAdapter.createSession(user.id);
  cookie = await sessionCookie(session.token);
});
after(async () => db.destroy());
test('only the explicitly allowed verified Gmail identity can be created', async () => {
  for (const details of [{email: 'other@gmail.com', emailVerified: true}, {email: ADMIN_EMAIL, emailVerified: false}]) {
    await assert.rejects(context.internalAdapter.createUser({...details, name: 'Other'}));
  }
});
test('signups, passwords and other auth endpoints are unavailable', async () => {
  const {response} = await call('/sign-up/email', {email: 'other@gmail.com', password: 'not-allowed', name: 'Other'});
  assert.ok([403, 404].includes(response.status));
  const forbidden = await call('/update-user', {email: 'other@gmail.com'});
  assert.equal(forbidden.response.status, 404);
});
test('Google session alone and old admin keys cannot authorize writes', async () => {
  await assert.rejects(authorize(req()), {status: 403});
  await assert.rejects(authorize({headers: {origin, authorization: 'Bearer old-admin-key'}}), {status: 401});
  const handler = createContentHandler({authorizeRequest: authorize});
  const response = {setHeader() {}, status(n) {this.statusCode = n; return this;}, json(data) {this.data = data;}};
  await handler({...req(), method: 'POST', body: {action: 'publish', draft: {}}}, response);
  assert.equal(response.statusCode, 403);
});
test('initial Google session can request WebAuthn enrollment with user verification required', async () => {
  const {response, data} = await call('/passkey/generate-register-options');
  assert.equal(response.status, 200, JSON.stringify(data));
  assert.equal(data.authenticatorSelection.userVerification, 'required');
  assert.equal(data.rp.id, 'localhost');
});
test('invalid security-key proof never elevates the Google session', async () => {
  const {response} = await call('/passkey/verify-authentication', {response: {id: 'invalid'}});
  assert.ok(response.status >= 400);
  await assert.rejects(authorize(req()), {status: 403});
});
test('Authenticator enrollment requires proof of a valid code before it is enabled', async () => {
  const enabled = await call('/two-factor/enable', {method: 'totp'});
  assert.equal(enabled.response.status, 200, JSON.stringify(enabled.data));
  assert.ok(enabled.data.totpURI.startsWith('otpauth://'));
  const before = await context.internalAdapter.findSession(session.token);
  assert.ok(!before.user.twoFactorEnabled);
  const bad = await call('/two-factor/verify-totp', {code: 'not-a-code'});
  assert.ok(bad.response.status >= 400);
  await assert.rejects(authorize(req()), {status: 403});
  const setupSecret = base32.decode(new URL(enabled.data.totpURI).searchParams.get('secret'));
  const code = await createOTP(setupSecret).totp();
  const verified = await call('/two-factor/verify-totp', {code});
  assert.equal(verified.response.status, 200, JSON.stringify(verified.data));
  const current = await auth.api.getSession({headers: new Headers({cookie})});
  assert.equal(current.user.twoFactorEnabled, true);
  assert.ok(current.session.adminMfaAt);
  // Publishing still requires a security key enrolled as well as the backup.
  await assert.rejects(authorize(req()), /Finish enrolling/);
});
test('existing-factor configuration cannot be changed by a Google-only session', async () => {
  const weak = await context.internalAdapter.createSession(user.id);
  const weakCookie = await sessionCookie(weak.token);
  const {response} = await call('/passkey/generate-register-options', undefined, weakCookie);
  assert.equal(response.status, 403);
});
test('enrolled owner with a verified session can write, but not from another origin', async () => {
  await context.adapter.create({model: 'passkey', data: {
    name: 'Test fixture', userId: user.id, publicKey: 'fixture-not-used-for-verification',
    credentialID: 'fixture-id', counter: 0, deviceType: 'singleDevice', backedUp: false, createdAt: new Date(),
  }});
  await authorize(req());
  await assert.rejects(authorize({headers: {cookie, origin: 'https://attacker.example'}}), {status: 403});
});
test('signed-out and expired-factor sessions cannot authorize writes', async () => {
  const current = await auth.api.getSession({headers: new Headers({cookie})});
  await context.internalAdapter.updateSession(current.session.token, {adminMfaAt: new Date(Date.now() - 9 * 3600 * 1000)});
  await assert.rejects(authorize(req()), {status: 403});
  await call('/sign-out', {});
  await assert.rejects(authorize(req()), {status: 401});
});

test('Authenticator attempts are limited across different client IPs', async () => {
  const weak = await context.internalAdapter.createSession(user.id);
  const currentCookie = await sessionCookie(weak.token);
  const key = `admin-mfa:${user.id}:${Math.floor(Date.now() / 60000)}`;
  await context.adapter.update({model: 'rateLimit', where: [{field: 'key', value: key}], update: {count: 0}});
  let last;
  for (let i = 0; i < 6; i++) last = await call('/two-factor/verify-totp', {code: 'not-a-code'}, currentCookie, `192.0.2.${i + 1}`);
  assert.equal(last.response.status, 429);
  assert.match(last.data.message, /Wait a minute/);
});

test('configuration diagnostics list missing names without exposing secret values', () => {
  assert.deepEqual(authConfigurationIssues({DATABASE_URL: 'private-db-value', BETTER_AUTH_SECRET: 'short-secret', GOOGLE_CLIENT_ID: '   '}),
    ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET', 'BETTER_AUTH_SECRET (at least 32 characters)']);
});

test('Google OAuth callback reaches state validation instead of being blocked by the route allowlist', async () => {
  const {response, data} = await call('/callback/google?error=access_denied&state=invalid-test-state', undefined, '');
  assert.equal(response.status, 302, JSON.stringify(data));
  assert.ok(response.headers.get('location'));
});
test('other OAuth provider callbacks remain unavailable', async () => {
  const {response} = await call('/callback/github?error=access_denied&state=invalid-test-state', undefined, '');
  assert.equal(response.status, 404);
});
