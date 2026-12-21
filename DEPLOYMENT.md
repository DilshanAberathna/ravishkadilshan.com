# Deploy the portfolio on Vercel

The static portfolio and `/admin/` editor are built into `public/`. Vercel serves Node.js functions under `/api/`. Published entries live in Lakebase Postgres on Neon; uploaded files live in a **private Vercel Blob store**. Drafts remain in this browser, as before.

## Configure the services

1. Import `DilshanAberathna/ravishkadilshan.com` into Vercel. To test this migration before merging, deploy the `vercel-backend-migration` branch. Use the repository root, framework preset **Other**, Node.js **24.x**, build command `npm run build`, and output directory `public`. The configuration is also in `vercel.json`.
2. In Neon, select organization `org-square-truth-38595037`, project `jolly-mode-68695802`, and branch `br-shy-hill-bi0dia9g`. Confirm its name and contents before changing it. Apply the version-controlled `schema.sql` to that branch using the SQL editor or a direct connection. It creates a new table and index; it does not replace existing tables. Test the migration on an isolated Neon branch first if this branch already contains production data.
3. Add the branch's pooled connection string as Vercel's secret `DATABASE_URL`. Use the same branch for the schema and connection string. Use a separate database branch for preview deployments that may change content.
4. Create a **private** Vercel Blob store, connect it to this Vercel project, and confirm it supplies `BLOB_READ_WRITE_TOKEN`. Preview deployments should use a separate store where possible.
5. Follow [ADMIN-AUTH.md](ADMIN-AUTH.md) to apply the separate authentication schema and configure Google OAuth, passkeys, and Google Authenticator. Only `ravishkaoffc@gmail.com` is authorized. Set its documented authentication environment variables before deployment.
6. Set the variables for the deployment environment being tested and redeploy. Environment changes do not update an existing deployment.

The current Neon connection was incorrectly scoped to the branch ID as though it were a project ID. Reconnect it with the project ID above before using the integration to apply the schema. No schema was applied by this change.

## Verify before switching DNS

- Open the Vercel deployment URL: the portfolio loads, and `/api/content` returns a JSON array.
- Open `/admin/`, sign in with your enrolled security key or Google plus an Authenticator code, publish a test entry, reload the portfolio, edit the entry, and unpublish it.
- Upload an image, a document, and a video larger than 5 MB (up to 50 MB). Publish their entry and check the portrait/download/video. Files go directly to Blob, bypassing Vercel function request-size limits.
- Sign out, confirm publishing is inaccessible, and confirm an API write without authorization returns 401.

The administrator identity and eight-hour session are managed by Better Auth. Only an MFA-verified session belonging to the sole allowed Gmail account can publish or request upload tokens. See [ADMIN-AUTH.md](ADMIN-AUTH.md) for setup and recovery. The static admin shell is public; the editor and write operations require account authentication.

Files are stored privately. The server streams an attachment through `/media/<id>` only while a published entry references it; visitors never receive a storage token or redirect to a private Blob URL. Published attachments are intentionally viewable by all portfolio visitors. Unpublishing removes access on subsequent requests; already downloaded copies and streams already in progress cannot be recalled. Removing an attachment from a draft does not delete the stored object. Delete obsolete objects from the Blob dashboard when they are no longer referenced by published entries. Video playback and seeking use byte-range responses, and documents retain their original download names.

If you already created a public store, create and connect a private store, replace `BLOB_READ_WRITE_TOKEN` with that private store's token, and re-upload or re-import existing files. Changing code does not make objects in an old public store private. Redeploy after the token changes. Keep preview deployments on their own store/database where possible.

## Existing local content

Published content and uploads from `server.py` are outside the repository, in `.portfolio-published.json` and `.portfolio-media`. They are **not included in a GitHub import**. Back up both before switching. Browser drafts also belong to their current origin and do not follow the domain automatically. You can run the import below locally with the new services configured:

```sh
npm ci
# Set DATABASE_URL and BLOB_READ_WRITE_TOKEN in your shell securely.
node scripts/import-local.mjs /path/to/.portfolio-published.json /path/to/.portfolio-media
```

The import validates entries, uploads attachments with new IDs, and upserts entries without deleting unrelated published content. Run it once and check the result before cutover. A failed import can leave unattached objects in Blob; a rerun can create duplicate assets, but reuses content IDs. Local media paths without valid uploaded files cause the import to stop.

## Point ravishkadilshan.com to Vercel

Cloudflare is authoritative: the observed nameservers were `coleman.ns.cloudflare.com` and `hazel.ns.cloudflare.com`. The apex currently has GitHub Pages' four `185.199.*.153` A records. DNS changes belong in **Cloudflare**, while Namecheap can continue holding the domain registration and pointing its nameservers to Cloudflare.

1. In the Vercel project, add `ravishkadilshan.com` and `www.ravishkadilshan.com` under **Settings → Domains**. Choose the preferred hostname and redirect the other.
2. Copy the exact DNS records and any verification TXT record shown by Vercel. Record values may be specific to the project; do not copy an unrelated project's IP or CNAME.
3. In Cloudflare DNS, replace only the conflicting GitHub Pages A/AAAA/CNAME records at those hostnames with Vercel's requested records. Start with **DNS only** while Vercel verifies the domain and issues TLS. Preserve mail MX, SPF, DKIM, DMARC, and unrelated records.
4. Wait for Vercel to report valid DNS and TLS. Verify both hostnames over HTTPS and repeat the publishing/upload checks through the custom domain.
5. After successful cutover, remove the old custom domain from GitHub Pages settings. The repository's `CNAME` file is not copied to the Vercel output and does not configure Vercel DNS.

Rollback: restore the saved GitHub Pages DNS records in Cloudflare and its GitHub Pages custom-domain setting. Keep the previous hosting available until the Vercel checks pass.

## Local development and checks

Run `npm ci`, `npm test`, and `npm run build`. `npm test` uses an embedded Postgres engine with Neon's HTTP transport adapted to it; no cloud database is needed. This verifies the schema and publication transactions, authorization, validation, private streaming above 4.5 MB, video ranges, document download names, and unpublished media routing. Blob responses in automated tests use a storage stub; the live private store still needs testing. Real Neon credentials, Blob uploads, Vercel deployment, and custom-domain TLS require the live checks above.

For the existing local editing service, first run `npm run build`, then run `python3 server.py` and use `http://127.0.0.1:4173/admin/`. Hosted writes require authentication; the loopback service retains its existing local-only origin/host checks. The original HTML can still be opened directly for a static preview.
