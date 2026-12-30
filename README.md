# Rawishka Dilshan’s security portfolio

The homepage presents security projects, interactive HTTP examples, field notes, and a command-line profile. The public interface uses a black background and cobalt accents. Monospaced text uses Monofrik when installed locally and the bundled Inconsolata fallback.

Run `npm ci` and `npm run build` to generate the static deployment in `public/`. The homepage also works from a local HTTP server with its built-in content when the publishing API is unavailable.

## Local publishing

Run `python3 server.py` from this folder. Open http://127.0.0.1:4173/admin/ to save, publish, or unpublish content. The admin keeps drafts in the browser and saves published entries in `.portfolio-published.json` beside the project folder. Open http://127.0.0.1:4173/ to review published changes.

The publishing server binds to loopback and checks the request origin. It is a local editing service. A hosted admin needs authentication and a deployment-specific storage setup.

## Administrator authentication

See [ADMIN-AUTH.md](ADMIN-AUTH.md) for FIDO2 administrator sign-in and the Google Authenticator backup. The old admin-key login has been replaced.

## Vercel hosting

See [DEPLOYMENT.md](DEPLOYMENT.md) for the hosted backend, admin sign-in, persistent content and media, local content import, and Cloudflare DNS cutover. The hosted frontend is built with `npm run build`; published entries use Neon and uploads use Vercel Blob. The local Python server remains available for local editing.
