import {betterAuth} from 'better-auth';
import {twoFactor} from 'better-auth/plugins';
import {passkey} from '@better-auth/passkey';
import {APIError, createAuthMiddleware, getSessionFromCtx, isAPIError} from 'better-auth/api';
import {Pool} from 'pg';
import {attachDatabasePool} from '@vercel/functions';
import {ADMIN_EMAIL, hasMfa, isOwner} from './auth-policy.js';

const allowed = new Set([
  '/sign-in/social', '/get-session', '/sign-out', '/error',
  '/passkey/generate-register-options', '/passkey/verify-registration',
  '/passkey/generate-authenticate-options', '/passkey/verify-authentication', '/passkey/list-user-passkeys',
  '/two-factor/enable', '/two-factor/verify-totp',
]);
const enrollment = new Set(['/passkey/generate-register-options', '/passkey/verify-registration', '/two-factor/enable']);
export async function factors(context, userId) {
  const where = [{field: 'userId', value: userId}];
  const [keys, totp] = await Promise.all([
    context.adapter.findMany({model: 'passkey', where}),
    context.adapter.findOne({model: 'twoFactor', where}),
  ]);
  return {passkeys: keys.length, authenticator: totp?.verified === true};
}
export function authOptions(database, overrides = {}) {
  const baseURL = process.env.BETTER_AUTH_URL || 'https://ravishkadilshan.com';
  return {
    appName: 'Ravishka Portfolio Admin', baseURL, basePath: '/api/auth', database,
    secret: process.env.BETTER_AUTH_SECRET,
    trustedOrigins: [new URL(baseURL).origin],
    emailAndPassword: {enabled: false},
    socialProviders: {google: {
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      prompt: 'select_account',
    }},
    user: {modelName: 'portfolio_auth_user', changeEmail: {enabled: false}, deleteUser: {enabled: false}},
    account: {modelName: 'portfolio_auth_account', accountLinking: {enabled: false}},
    verification: {modelName: 'portfolio_auth_verification'},
    session: {
      modelName: 'portfolio_auth_session', expiresIn: 8 * 60 * 60, disableSessionRefresh: true,
      cookieCache: {enabled: false},
      additionalFields: {adminMfaAt: {type: 'date', required: false, input: false}},
    },
    advanced: {useSecureCookies: baseURL.startsWith('https:'), cookiePrefix: 'portfolio-admin'},
    rateLimit: {enabled: true, storage: 'database', modelName: 'portfolio_auth_rate_limit',
      window: 60, max: 60, customRules: {'/two-factor/verify-totp': {window: 60, max: 5}}},
    databaseHooks: {
      user: {
        create: {before: async user => {
          if (!isOwner(user)) throw new APIError('FORBIDDEN', {message: 'This site has one administrator.'});
          return {data: user};
        }},
        update: {before: async user => {
          if ((user.email && user.email.toLowerCase() !== ADMIN_EMAIL) || user.emailVerified === false) {
            throw new APIError('FORBIDDEN', {message: 'Administrator identity cannot be changed.'});
          }
          return {data: user};
        }},
      },
    },
    plugins: [
      passkey({rpID: new URL(baseURL).hostname, rpName: 'Ravishka Portfolio Admin', origin: new URL(baseURL).origin,
        authenticatorSelection: {residentKey: 'required', userVerification: 'required'},
        schema: {passkey: {modelName: 'portfolio_auth_passkey'}}}),
      twoFactor({issuer: 'Ravishka Portfolio Admin', allowPasswordless: true,
        schema: {twoFactor: {modelName: 'portfolio_auth_two_factor'}}}),
    ],
    hooks: {
      before: createAuthMiddleware(async ctx => {
        // Better Auth exposes the matched route template to hooks, not the URL path.
        const googleCallback = ctx.path === '/callback/:id' && ctx.params?.id === 'google';
        if (!allowed.has(ctx.path) && !googleCallback) throw new APIError('NOT_FOUND', {message: 'Endpoint unavailable.'});
        if (ctx.path === '/sign-in/social' && ctx.body?.provider !== 'google') throw new APIError('FORBIDDEN');
        if (enrollment.has(ctx.path) || ctx.path === '/two-factor/verify-totp') {
          const current = await getSessionFromCtx(ctx, {disableCookieCache: true});
          if (!isOwner(current?.user)) throw new APIError('UNAUTHORIZED');
          if (ctx.path === '/two-factor/verify-totp') {
            // Bound retries to the account, not only an IP or one serverless instance.
            const key = `admin-mfa:${current.user.id}:${Math.floor(Date.now() / 60000)}`;
            const where = [{field: 'key', value: key}];
            if (!await ctx.context.adapter.findOne({model: 'rateLimit', where})) {
              try {await ctx.context.adapter.create({model: 'rateLimit', data: {key, count: 0, lastRequest: Date.now()}});}
              catch (error) {if (!await ctx.context.adapter.findOne({model: 'rateLimit', where})) throw error;}
            }
            const budget = await ctx.context.adapter.incrementOne({model: 'rateLimit', where, increment: {count: 1}});
            if (!budget || budget.count > 5) throw new APIError('TOO_MANY_REQUESTS', {message: 'Wait a minute before trying another code.'});
          }
          const configured = await factors(ctx.context, current.user.id);
          if (enrollment.has(ctx.path) && (configured.passkeys || configured.authenticator) && !hasMfa(current.session)) {
            throw new APIError('FORBIDDEN', {message: 'Verify an existing factor before adding another.'});
          }
          if (ctx.path === '/two-factor/enable' && ctx.body?.method && ctx.body.method !== 'totp') throw new APIError('FORBIDDEN');
        }
      }),
      after: createAuthMiddleware(async ctx => {
        const result = ctx.context.returned;
        if (!result || isAPIError(result)) return;
        if (ctx.path === '/passkey/verify-authentication' || ctx.path === '/two-factor/verify-totp') {
          const token = ctx.context.newSession?.session.token || result.session?.token || result.token;
          if (token && isOwner(result.user)) {
            await ctx.context.internalAdapter.updateSession(token, {adminMfaAt: new Date()});
          }
        }
        if (ctx.path === '/passkey/verify-registration' && result.credentialID) {
          const current = ctx.context.newSession || await getSessionFromCtx(ctx, {disableCookieCache: true});
          if (isOwner(current?.user)) await ctx.context.internalAdapter.updateSession(current.session.token, {adminMfaAt: new Date()});
        }
      }),
    },
    ...overrides,
  };
}
let instance;
export function authConfigurationIssues(env = process.env) {
  const missing = ['DATABASE_URL', 'BETTER_AUTH_SECRET', 'GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET']
    .filter(name => typeof env[name] !== 'string' || !env[name].trim());
  if (env.BETTER_AUTH_SECRET?.trim() && env.BETTER_AUTH_SECRET.length < 32) missing.push('BETTER_AUTH_SECRET (at least 32 characters)');
  return missing;
}
export function getAuth() {
  const issues = authConfigurationIssues();
  if (issues.length) {
    throw Object.assign(new Error('Authentication setup is incomplete. Check Production settings: ' + issues.join(', ') + '.'), {status: 503});
  }
  if (!instance) {
    const pool = new Pool({connectionString: process.env.DATABASE_URL, max: 3, idleTimeoutMillis: 10000, connectionTimeoutMillis: 10000});
    pool.on('error', () => {});
    if (process.env.VERCEL) attachDatabasePool(pool);
    instance = betterAuth(authOptions(pool));
  }
  return instance;
}
