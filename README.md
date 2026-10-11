# Techademy Community — independent Cloudflare migration

Existing React/TypeScript community app, retained on **Vinext + Cloudflare Workers**. Supabase provides Postgres, email/password and magic-link authentication, and realtime. A private R2 bucket stores images and PDFs. Certificates remain paused. Vercel and OpenNext are not used.

This branch is separate from the original ChatGPT Sites deployment. Do not deploy these files to the original Sites project or delete its D1 database. The existing live app is unchanged. No paid services were enabled and no new hosted deployment was created during implementation.

## What is implemented

- Public/private spaces, membership, posts, comments, likes, bookmarks, profiles, connections, private messages, courses/linked lessons, enrollment/progress, events/Zoom links and RSVPs.
- Supabase signup profile trigger; Admin, Moderator and Member roles, plus an optional Trainer permission exposed as the existing Trainer role. Permission checks run on the server and in database RLS.
- Report/resolve/delete posts, ban/unban users, in-app notifications and realtime refresh. React escapes text; URLs are HTTPS-only. Post/comment/message length and lesson shape are validated at the database boundary too.
- Feeds and directory use 25-record keyset pages. Related comments/likes are bounded; each post's counts are computed separately. Load-more controls retrieve older data. Private content stays protected by RLS.
- Presigned R2 PUT uploads: JPEG/PNG/WebP up to 5 MiB, PDF up to 10 MiB. Signed content length and MIME; completion checks magic bytes and exact size, then promotes a validated immutable copy to a key the upload URL cannot modify. Reads go through an authenticated Worker route and file RLS. PDFs download as attachments. This is type validation, not antivirus scanning.
- Durable database insert limits: 5 posts, 20 comments, 30 messages/reports per user per minute. Upload preparation: 10/minute per user via Workers rate limiter. Supabase signup protection requires the dashboard CAPTCHA/rate-limit steps below, including protection for direct Auth API calls.
- Read-only scheduled health query every three days, backup/export/import/restore-plan scripts, fixture seed data, automated PostgreSQL/RLS and validation tests.

Known scope limits: no certificate work, payments, automated invitations, native video hosting/streaming, advanced course sections, or email/push activity notifications. Google login is optional and not implemented. Leaderboard shows only loaded visible discussions, explicitly labeled. Realtime refresh reloads first pages; it can reset a paginated view. Email confirmations/magic links are supported; password-reset UI is not included (magic link remains an alternative). These were not silently presented as complete Circle parity.

## Versions and commands

Node 22.13+; npm with committed `package-lock.json`; React 19.2.6; TypeScript 5.9.3; Vinext 1.0.0-beta.5; Vite 8.0.13. The installed Next.js package supplies compatible APIs; this is not a framework rewrite.

```sh
npm ci
npm run check:compat
npm run typecheck
npm run test:migration
npm run build
```

`vinext check` was run **before any edits**: 11 supported, 0 partial, 0 issues, 100% compatible. See `migration/COMPATIBILITY.md`. Keep OpenNext as a fallback only if a required feature actually fails with Vinext. Vinext is pinned at a beta version; hosted smoke testing is still a release gate.

## 1. Create a NEW Supabase project

Choose the Free plan for the pilot. Do not use an existing populated database for these initial migrations.

In SQL Editor, run the files in order:

1. `supabase/migrations/202610090001_community.sql`
2. `supabase/migrations/202610090002_space_membership.sql`
3. `supabase/migrations/202610090003_content_integrity.sql`

Each file creates/changes only this new schema. The CLI alternative, after installing Supabase CLI and linking the **new** project, is `supabase db push`. Review the target project first. Do not run `db reset` against any hosted project.

In Authentication:

- Enable email/password signup and **email confirmation**. Set minimum password length to 12 in the provider settings, matching the UI.
- Set Site URL to your final app origin, for example `https://techademy-community.YOUR-SUBDOMAIN.workers.dev`.
- Allow the exact redirect `${SITE_URL}/auth/callback`; add the local callback only while testing. Do not add arbitrary wildcard production domains. Open email links in the same browser that requested them because this app uses PKCE.
- Configure your own SMTP service (Resend is one option) with a verified sending domain. Supabase's built-in mail service is restricted and unsuitable for sending confirmations to your learners. Set an Auth email rate within your SMTP allowance; begin conservatively, then increase only after reviewing the provider quota. Disable SMTP-provider link tracking for auth links.
- Create a Cloudflare Turnstile widget for your app hostname. Enable Turnstile CAPTCHA in Supabase Authentication → Bot and Abuse Protection and place the **Turnstile secret there**, not in browser code. Put the public widget key in the Worker's `TURNSTILE_SITE_KEY`. Confirm direct signup without a valid CAPTCHA is rejected.
- Review Authentication → Rate Limits and keep signup/OTP limits enabled. Record the configured values in your deployment notes; they are dashboard settings, not automatically applied by these SQL migrations.
- Confirm posts, comments, likes, messages and notifications appear in the `supabase_realtime` publication (the migration adds them when the publication exists).

Obtain the project URL, publishable key and service-role secret. The publishable key is intentionally public; RLS protects its access. The service-role key is server-only.

## 2. Create private R2 storage

In Cloudflare, enable R2 and create a **Standard** bucket named `techademy-community-uploads`, or change both the Wrangler binding and `R2_BUCKET_NAME` consistently. Review billing setup and quotas before enabling it.

- Leave public access disabled. Do not enable r2.dev or a public bucket domain.
- Create an R2 S3 API token scoped to object read/write for this bucket. Keep its access key and secret server-only.
- In bucket CORS settings, use `migration/R2-CORS.example.json` after replacing the example production origin. Origins have no trailing slash. Keep localhost only during testing. Browser uploads require this policy.
- Add a lifecycle rule that expires **only the `pending/` prefix after 1 day**. Do not expire `ready/` files. The short-lived presigned URL may recreate a pending object until it expires, so the rule handles leftovers.
- Deleted posts do not automatically delete their ready objects; retain them until a reviewed cleanup/retention decision. Watch storage growth. Backups are required before any bulk cleanup.

## 3. Local setup

Copy `.env.example` to `.dev.vars` and enter local/test-project values. Both are in the project root; `.dev.vars` is ignored by Git. Do not paste secrets into chat or commit them.

Use one exact origin consistently: for the provided dev command set `SITE_URL=http://127.0.0.1:5173`, add that Supabase redirect and R2 CORS origin. Then:

```sh
npm ci
npm run dev
```

Open `http://127.0.0.1:5173`. This uses a local Worker plus your test Supabase project. A Docker-based local Supabase can also be used: initialize/start it using the Supabase CLI, apply the migrations, and copy its URL/keys into `.dev.vars`. The integration tests use embedded PostgreSQL and do not require Docker or hosted secrets.

**R2 local caveat:** Wrangler normally emulates the R2 binding locally, while presigned S3 URLs point to an actual bucket. For end-to-end uploads, use a separate test bucket and temporarily set `remote: true` on that binding during local testing, or run upload smoke tests on a separate deployed test Worker. Never use your production bucket for tests.

For optional fixture content, sign up a test account, then run `supabase/seed.sql` with the test admin UUID as its `admin_id` psql variable. It inserts dummy spaces, a post, course and webinar. Do not run seeds in production. The tests independently create four dummy Auth identities in their isolated database.

## 4. Deploy an independent Worker

In `wrangler.jsonc`, set a unique Worker `name`, your bucket binding, and public `vars`:

```json
{
  "SITE_URL": "https://techademy-community.YOUR-SUBDOMAIN.workers.dev",
  "SUPABASE_URL": "https://YOUR-PROJECT.supabase.co",
  "SUPABASE_PUBLISHABLE_KEY": "YOUR_PUBLIC_KEY",
  "TURNSTILE_SITE_KEY": "YOUR_PUBLIC_WIDGET_KEY",
  "R2_ACCOUNT_ID": "YOUR_ACCOUNT_ID",
  "R2_BUCKET_NAME": "techademy-community-uploads"
}
```

Keep private values out of `vars`. Use the Wrangler prompts (or Cloudflare's Worker Secrets dashboard):

```sh
npx wrangler login
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY --config wrangler.jsonc
npx wrangler secret put R2_ACCESS_KEY_ID --config wrangler.jsonc
npx wrangler secret put R2_SECRET_ACCESS_KEY --config wrangler.jsonc
npm run typecheck
npm run test:migration
npm run deploy
```

Wrangler can offer to create the new named Worker when adding its first secret. Confirm the new name, never the original Sites Worker. Alternatively create the empty named Worker in the dashboard first. The build writes `dist/server/wrangler.json`; deploy uses that generated configuration. Do not deploy the source `worker.ts` without building. Do not set `SUPABASE_DB_URL` or a Cloudflare deployment token on the Worker; those are local administrative credentials only.

Add a custom domain later in Workers → Settings → Domains & Routes if you already own one. An existing domain may cost money to renew; a `workers.dev` address avoids buying a new domain. When changing the origin, update `SITE_URL`, Supabase allowed redirects, Turnstile hostnames, and R2 CORS together. Deploy and smoke-test before changing the learner-facing URL.

## 5. Bootstrap the first admin and migrate existing data

Sign up your owner account in the new app and verify the email. In Supabase SQL Editor, replace the UUID below with the verified account's actual **Auth user UUID**:

```sql
update public.profiles set role = 'admin'
where id = 'YOUR-VERIFIED-AUTH-USER-UUID';
```

Refresh/sign in again. No hardcoded email grants admin privileges. Additional role changes are managed by an admin in the app.

The earlier audit found two D1 records: one owner profile and one public space. Export again at cutover so changes since that audit are not lost. ChatGPT IDs/passwords cannot be reused as Supabase auth identities.

- For a D1 database **you control**, `npm run export:legacy` uses a read-only Cloudflare token and writes JSON without modifying the source.
- The original managed Sites D1 database requires an export through Sites; do not assume that your own Cloudflare token has access. Accepted input is an array, or `{ "records": [...] }`, with `id`, `kind`, `owner`, `data` and `created` fields. Keep the original export securely.
- Have every migrating account sign up/verify first. Create `migration-data/user-map.json`, mapping each old owner/member ID to the correct new Supabase UUID, using `migration/user-map.example.json` as a template. Review the identity matches and privileged roles.
- Run a dry run: `npm run import:legacy -- migration-data/legacy.json migration-data/user-map.json`. It writes a reviewable SQL transaction and counts; it changes nothing remotely.
- After review/approval and a backup, target the **new empty community** with `SUPABASE_DB_URL` in your secure shell and rerun with `--apply-to-empty-community`. The script refuses nonempty content tables, requires all mapped profiles, and imports atomically. It updates only the mapped profiles. Do not force past a refusal. Do not use it to merge into a populated community.

Keep the old site/D1 until the new app's counts and permissions are verified and you explicitly approve retirement. No source deletion or live cutover has been performed.

## 6. Backups and recovery

Install PostgreSQL client tools matching the server's major version (`pg_dump`, `pg_restore`, `psql`). Store `SUPABASE_DB_URL` securely in your shell or protected environment file; use the direct or session-pooler connection, not a transaction-pooler connection. URL-encode special characters in credentials.

```sh
npm run backup
```

This creates a dated protected `backups/` directory containing:

- `community.dump`: application schema/data and private rate-limit state.
- `auth-identities.dump`: Auth users and identities, including sensitive password hashes; sessions are intentionally excluded.
- The SQL migrations and a SHA-256 manifest.
- R2 objects **only if** `BACKUP_R2_REMOTE` is configured, for example `community-r2:techademy-community-uploads` in a private rclone S3/R2 configuration. `rclone copy` is used; nothing is deleted at the source.

The command clearly reports if R2 was not backed up. Protect the entire directory like credentials, encrypt it and copy it to an independent location. Keeping the only copy on your development machine is not a reliable backup. The sequential database/object snapshots are not atomic: briefly stop writes for the final cutover snapshot. A weekly backup can lose up to a week's changes; choose a more frequent schedule as use grows.

Run weekly from an always-on machine with a protected environment loader, for example a system cron entry pointing to your own `run-community-backup.sh`. That wrapper should change to this repository, load secrets without printing them, run `npm run backup`, encrypt/copy the result, and alert you on failure. No remote backup schedule has been activated. The three-day Worker cron is a health check, **not a backup**.

Restore rehearsal (new project only, never run against production without approval):

1. Create a new empty Supabase project; confirm its Auth schema/PostgreSQL version is compatible with the backup. Run the **migrations copied with that backup**, not newer migrations blindly.
2. Run `node scripts/migration/restore-plan.mjs backups/TIMESTAMP`. It verifies dump hashes and produces `restore-into-empty.sql`. It does not contact a database.
3. Review the SQL. It checks that Auth/app tables are empty and temporarily disables only this app's signup trigger inside a transaction, so restoring Auth identities does not create duplicate profiles. It reenables the trigger on success. If the managed Auth schema or permissions differ, stop and follow Supabase's migration guidance; do not drop managed tables.
4. With explicit approval, run the reviewed file using `psql -X -v ON_ERROR_STOP=1 -f ...` against the new project, setting connection credentials securely in the environment. Rollback on an error; no partial app restore is committed.
5. `rclone copy` the backed-up `uploads/` directory into a new R2 bucket, preserving keys. Restore SMTP/CAPTCHA/provider configuration, redirects and Worker secrets manually; these dashboard settings are not in the database dump. Verify private uploads and at least two user roles before switching the app origin.

A hosted backup/restore rehearsal is still pending because the new projects and credentials are not configured.

## 7. Free-tier limits and rollout

This configuration targets testing and early users; **1,000 registered learners is not a guarantee of ₹0 operation**. Activity, simultaneous connections, email volume and uploads determine usage. The planned reliability upgrade is Supabase Pro once real learners depend on the service. Do not silently enable a paid plan.

As checked on 2026-10-09, Supabase Free lists 500 MB database, 50,000 monthly active users and 5 GB egress; free projects may pause after one week of inactivity. Workers Free lists 100,000 requests/day and a small CPU allowance. R2 Standard includes 10 GB-month, 1 million Class A and 10 million Class B operations/month; usage above the included allowance can be billed. Realtime has its own connection/message quotas. A webinar attendance spike can reach them before the registered-user allowance. Check dashboards and current terms before launch.

The cron at `0 6 */3 * *` makes one real database query; it is best effort and cannot guarantee Supabase will not pause. Review database size/egress, Worker CPU/request errors, R2 bytes/operations, Realtime disconnects, and SMTP limits during a small pilot. Do not promise 1,000 simultaneous learners on this untested free deployment.

Official references:

- https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/
- https://developers.cloudflare.com/workers/platform/pricing/
- https://developers.cloudflare.com/r2/pricing/
- https://developers.cloudflare.com/r2/api/s3/presigned-urls/
- https://supabase.com/pricing
- https://supabase.com/docs/guides/auth/auth-smtp
- https://supabase.com/docs/guides/auth/rate-limits
- https://supabase.com/docs/guides/auth/auth-captcha

## Release gate

See `TESTING.md` for automated evidence and the hosted signup/login/post/comment/like/upload/admin-delete checklist. Do not announce the new URL until those checks pass. Any destructive cutover, cleanup, table drop or original-site removal needs your approval.

Legacy ChatGPT auth/D1 helpers remain in the repository for traceability; the independent app entry points do not import them. The original `tests/permissions.cjs` and `tests/community-flows.cjs` target that old implementation; `npm run test:migration` is the current test command. Historical Sites workflow files are not deployment instructions for this branch.
