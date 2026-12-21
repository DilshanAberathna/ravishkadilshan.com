import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {betterAuth} from 'better-auth';
import {toNodeHandler, fromNodeHeaders} from 'better-auth/node';
import {serializeSignedCookie} from 'better-call';
import {createOTP} from '@better-auth/utils/otp';
import {base32} from '@better-auth/utils/base32';
import {authDatabase} from '../test-support/auth-db.js';
import {authOptions, factors} from '../lib/auth.js';
import {ADMIN_EMAIL, hasMfa} from '../lib/auth-policy.js';
const {pg, db} = authDatabase();
const secret = 'browser-test-only-server-secret-123456789-unique-value';
let auth;
let authUnavailable = false;
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path.startsWith('/api/auth/')) return toNodeHandler(auth)(req, res);
  if (path === '/api/session') {
    if (authUnavailable) {res.statusCode = 503; res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify({error: 'Setup incomplete'}));}
    const current = await auth.api.getSession({headers: fromNodeHeaders(req.headers)});
    const config = current ? await factors(await auth.$context, current.user.id) : {};
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({authenticated: !!current, verified: hasMfa(current?.session), origin: auth.options.baseURL, ...config}));
  }
  if (path === '/api/content') {res.setHeader('Content-Type', 'application/json'); return res.end('[]');}
  const filePath = path === '/admin' ? '/admin/index.html' : path;
  const target = resolve('public', '.' + (filePath.endsWith('/') ? filePath + 'index.html' : filePath));
  if (!target.startsWith(resolve('public') + '/')) {res.statusCode = 404; return res.end();}
  try {
    const data = await readFile(target);
    res.setHeader('Content-Type', target.endsWith('.js') ? 'text/javascript' : target.endsWith('.css') ? 'text/css' : target.endsWith('.html') ? 'text/html' : 'application/octet-stream');
    res.end(data);
  } catch {res.statusCode = 404; res.end();}
});
let browser;
try {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://admin.localhost:${server.address().port}`;
  process.env.BETTER_AUTH_URL = origin;
  await pg.exec(await readFile('auth-schema.sql', 'utf8'));
  auth = betterAuth(authOptions({db, type: 'postgres'}, {secret,
    socialProviders: {google: {clientId: 'test', clientSecret: 'test'}}, logger: {disabled: true}}));
  const context = await auth.$context;
  const user = await context.internalAdapter.createUser({email: ADMIN_EMAIL, emailVerified: true, name: 'Admin'});
  const seed = await context.internalAdapter.createSession(user.id);
  const signed = await serializeSignedCookie(context.authCookies.sessionToken.name, seed.token, secret, {path: '/'});
  browser = await chromium.launch({executablePath: process.env.CHROMIUM_EXECUTABLE || '/usr/bin/chromium', headless: true, args: ['--no-sandbox']});
  const page = await browser.newPage();
  await page.goto(origin + '/admin');
  await page.waitForFunction(() => document.body.dataset.authState === 'signed-out');
  assert.equal(await page.locator('.workspace').evaluate(el => getComputedStyle(el).display), 'grid');
  assert.equal(await page.locator('#google-login').isEnabled(), true);
  await page.goto(origin + '/admin/');
  await page.locator('#google-login').waitFor({state: 'visible'});
  await page.waitForFunction(() => document.body.dataset.authState === 'signed-out');
  assert.equal(await page.locator('.workspace aside').isVisible(), false);
  assert.equal(await page.locator('.admin-heading').isVisible(), false);
  assert.equal(await page.locator('.admin-grid').isVisible(), false);
  await page.screenshot({path: '/workspace/admin-login-desktop.png', fullPage: true});
  await page.locator('.theme-toggle').click();
  assert.equal(await page.locator('.workspace aside').isVisible(), false);
  await page.screenshot({path: '/workspace/admin-login-dark.png', fullPage: true});
  await page.locator('.theme-toggle').click();
  await page.setViewportSize({width: 390, height: 844});
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  await page.screenshot({path: '/workspace/admin-login-mobile.png', fullPage: true});
  await page.setViewportSize({width: 1280, height: 900});
  authUnavailable = true;
  await page.reload();
  await page.waitForFunction(() => document.body.dataset.authState === 'error');
  assert.match(await page.locator('#login-status').textContent(), /setup is incomplete/);
  assert.equal(await page.locator('#google-login').isDisabled(), true);
  assert.equal(await page.locator('#passkey-login').count(), 0);
  assert.equal(await page.locator('.workspace aside').isVisible(), false);
  await page.locator('#retry-login').click();
  await page.waitForFunction(() => document.body.dataset.authState === 'error' && !document.querySelector('#retry-login').disabled);
  authUnavailable = false;
  await page.locator('#retry-login').click();
  await page.waitForFunction(() => document.body.dataset.authState === 'signed-out');
  assert.equal(await page.locator('#google-login').isEnabled(), true);
  const noScript = await browser.newContext({javaScriptEnabled: false});
  const staticPage = await noScript.newPage();
  await staticPage.route('**/admin/admin.css*', route => route.abort());
  await staticPage.goto(origin + '/admin');
  assert.equal(await staticPage.locator('.workspace aside').isVisible(), false);
  await noScript.close();
  await page.context().addCookies([{name: context.authCookies.sessionToken.name, value: signed.split(';')[0].split('=').slice(1).join('='), domain: 'admin.localhost', path: '/'}]);
  await page.goto(origin + '/admin/');
  await page.locator('#enable-authenticator').waitFor();
  assert.equal(await page.locator('.admin-grid').isVisible(), false);
  await page.locator('#enable-authenticator').click();
  await page.locator('#totp-qr').waitFor({state: 'visible'});
  assert.equal(await page.locator('#totp-secret').isVisible(), false);
  await page.locator('.setup-key summary').click();
  assert.equal(await page.locator('#totp-secret').isVisible(), true);
  assert.equal(await page.locator('#totp-form button').isDisabled(), true);
  const setupKey = await page.locator('#totp-secret').textContent();
  const code = await createOTP(base32.decode(setupKey)).totp();
  await page.locator('input[name="code"]').fill(code);
  assert.equal(await page.locator('#code-count').textContent(), '6 / 6');
  await page.locator('#totp-form button').click();
  await page.locator('.admin-grid').waitFor({state: 'visible'});
  assert.equal(await page.locator('.workspace aside').isVisible(), true);
  await page.locator('#draft-preview summary').click();
  await page.locator('#editor [name=title]').fill('Preview this draft');
  assert.equal(await page.locator('#draft-preview h3').textContent(), 'Preview this draft');
  await page.locator('#sign-out').click();
  await page.locator('#google-login').waitFor({state: 'visible'});
  assert.equal(await page.locator('.admin-grid').isVisible(), false);
  const googleSession = await context.internalAdapter.createSession(user.id);
  const googleCookie = await serializeSignedCookie(context.authCookies.sessionToken.name, googleSession.token, secret, {path: '/'});
  await page.context().addCookies([{name: context.authCookies.sessionToken.name, value: googleCookie.split(';')[0].split('=').slice(1).join('='), domain: 'admin.localhost', path: '/'}]);
  await page.reload();
  await page.locator('#totp-form').waitFor({state: 'visible'});
  assert.equal(await page.locator('.admin-grid').isVisible(), false);
  const backupCode = await createOTP(base32.decode(setupKey)).totp();
  await page.locator('input[name="code"]').fill(backupCode);
  await page.locator('#totp-form button').click();
  await page.locator('.admin-grid').waitFor({state: 'visible'});
  console.log('PASS: Authenticator enrollment and returning login, editor access, and sign-out in Chromium. Google OAuth identity is seeded in the isolated test database.');
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
  await db.destroy();
}
