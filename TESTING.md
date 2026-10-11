# Migration validation — 2026-10-09

## Completed in the isolated migration worktree

| Check | Result |
| --- | --- |
| `vinext check`, before edits | PASS — 11 supported, 0 partial, 0 issues |
| `npm run check:compat`, after migration | PASS — 16 supported, 0 partial, 0 issues |
| `npm run typecheck` | PASS |
| `npm run build` | PASS — all pages, proxy and six route handlers built |
| `tests/migration-rls.mjs` | PASS — 22 real PostgreSQL/RLS checks in PGlite |
| `tests/migration-contract.mjs` | PASS — 14 validation/cursor/file-type checks |
| `tests/migration-import.mjs` | PASS — generated import SQL executed in isolated PostgreSQL; identity mapping, relationships, escaping, dry run and nonempty-target refusal |
| Local Worker HTTP `/login` | 200, login page rendered |
| Local Worker HTTP `/` signed out | 307 redirect to `/login` |
| Local Worker HTTP `/api/community` signed out | 401, no community data |
| New migration files and tracked source secret-pattern scan | PASS — no real credentials detected; placeholder `.dev.vars` is ignored and excluded from delivery |

The SQL tests cover signup ignoring forged admin metadata, self-escalation denial, private-space membership/revocation, moderator boundaries, enrollment/progress requirements, private-message isolation, notifications, cascade deletion, bans, post rate limits, forged ownership, file-metadata writes and invalid lesson data. They execute the actual migrations, not a parallel hand-written permission model. They do **not** emulate Supabase's complete managed Auth/PostgREST/Realtime stack.

Fixed during testing: ambiguous membership conflict columns; an optional empty image URL throwing in validation; missing RSVP/saved-post loading; full post counts independent of loaded reactions/comments; upload overwrite race; Next.js middleware deprecation; compatibility date newer than the installed local Workers runtime. The runtime now uses a supported 2026-05-15 compatibility date, and inspector auto-discovery is disabled for portable local startup.

Remaining build messages are environment notices from the execution host: npm's `http-proxy` setting warning and Wrangler's detected outbound proxy. They are not app compilation warnings; proxy settings were not removed or bypassed. No required Vinext feature failure was found, so OpenNext was not introduced.

## Mandatory hosted checks — pending dashboard setup

Use a new test Supabase project and separate R2 bucket/Worker. Record results before live rollout. The following have **not** been claimed as passed:

1. Signup with a learner email; receive and confirm the email in the same browser; default Member role appears. Forged `role: admin` metadata must not change it. Confirm direct signup without a valid CAPTCHA is rejected, and configured email/OTP limits return a controlled error.
2. Password login, logout, magic link, expired link, session refresh and no-session API access. Verify SMTP works beyond project-team addresses. Confirm no shared cache serves another user's data.
3. Admin, Moderator, Trainer and two Members: create a public and private space. A nonmember must not list/read/write private content through either the app API or direct Supabase REST. Remove a member and repeat the read/write tests.
4. Create/edit a text-only post and a post with an HTTPS image URL; comment, like/unlike and bookmark/unbookmark. Repeat across several 25-record pages, equal timestamps, searches and saved older posts. Counts should remain correct even when all comments/reactions are not loaded.
5. Upload a valid JPEG/PNG/WebP and PDF. Reject oversize, renamed HTML and disallowed MIME; attempt a different content length than signed. A pending upload must not be readable. After completion, reusing the signed PUT must not alter the served attachment. Anonymous users and nonmembers of the private space must not download it. Confirm exact production CORS origins.
6. Report a post; moderator resolves/deletes it; member cannot delete another author's post. Ban/unban the member and confirm the API and direct database access reflect the ban.
7. Courses, enrollment and lesson progress; event calendar/RSVP and Zoom link; connection, private message and notification read state. Confirm a third account cannot read private messages.
8. Two browsers: new post/comment/message appears through realtime; disconnected/reconnected session recovers. Test private-space visibility after membership changes and banned-user access. Realtime may reload first pages; pagination retention is not implemented.
9. Desktop plus 390 px and 768 px screens: login tabs, mobile navigation, post actions, calendar, member roles and dialogs. Check keyboard focus, horizontal overflow and error messages. **Visual/mobile browser QA is pending**; the current runtime had no installed browser executable. Existing responsive CSS was retained.
10. Export old D1 data, review account mapping, dry-run/import only into the new empty community; compare counts and roles. Do not remove old data.
11. Execute a backup with R2 included, copy it off-machine, and restore into another empty project/bucket. Verify sign-in, a private attachment and counts. SQL import tests are not proof that hosted backup restoration works.
12. Inspect actual Cloudflare request/CPU errors, Supabase database/egress/Realtime and SMTP usage in a small pilot. No 1,000-concurrent-user capacity test has been performed.

## Re-run locally

```sh
npm ci
npm run check:compat
npm run typecheck
npm run test:migration
npm run build
```

New account creation, authenticated end-to-end browser flows, actual R2 signing/CORS, hosted Realtime and a real backup/restore all require the operator's configured services. No credentials, dashboard changes, new deployment or live cutover were fabricated.
