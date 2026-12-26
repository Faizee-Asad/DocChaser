# DocChaser

Open-source (**GNU AGPL-3.0**), self-hostable web app built by **Noor Infotech** for small CA and tax consultant firms to collect client documents cleanly over WhatsApp links.

- **Clients** open a private link on their phone in **English or हिंदी** — no login, no password, no app install.
- **Firms** track Pending, Partial, Submitted, Completed, and Overdue requests in one dashboard, review files with clear rejection reasons, preview PDFs, and download everything as a ZIP.
- **Built exclusively on AWS Amplify Gen 3** (`aws amplifygen3`, `amplify.jsonc`, PostgreSQL 17, Better Auth) + a private encrypted **Amazon S3** bucket in **`ap-south-1` (Mumbai)**.

---

## Watch Tutorial Videos & Guides

Both walkthroughs use strictly fictional data from **Mehta & Associates (Demo)** — no real client records, tokens, or passwords are exposed:

| Audience | Video | Duration | Format |
| --- | --- | --- | --- |
| **CA & Tax Firms** (Desktop) | [`public/videos/01-firm-tutorial.mp4`](public/videos/01-firm-tutorial.mp4) | `1:12` | 1920×1080 · H.264/AAC · English voiceover |
| **Clients** (Mobile) | [`public/videos/06-client-upload.mp4`](public/videos/06-client-upload.mp4) | `0:40` | 1080×1920 · H.264/AAC · English voiceover |

### Website Pages (Live & Self-Hosted)

| Page | Purpose |
| --- | --- |
| `/` | Complete product landing page with features, checklists, FAQ, and embedded videos |
| `/guides` | Guides & video tutorials hub |
| `/guides/what-is-docchaser` | Product overview article: replacing WhatsApp document chasing |
| `/guides/how-to-use` | Step-by-step firm & client guide with embedded video walkthroughs |
| `/guides/security-and-dpdp` | Plain-English guide on masked Aadhaar, link privacy, and auto-deletion |
| `/privacy` | Privacy Policy (data handling, retention schedule, DPDP compliance note) |
| `/terms` | Terms of Use (AGPL-3.0, acceptable use, demo warning) |
| `/security` | Security architecture & vulnerability reporting |

*(You can re-record videos anytime using `scripts/record-videos.mjs` with env vars `DEMO_APP_URL`, `DEMO_OWNER_EMAIL`, `DEMO_OWNER_PASSWORD`, and `DEMO_CLIENT_UPLOAD_URL`. Reset only the demo firm safely with `scripts/reset-demo.mjs`.)*

---

## How It Works (Quick Summary for Firms & Clients)

1. **Firm sets up checklist:** Add a client (`+91` default, editable) and pick **ITR — Salaried (8 items)** or **GST — GSTR-1/3B (6 items)**.
2. **Share private WhatsApp link:** Send the one-time secret link via WhatsApp (DocChaser never auto-sends messages).
3. **Client uploads on phone:** Toggle **English / हिंदी**, tick consent, attach PDF/JPG/PNG (max 10 MB per file). Prior filenames are never visible on the public link.
4. **Track, remind & review:** Filter overdue items, send reminders listing only pending documents (rotates link & resets expiry to 30 days), approve/reject with a reason, preview PDFs, and click **Download ZIP**.
5. **Auto-delete:** Files are removed automatically after the firm's configured retention period (7–365 days, default 90), keeping request and audit history rows.

---

## Features (V1 Complete — M1–M6)

- Firm signup, email/password login, password reset, owner settings (firm name & retention period 7–365 days, default 90).
- Staff invites via 7-day SHA-256-hashed invite links (copy or `wa.me`), immediate staff removal (deletes membership + revokes sessions, no ban).
- Clients CRUD, search, archive/restore (`+91` default, editable country code).
- Reusable EN/HI checklist templates (**ITR — Salaried** 8 items, **GST — GSTR-1/3B** 6 items cloned per firm on signup, optional masked-Aadhaar note).
- Requests copied from templates (editing a template never mutates old requests), ≥32-byte random secret tokens (SHA-256 hash only, 30-day default expiry, revoke/regenerate anytime).
- Mobile-first 360 px client upload page: consent notice with purpose & retention period, EN/HI toggle, XHR progress bar, retry, multi-file, direct S3 presigned POST (`pending/` → server `HeadObject` + magic-byte verify), count-only privacy (no prior filenames/files shown).
- Review approve/reject with reason (soft-deletes rejected files on re-upload, purged at retention), staff upload on client's behalf, WhatsApp reminder (pending items only, rotates link & resets expiry to 30 days).
- Single-file 5-min presigned GET preview/download & streaming ZIP download (firm users only, STORE mode).
- Manual delete (single file for members, full request file purge for owner) + daily scheduled auto-delete (AWS SAM + EventBridge `ScheduleV2`).

---

## Local Setup

Prerequisites:
- Node.js 24+
- AWS CLI v2 with `aws amplifygen3` support
- Docker Desktop (or Finch) running

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` if overriding values locally (never commit `.env*`).
3. Start the local Amplify Gen 3 stack (PostgreSQL 17 + Better Auth + Mailpit + Next.js):
   ```bash
   aws amplifygen3 local run
   ```
   - App: `http://localhost:3000`
   - Backend API: `http://localhost:3001`
   - Mailpit (password reset emails): `http://localhost:8025`
   - DB Admin UI: `http://localhost:54323`
4. Optional — seed fictional local demo data (refuses `NODE_ENV=production`, requires `ALLOW_DEMO_SEED=true`, refuses non-loopback URLs):
   ```powershell
   $env:ALLOW_DEMO_SEED = "true"
   $env:AMPLIFY_BACKEND_URL = "http://localhost:3001"
   $env:AMPLIFY_BACKEND_PUBLISHABLE_KEY = "hpk_v1.local"
   npm run seed:demo
   ```
   Demo logins: `owner.demo@docchaser.test` / `DemoOwner#2026!`, `staff.demo@docchaser.test` / `DemoStaff#2026!`.
5. Run checks:
   ```bash
   npm test
   npm run test:integration   # requires local backend running
   npm run lint
   npm run typecheck
   npx @aws-amplifygen3/adapter-nextjs
   ```

*(Windows PowerShell note: if `npm.ps1` is blocked by execution policy, use `npm.cmd` and `npx.cmd`. `.gitattributes` keeps `migrations/*.sql` byte-identical with LF endings across Windows, macOS, and Linux so Amplify Gen 3 checksums always match.)*

---

## Production Deployment (AWS Amplify Gen 3, `ap-south-1`)

1. Sign in with a **least-privilege IAM user / IAM Identity Center profile** (do **not** use the AWS account `root` user for daily work).
2. Create and connect the GitHub-backed Gen 3 app:
   ```bash
   aws amplifygen3 create --region ap-south-1
   aws amplifygen3 app edit --git https://github.com/<org>/<repo> --git-branch main --region ap-south-1
   ```
3. Set required environment variables & secrets:
   ```bash
   aws amplifygen3 var set NEXT_PUBLIC_APP_URL https://<your-app>.amplify.app --env production --region ap-south-1
   # Pipe a 32-byte random hex string into --secret so it never enters shell history:
   aws amplifygen3 var set RATE_LIMIT_SALT --secret --env production --region ap-south-1
   ```
4. Create and harden a **private** S3 bucket in `ap-south-1`:
   - Enable **Block All Public Access** (all 4 flags `true`).
   - Enable default encryption (`AES256` SSE-S3 + Bucket Key).
   - Add a **Bucket Policy** denying non-HTTPS (`aws:SecureTransport: false`).
   - Add a **Lifecycle Rule** expiring `pending/` objects and incomplete multipart uploads after `1 day`.
   - Configure **CORS** allowing `POST`, `GET`, `HEAD` only from your app origin(s).
5. Connect the bucket via Amplify Gen 3:
   ```bash
   aws amplifygen3 integration connect s3 --name docchaser-uploads --id <bucket-name> --env production --region ap-south-1
   ```
   Amplify injects `BUCKET_NAME` and `BUCKET_REGION` and attaches a scoped `SessionPolicy` (`s3:GetObject`, `s3:PutObject`, `s3:DeleteObject`, `s3:ListBucket` on that bucket only). Zero static AWS keys needed.
6. Push to `main` — Amplify automatically applies pending `migrations/*.sql`, runs `npx @aws-amplifygen3/adapter-nextjs`, and deploys.
   Verify migrations:
   ```bash
   aws amplifygen3 migration list --app docchaser --env production --region ap-south-1
   ```

### Optional Custom SMTP (Amazon SES)

Amplify Gen 3's default sender is capped at ~100 auth emails per account/region/UTC day. For higher volume or a custom sender domain, configure `backend.auth.platform.customEmail.smtp` in `amplify.jsonc` and store `SMTP_USERNAME` / `SMTP_PASSWORD` with `aws amplifygen3 var set ... --secret --scope BACKEND`.

---

## Scheduled Auto-Delete (AWS SAM + EventBridge `ScheduleV2`)

Amplify Gen 3 Hosting does not include built-in cron jobs in `amplify.jsonc`. Daily retention cleanup lives in `functions/template.yaml` + `functions/auto-delete/`.

Rules (per approved design):
- **Completed requests:** purge S3 objects after `firms.retention_days` from `completed_at`.
- **Never-completed requests:** purge S3 objects after `firms.retention_days` from `expires_at`.
- **Soft-deleted rejected files:** purged on the same retention schedule.
- Request and `audit_log` rows are retained; `files.deleted_at` and `files.purged_at` are set.

Deploy with AWS SAM CLI:
```bash
# 1. Read AMPLIFY_BACKEND_URL and AMPLIFY_BACKEND_BRANCH_ARN from:
aws amplifygen3 deployment get --app docchaser --env production --id <latest-deployment-id> --region ap-south-1

# 2. Install Lambda deps
cd functions/auto-delete && npm ci && cd ..

# 3. Deploy SAM stack
sam deploy --template-file template.yaml --stack-name docchaser-auto-delete-production \
  --region ap-south-1 --resolve-s3 --capabilities CAPABILITY_IAM \
  --parameter-overrides \
    BackendUrl=<AMPLIFY_BACKEND_URL> \
    BranchArn=<AMPLIFY_BACKEND_BRANCH_ARN> \
    BucketName=<BUCKET_NAME> \
    BucketRegion=ap-south-1
```

### Least-Privilege IAM Policy Reference

Runtime permissions attached to the **auto-delete Lambda** (example):
```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": "amplifygen3:Connect",
      "Resource": "arn:aws:amplifygen3:ap-south-1:<account-id>:app/docchaser/environment/production/branch/*"
    },
    {
      "Effect": "Allow",
      "Action": "s3:DeleteObject",
      "Resource": [
        "arn:aws:s3:::<bucket-name>/firms/*",
        "arn:aws:s3:::<bucket-name>/pending/*"
      ]
    }
  ]
}
```

---

## Database Backups

- **Amplify Gen 3 Basic ($0/mo):** No automated PITR restore. Run `./scripts/backup-db.sh production` (macOS/Linux) or `.\scripts\backup-db.ps1 -EnvName production` (Windows) — requires Docker running.
- **Note:** `aws amplifygen3 db dump` excludes the managed `auth` schema by default. Encrypt dumps before off-site storage. Verified against both `local` and `production` (`ap-south-1`).
- **Amplify Gen 3 Pro ($20/mo):** Adds up to 7 days of PITR and 15 custom WAF rules.

---

## Estimated Monthly Costs (`ap-south-1`, Pilot Scale)

| Component | Basic Pilot | Growing / Production |
| --- | --- | --- |
| AWS Amplify Gen 3 (hosting + PG 17 + Auth + WAF) | **$0 / mo** (100 BCU-hrs, 1 GB DB, 100 GB transfer, 1M req) | **$20 / mo** (Pro: 7-day PITR, 10 GB DB, 1 TB transfer) |
| Amazon S3 (private bucket, SSE-S3) | ~**$0.05 – $1 / mo** (billed separately per GB & requests) | Scales with stored GB |
| Lambda + EventBridge `ScheduleV2` (1 run/day) | **~$0 / mo** (within AWS Free Tier) | **~$0 / mo** |
| Optional Amazon SES (auth emails >100/day) | **$0 / mo** (built-in sender ≤100/day) | **$0.10 / 1,000 emails** |
| Custom AWS WAF rate-limit ACL (optional) | Not needed on app-layer DB limiter | Billed separately if added |

*Note: ZIP streaming caps at 100 files / 250 MB per archive to stay within Amplify Gen 3's 60 s SSR timeout; larger requests should download files individually.*

---

## Security & Legal

- See [SECURITY.md](SECURITY.md) for vulnerability reporting and defense-in-depth design (RLS, column-level grants, direct Data API tampering tests, redacted logging, magic-byte validation).
- **DPDP Act notice:** Obtain professional legal review of India's DPDP Act obligations before accepting paying customers or processing live client data at scale. Ask for Aadhaar only when needed and prefer a masked copy.
- **License:** GNU AGPL-3.0 (see [LICENSE](LICENSE)). Copyright (C) 2026 Noor Infotech. Source code: `https://github.com/Faizee-Asad/DocChaser`.
