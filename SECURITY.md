# Security Policy

DocChaser is developed by **Noor Infotech** and released under the **GNU AGPL-3.0** license. Because it handles sensitive tax, identity, and financial documents for CA and tax consultant firms, we take security issues seriously.

## Supported Versions

| Version | Supported |
| --- | --- |
| `0.1.x` (pre-pilot development) | Yes |

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, email us privately with:
- A clear description of the issue and its potential impact
- Steps to reproduce or a minimal proof of concept
- Affected file path(s), route(s), or database table(s)

**Security contact:** `security@example.com` *(placeholder — replace with the live Noor Infotech security inbox before public launch or pilot)*

We aim to acknowledge reports within 72 hours and provide a remediation timeline after triage.

## Security Design Principles

DocChaser enforces defense in depth across database, storage, API, and UI layers:

1. **Tenant isolation & direct Data API hardening:**
   - Every table in `public` enables PostgreSQL Row-Level Security (RLS) with zero grants to `anon`.
   - Composite foreign keys (`(id, firm_id)`) prevent cross-firm linking at the schema level.
   - Assuming any signed-in user can call the Amplify Gen 3 Data API directly, database grants and RLS prevent direct users from editing/deleting `audit_log`, inserting `files` rows directly, or setting `requests.status` / `token_hash` / `completed_at` by hand.
   - Automated cross-firm and direct-API restriction tests verify these guarantees.
2. **Secret upload & invite tokens:**
   - Generated with ≥32 cryptographically random bytes.
   - Only SHA-256 hashes are stored in PostgreSQL; plaintext tokens never appear in logs or database rows.
   - Upload links expire in 30 days by default, can be revoked or regenerated at any time, and rotate automatically when a reminder is sent.
   - Staff invite links expire in 7 days and store only the token hash.
3. **Private file storage (Amazon S3):**
   - S3 Block Public Access is enabled on all buckets, with encryption at rest.
   - Short-lived presigned POST (uploads) and GET (downloads/previews) URLs expire in 5 minutes.
   - Allowed types: PDF, JPG, PNG only; max size 10 MB.
   - Uploads land under a `pending/` quarantine prefix and are promoted only after server-side `HeadObject` size and magic-byte content-type verification. Invalid uploads are deleted immediately.
   - No static AWS access keys are stored in deployed environments (IAM execution role + Amplify Gen 3 session policy).
4. **Public endpoint protection:**
   - Public upload routes are rate limited (app-layer Postgres bucket limiter with salted IP hashes, plus optional custom AWS WAF rules).
   - Public endpoints never list or return filenames, S3 keys, phone numbers, or previously uploaded files — only item status, file count, and rejection reason.
5. **Logging & privacy:**
   - Logs never contain secret tokens, file contents, phone numbers, emails, PAN, or Aadhaar numbers.
   - The upload page shows a consent notice describing the purpose and firm retention period.
   - Ask for Aadhaar only when needed and prefer a masked copy.
6. **Compliance notice:**
   - Obtain professional legal review for India's DPDP Act obligations before accepting paying customers or processing live client data at scale.

## Secrets & Self-Hosting

- Never commit `.env`, `.env.local`, `.secrets/`, database dumps, or cloud credentials to Git.
- Store production secrets with `aws amplifygen3 var set <NAME> --secret`.
- Keep Node.js, Next.js, Amplify CLI, and dependencies patched.
- On the AWS Amplify Gen 3 Basic plan, automated PITR backups are unavailable; schedule regular exports using `scripts/backup-db.sh` or `scripts/backup-db.ps1` and store dumps encrypted.
