# Attendance certificates

## Activation

Apply `supabase/migrations/202610120001_certificates.sql` once in the existing Supabase project's SQL Editor, using the project owner session. It is a single transaction and adds four tables plus restricted functions/policies. It does not delete or rewrite existing community records. Do not rerun the older migrations.

Deploy the accompanying code through the existing GitHub/Cloudflare workflow. If code arrives before the migration, the certificate page reports that setup is pending; the existing community feed remains usable.

No new Worker secrets, paid rendering service or R2 configuration are required. The existing database backup script dumps all public/private tables and migrations, so certificate templates, attendance evidence and issued records are included in future backups. This does not itself configure scheduled backups.

## Admin workflow

1. Open **My Certificates → Certificate templates**. Preview the provided Techademy navy/gold design and save it as a template version.
2. Optionally upload HTML, a PNG/JPG background, a logo or an authorised signature. HTML uses inline CSS and embedded PNG/JPG data URLs. Unsupported tags/styles, script, remote assets and style blocks are removed. Always check the sanitized preview.
3. Create the webinar under Events if it does not already exist. Import its Zoom attendance report under **Attendance & issuance**. Required English columns: `Name (Original Name)`, `User Email`, `Duration (Minutes)`; simpler `Name`, `Email`, `Minutes` also work. CSV quoting, multiline cells, BOM, preamble rows and repeated joins are supported.
4. Review every matched account and deselect hosts or other excluded entries. Zero-minute rows are accepted because Zoom can round very short attendance to zero. There is no duration threshold. Durations are cumulative connection minutes, not deduplicated overlapping intervals.
5. Confirm the selection and issue. Database uniqueness prevents repeated issuance for the same learner/webinar, including across imports. Unmatched/missing emails cannot receive a certificate. Learners must have a verified account with the exact report email; import again after they sign up/verify. No automatic name matching is performed.
6. Learners open **My Certificates**, preview and download the PDF. Browser-side rendering produces a single A4 landscape PDF; the app does not email certificates or call Zoom automatically.

## Templates and privacy

Templates are append-only versions. Certificates preserve the learner name at issuance, webinar title/date captured at import, template version and issue time. They remain tied to the original attendance row. No edit/delete/revoke UI is included in this release.

HTML canvas size is 1123 × 794 pixels. Supported placeholders: `{{learner_name}}`, `{{webinar_title}}`, `{{webinar_date}}`, `{{issue_date}}`, `{{certificate_id}}`, `{{verification_url}}`, `{{verification_qr}}`. The last placeholder belongs in an image `src`. Use preview to check long names/title wrapping. Uploaded backgrounds have adjustable vertical positions for name/title/date; further positioning can be edited in the HTML.

PDF generation and QR creation are lazy-loaded only on the certificate page. The preview is sandboxed with scripts disabled and network access blocked through CSP. HTML is sanitized server-side both on save and on download. Only owners and active admins can retrieve certificate details/templates. Public verification returns only the printed name, webinar/date, issue date and random certificate UUID. Anyone with the verification link can see those fields. Attendance CSV emails are admin-only.

Templates and embedded images are stored once per version in Supabase rather than once per learner. PDFs are generated when requested, avoiding 1,000 stored duplicate template assets. Limits: 2 MB HTML/CSV; 1 MB source PNG/JPG; 5,000 unique attendees per import.

## Tests

- `npm run check:compat`
- `npm run typecheck`
- `npm run test:certificates` (local PostgreSQL permissions/issuance and CSV/sanitizer checks)
- `npx playwright install chromium` then `npm run test:certificates:browser` (fixture-only browser preview, PDF download and issuance review)
- `npm run test:migration`
- `npm run build`

A dummy CSV is available at `/samples/zoom-attendance-example.csv`. It uses fictional emails; it will not match real learner accounts without changing them. Tests never issue certificates in production.
