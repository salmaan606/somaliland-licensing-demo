# SEBR: Somaliland E-Business Register (concept demo)

A working concept demo of a joint Hargeisa Municipality and Ministry of Trade system for two services:

1. **Business name reservation**: check a name, reserve it, pay the fee ($25 in the demo) and hold it for 30 days.
2. **Business licence registration**: apply, get graded A–D by an evaluator, pay, and receive a licence with a QR code.

**Not an official government service.** All names, fees and records are fictional. A DEMO banner stays on every page.

Live: https://somaliland-licensing.pages.dev

## Three connected apps

| App | Path | Who uses it |
| --- | --- | --- |
| Registration | `/` | Business owners: reserve a name, apply, track, pay, renew, check a licence, My account |
| Field App | `/field/` | Evaluators and field supervisors (works offline) |
| Management | `/manage/` | Municipality clerks, officers and director; Ministry officer and director; system admin |

In the demo, "Switch role" in the top bar moves between every role with one click. "Reset demo" reloads the starting data.

## What a government buyer can check

- **Audit log**: every application, grading, payment, fee change, suspension and staff change is chained; directors can verify the chain.
- **Checks and balances**: no self-approval of grade changes, written reasons for grade changes and suspensions, the clerk who took each cash payment is recorded, daily cash-up.
- **Owner accounts**: sign in by SMS code (demo phone `063 400 0001`, code shown on screen).
- **Documents**: A4 bilingual licence certificate, official receipts that can be checked online, CSV exports, monthly revenue statement.
- **Somali and English**: SO/EN switch in the header.
- **Demo mode switch**: when turned off, role switching and reset are refused.

## How it is built

- Static HTML, CSS and JavaScript, no build step. Hosted on Cloudflare Pages (auto-deploys from `main`).
- Supabase (Postgres) for data and sign-in. Row-level security on every table; all writes go through database functions that check the caller's role.
- Database changes are in `supabase/`, applied in order: `schema.sql`, `seed.sql`, then `002` to `008`.

| File | What it adds |
| --- | --- |
| `002_roles.sql` – `004_fixes.sql` | Roles, registration flow, fixes |
| `005_no_inspection.sql` | Removes inspection (two services only) |
| `006_name_reservation.sql` | Business name reservation |
| `007_integrity.sql` | Audit log, validation, suspensions, receipts, demo mode |
| `008_owner_accounts.sql` | Owner sign-in by phone code |

Built by SomCivic Ltd.
