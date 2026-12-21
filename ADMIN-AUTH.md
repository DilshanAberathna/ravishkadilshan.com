# Single-administrator authentication

Only **ravishkaoffc@gmail.com**, verified by Google, may administer this site. Public portfolio pages, published content, and published media remain public. Sign in with a registered FIDO2 security key or passkey. Google sign-in plus an Authenticator code provides backup access.

This replaces the old admin-key login. `PORTFOLIO_ADMIN_TOKEN` no longer grants access.

## Configure before merging/deploying

1. Back up the database. In Neon, select the same database and branch used by the production `DATABASE_URL`. Apply **auth-schema.sql once**. It adds namespaced `portfolio_auth_*` tables and indexes; it does not modify `portfolio_entries`. Test on an isolated database branch first if it contains production data. Keep `schema.sql` applied as well.
2. In [Google Cloud Console](https://console.cloud.google.com/), create or select a project. Open **Google Auth Platform** (or **APIs & Services → OAuth consent screen**).
3. Configure the app name and support/contact email. Select an external audience for a personal Gmail account. While the app is in Testing, add **ravishkaoffc@gmail.com** as a test user. Use only basic sign-in scopes: `openid`, `email`, and `profile`.
4. Under **Clients / Credentials**, create an **OAuth client ID → Web application**.
5. Add the authorized JavaScript origin `https://ravishkadilshan.com` and this exact authorized redirect URI:

   ```text
   https://ravishkadilshan.com/api/auth/callback/google
   ```

6. Add these Vercel **Production** environment variables:

   | Name | Value | Type |
   | --- | --- | --- |
   | `BETTER_AUTH_URL` | `https://ravishkadilshan.com` | Config |
   | `BETTER_AUTH_SECRET` | A fresh random value from `openssl rand -hex 32` | Secret |
   | `GOOGLE_CLIENT_ID` | Google Web application client ID | Config |
   | `GOOGLE_CLIENT_SECRET` | Google Web application client secret | Secret |

   Keep `DATABASE_URL` and the private store's `BLOB_READ_WRITE_TOKEN`. Do not put secrets in GitHub, browser code, or chat. Do not casually rotate `BETTER_AUTH_SECRET` after enrollment: it protects sessions and encrypted Authenticator secrets. Keep a secure backup in your password manager.
7. Merge the authentication PR and redeploy. Once the new flow works, remove the unused `PORTFOLIO_ADMIN_TOKEN` variable.

## First sign-in and enrollment

1. Open **https://ravishkadilshan.com/admin/**. Use this canonical address for authentication; the admin at `www` redirects here.
2. Select **Continue with Google**, and choose **ravishkaoffc@gmail.com**.
3. Select **Set up Google Authenticator**. Scan the QR code in Google Authenticator or enter the setup key manually. Save a private backup of the setup key for recovery.
4. Enter the six-digit code and select **Verify code** to open the editor.

5. Select **Add a FIDO2 security key or passkey** in the workspace. Follow the device prompt to register a discoverable credential with user verification.

## Later sign-ins

Choose **Sign in with security key or passkey**. Your device verifies you locally. If the key is unavailable, choose **Continue with Google** and enter the current code from your Authenticator entry. A session lasts up to eight hours. Sign out to end it sooner. Existing Authenticator enrollments continue to work after upgrading. Sign in again after the update.

## Cloudflare

Keep SSL/TLS **Full (strict)**. Exclude `/api/*` and `/admin/*` from cache-everything rules. Authentication responses use `Cache-Control: no-store`. Leave `/media/*` uncached as described in DEPLOYMENT.md. Do not challenge/block the Google callback using a rule that breaks OAuth redirects. Use one canonical authentication origin; do not wildcard-trust all preview hosts.

## Preview and verification

Use a separate database branch, OAuth redirect URI, `BETTER_AUTH_URL`, and Blob store for previews.

Run `npm test` and `npm run build`. To test Authenticator enrollment and sign-in in headless Chromium, run:

```sh
CHROMIUM_EXECUTABLE=/usr/bin/chromium npm run test:auth-browser
```

The browser test uses an isolated database and a seeded Google identity. Complete Google consent on the production domain to verify the live callback.

## If login says authentication failed

A 503 response from `/api/session` means the server cannot start authentication. Check that `DATABASE_URL`, `BETTER_AUTH_SECRET` (at least 32 characters), `GOOGLE_CLIENT_ID`, and `GOOGLE_CLIENT_SECRET` exist in Vercel **Production**, then redeploy. The endpoint lists missing or invalid variable names; it never returns their secret values. `BETTER_AUTH_URL` should be `https://ravishkadilshan.com`.

After setup, a database error can mean `auth-schema.sql` has not been applied to the database used by `DATABASE_URL`. A Google redirect error means the OAuth redirect URI must exactly match `https://ravishkadilshan.com/api/auth/callback/google`. While the Google app is in Testing, add the administrator Gmail as a test user.
