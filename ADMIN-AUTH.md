# Single-administrator authentication

Only **ravishkaoffc@gmail.com**, verified by Google, may administer this site. Public portfolio pages, published content, and published media remain public. Publishing and upload tokens require an authenticated session with a verified security key/passkey or Authenticator code. Both a key and Authenticator backup must be enrolled before the editor opens.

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

The Neon managed Auth service is not required: this app hosts Better Auth on Vercel because it needs passkeys and TOTP. The app uses ordinary Postgres tables on the existing Neon database. No new provider or database project is provisioned by this change.

## First sign-in and enrollment

1. Open **https://ravishkadilshan.com/admin/**. Use this canonical address for authentication; the admin at `www` redirects here.
2. Select **Continue with Google**, and choose **ravishkaoffc@gmail.com**.
3. Select **Register a security key or passkey**. Use a FIDO2 security key with a PIN, or a device passkey with biometric/PIN verification. Browser user verification and a resident credential are required. A touch-only U2F key without user verification is insufficient.
4. Select **Set up Google Authenticator backup**. Scan the QR code in Google Authenticator, or enter the displayed setup key as a time-based key. Keep that key private.
5. Enter the current six-digit code. The editor opens only once both methods are enrolled and the session is verified.
6. Publish a test entry, upload an image/video, then unpublish it. Confirm public portfolio browsing does not require login.

Use a trusted device for first enrollment. The initially authorized Google session can set up the first factor. Once any factor exists, adding another requires verification with an existing factor; Google sign-in alone cannot reset or replace them.

## Later sign-ins

- **Primary:** choose **Use security key or passkey**. No repeated Google sign-in is needed for the enrolled key, whose identity is tied to the sole administrator account.
- **Backup:** choose **Continue with Google**, then enter a code from the previously enrolled Google Authenticator. Google login alone cannot publish or upload.
- Sessions expire after eight hours. Signing out revokes the server session. Reloading retains a valid session through an HttpOnly session cookie.
- To enroll an additional spare key, verify your current key or Authenticator first, then select **Register a security key or passkey**.

Automatic factor deletion/reset and public registration are intentionally unavailable. Better Auth may return emergency codes during TOTP enrollment, but this app does not expose a recovery-code login endpoint. If both your keys and Authenticator are lost, use your backed-up setup key/spare key; otherwise an owner-controlled database recovery procedure is required. Do not weaken the server allowlist or restore the old bearer-token login as a shortcut.

A public admin HTML shell is not permission to edit: every publishing request and upload-token request independently checks the server session, verified administrator email, MFA timestamp, enrolled factors, and request origin. Non-owner identities cannot be created, and unsupported identity-management endpoints are blocked.

## Cloudflare

Keep SSL/TLS **Full (strict)**. Exclude `/api/*` and `/admin/*` from cache-everything rules. Authentication responses use `Cache-Control: no-store`. Leave `/media/*` uncached as described in DEPLOYMENT.md. Do not challenge/block the Google callback using a rule that breaks OAuth redirects. Use one canonical authentication origin; do not wildcard-trust all preview hosts.

## Preview and verification

Use a separate database branch, OAuth redirect URI, `BETTER_AUTH_URL`, and Blob store for previews. Passkeys are bound to the host where they are registered; a preview enrollment does not register a production passkey.

Run `npm test` and `npm run build`. To test real WebAuthn ceremonies in headless Chromium, run:

```sh
CHROMIUM_EXECUTABLE=/usr/bin/chromium npm run test:auth-browser
```

The browser test uses an isolated embedded Postgres database and a virtual FIDO2 security key. It seeds a verified Google identity; it does not authenticate a real Google account. Tests cover actual passkey registration/sign-in, TOTP enrollment and verification, blocked Google-only access, non-owner rejection, expired MFA, sign-out, request origin checks, and private media behavior. Real Google consent/callback, your hardware key, and production secrets still need the live enrollment checks above.

## If login says authentication failed

A 503 response from `/api/session` means the server cannot start authentication. Check that `DATABASE_URL`, `BETTER_AUTH_SECRET` (at least 32 characters), `GOOGLE_CLIENT_ID`, and `GOOGLE_CLIENT_SECRET` exist in Vercel **Production**, then redeploy. The endpoint lists missing or invalid variable names; it never returns their secret values. `BETTER_AUTH_URL` should be `https://ravishkadilshan.com`.

After setup, a database error can mean `auth-schema.sql` has not been applied to the database used by `DATABASE_URL`. A Google redirect error means the OAuth redirect URI must exactly match `https://ravishkadilshan.com/api/auth/callback/google`. While the Google app is in Testing, add the administrator Gmail as a test user.
