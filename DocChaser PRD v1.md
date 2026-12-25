# DocChaser PRD v1

Noor Infotech · 25 December 2026 · Draft

## 1. Overview

DocChaser is an open-source (AGPL-3.0), self-hostable web app that helps small CA and tax consultant firms collect client documents. The firm sends a secure link on WhatsApp, the client uploads without logging in, and the firm sees what is pending.

**Problem (to validate):** documents arrive scattered across WhatsApp and email, staff chase clients by hand, and nobody has one view of what is missing.

**Before building:** talk to 10 local firms. Proceed if at least 3 say they would pay ₹300–500 per month.

## 2. Goals and success metrics

These are proposed targets for a 60-day pilot.

| Metric | Target |
| --- | --- |
| Pilot firms | 5 |
| Time to create and send a request | Under 1 minute |
| Clients who upload without help | 80% |
| Requests completed within 7 days | 60% |
| Cross-firm data leaks | 0 |

## 3. Users

| Role | Needs | Access |
| --- | --- | --- |
| Firm owner | Full view, staff and settings control | All firm data |
| Staff | Send requests, review files | Firm’s clients and requests |
| Client | Upload quickly from a phone, in Hindi or English | One request through a secret link |

## 4. Scope

**In V1:** firm signup, staff accounts, clients, checklist templates, document requests, upload page, review, reminders, ZIP download, auto-delete.

**Not in V1:** payments, WhatsApp Business API, automatic scheduled reminders, OCR, AI, e-signature, GST or ITR filing, native mobile app.

## 5. User flows

**Firm**

1. Sign up and create the firm.
2. Add a client with name and WhatsApp number.
3. Choose a template, edit items, set a due date.
4. Press Send on WhatsApp. A prefilled wa.me message opens and the user sends it.
5. Review uploads and approve or reject each one.

**Client**

1. Open the link and read the consent notice.
2. See each required document with its status.
3. Take a photo or pick a file and upload.
4. See confirmation, or a rejection reason with a re-upload option.

## 6. Functional requirements

| ID | Requirement | Acceptance criteria |
| --- | --- | --- |
| F1 | Signup and login | Email and password, password reset, one firm created per new owner |
| F2 | Staff accounts | Owner can invite and remove staff; removed staff lose access immediately |
| F3 | Clients | Add, edit, search, archive; phone stored with country code |
| F4 | Templates | ITR and GST defaults; firm can add, edit and reorder items and mark them required or optional |
| F5 | Requests | Created from a template; editing the template later does not change old requests |
| F6 | Secret link | Random token of at least 32 bytes, only its hash stored, expires in 30 days by default, can be revoked or regenerated |
| F7 | Upload page | No login, works at 360 px width, progress bar, retry on failure, multiple files per item |
| F8 | File validation | PDF, JPG, PNG only, 10 MB maximum, content type verified on the server |
| F9 | Review | Approve, or reject with a reason that the client sees |
| F10 | Reminder | Button opens a wa.me message listing only pending items, with a fresh link; last reminder date is recorded |
| F11 | Dashboard | Filter by pending, partial, submitted, completed, overdue |
| F12 | Download | Single file or ZIP of one request, logged in firm users only |
| F13 | Deletion | Manual delete, plus auto-delete after a firm-set period (default 90 days after completion) |

**Request status:** pending (nothing uploaded), partial (some required items missing), submitted (all required uploaded), completed (all required approved). A rejected item returns the request to partial.

Because only the token hash is stored, a reminder creates a new token and the old link stops working.

## 7. Screens

| Screen | Contents |
| --- | --- |
| Login and signup | Email, password, firm name |
| Dashboard | Status counts, filters, request list |
| Clients | List, search, add and edit |
| Templates | List and item editor |
| New request | Client, template, items, due date, send button |
| Request detail | Item status, preview, approve, reject, remind, ZIP |
| Settings | Firm name, staff, retention period |
| Client upload | Firm name, consent, checklist, upload |

## 8. Data model

| Table | Key fields |
| --- | --- |
| firms | id, name, retention\_days |
| memberships | firm\_id, user\_id, role |
| clients | id, firm\_id, name, phone, archived\_at |
| templates | id, firm\_id, name |
| template\_items | id, template\_id, label\_en, label\_hi, required, sort\_order |
| requests | id, firm\_id, client\_id, title, due\_date, status, token\_hash, expires\_at, revoked\_at |
| request\_items | id, request\_id, label\_en, label\_hi, required, status, reject\_reason |
| files | id, request\_item\_id, s3\_key, original\_name, mime, size, uploaded\_at, deleted\_at |
| audit\_log | id, firm\_id, actor, action, target\_id, created\_at |

User and session tables are managed by Better Auth.

## 9. Tech stack

- Next.js, TypeScript and Tailwind, deployed from GitHub to the new AWS Amplify (`aws amplifygen3`).
- Amplify Postgres for data and Better Auth for login.
- A separate private AWS S3 bucket for files, with short-lived presigned URLs. S3 is billed separately.
- Confirm current Amplify limits, region availability and server-side support in the official docs before coding.

## 10. Security and privacy

- Every query is scoped to the logged-in firm, with automated cross-firm access tests.
- Public endpoints are rate limited and never list or return previously uploaded files.
- S3 blocks all public access and encrypts files at rest; presigned URLs expire in 5 minutes.
- Logs never contain tokens, file contents or personal data.
- Upload page shows a consent notice with purpose and retention period.
- Ask for Aadhaar only when needed and prefer a masked copy.
- Get DPDP Act obligations checked by a professional before taking paying customers.
- Secrets stay in environment variables, never in GitHub.

## 11. Non-functional requirements

- Upload page loads within 3 seconds on a typical 4G connection.
- English and Hindi on the client page.
- Daily database backup, or a documented export script if the plan has none.
- README covers local setup, deployment, IAM policy and costs.

## 12. Build milestones

| Step | Deliverable | Done when |
| --- | --- | --- |
| M1 | Project setup and first deploy | Live URL from a GitHub push |
| M2 | Auth, firms, staff | Cross-firm tests pass |
| M3 | Clients and templates | ITR and GST defaults work |
| M4 | Requests and upload page | Upload works on a real phone |
| M5 | Review, reminders, dashboard | Full flow works end to end |
| M6 | ZIP, deletion, security check, docs | Ready for pilot with real firms |

## 13. Risks

| Risk | Response |
| --- | --- |
| Crowded market, including free tiers | Focus on self-hosting and local support; validate first |
| Document leak | Security tests, short retention, review before pilot |
| Clients keep sending files on WhatsApp | Allow staff to upload on the client’s behalf |
| New Amplify is very recent | Do M1 first as a proof; keep database and auth code isolated |

## 14. Instructions for Antigravity

Read this whole PRD and the current Amplify docs. Propose the folder structure, database schema and plan, then wait for approval. Build one milestone at a time, run tests and the build, explain how to verify, and wait for an OK before committing. If anything here is unsupported by the platform, stop and say so.
