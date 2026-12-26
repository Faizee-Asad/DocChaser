# DocChaser

Open-source (AGPL-3.0), self-hostable web app built by **Noor Infotech** to help small CA and tax consultant firms collect client documents cleanly over WhatsApp links.

> **Status:** Milestone 1 (project setup, AWS Amplify Gen 3 config, health endpoint, license/security docs, backup scripts). Features are delivered milestone by milestone per `DocChaser PRD v1.md`.

## Tech Stack

- **Framework:** Next.js (App Router), TypeScript, Tailwind CSS
- **Platform:** AWS Amplify Gen 3 (`aws amplifygen3`, `amplify.jsonc`, `ap-south-1` Mumbai, Basic plan)
- **Database & Auth (M2+):** Managed PostgreSQL 17 + PostgREST Data API + Better Auth (`auth` schema)
- **File Storage (M4+):** Private Amazon S3 bucket via `aws amplifygen3 integration connect s3` (billed separately)
- **License:** GNU AGPL-3.0 (see `LICENSE`)

## Local Setup

Prerequisites:
- Node.js 24+
- AWS CLI v2 with `aws amplifygen3` support
- Docker Desktop (or Finch) for `aws amplifygen3 local run` and `aws amplifygen3 db dump`

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` if you need local overrides (never commit `.env.local`).
3. Start the local Amplify Gen 3 stack (Postgres 17 + Better Auth + Mailpit + Next.js):
   ```bash
   aws amplifygen3 local run
   ```
4. Verify tests, lint, typecheck, and build:
   ```bash
   npm test
   npm run lint
   npm run typecheck
   npm run build
   ```

## First Cloud Deploy (Milestone 1 — GitHub Push to AWS Amplify Gen 3)

1. Sign in with AWS CLI v2 in region `ap-south-1`:
   ```bash
   aws login
   ```
2. Initialize git, commit (after review), and push to a GitHub repository.
3. Create and connect the Amplify Gen 3 cloud app in `ap-south-1`:
   ```bash
   aws amplifygen3 create --region ap-south-1
   aws amplifygen3 app edit --git https://github.com/<your-org>/<your-repo> --git-branch main --region ap-south-1
   ```
4. Push to `main` for `production` (every other branch deploys to `preview`).

## Fake Demo Seed Data (Local Only)

To populate a fictional CA firm (`Mehta & Associates (Demo)`), owner/staff logins, default ITR & GST templates, and 5 dummy clients locally:

```powershell
$env:ALLOW_DEMO_SEED = "true"
$env:AMPLIFY_BACKEND_URL = "http://localhost:3001"
$env:AMPLIFY_BACKEND_PUBLISHABLE_KEY = "hpk_v1.local"
npm run seed:demo
```

The script refuses to run when `NODE_ENV=production`, without `ALLOW_DEMO_SEED=true`, or against non-loopback backend URLs.

## Database Backups (Basic Plan)

The Amplify Gen 3 **Basic ($0/mo)** plan does **not** include automated PITR backups. Use the included wrapper scripts (requires Docker running):

- **macOS / Linux:** `./scripts/backup-db.sh production` (or `preview` / `local`)
- **Windows PowerShell:** `.\scripts\backup-db.ps1 -EnvName production` (or `preview` / `local`)

Dumps are saved under `./backups/` (gitignored). Note that `aws amplifygen3 db dump` excludes the managed `auth` schema by default; encrypt dumps before storing off-site.

## Security

See `SECURITY.md` for vulnerability reporting and defense-in-depth design notes.

## Legal & Compliance

- Licensed under **GNU AGPL-3.0**. Copyright (C) 2026 Noor Infotech.
- Before onboarding paying customers or processing live client data at scale, obtain professional legal review for India's DPDP Act obligations.
