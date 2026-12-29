# XShare Dashboard

React/Vite career opportunity dashboard backed by Supabase PostgreSQL and Auth. Browse, filter and bookmark jobs, internships, hackathons and scholarships; view analytics, manage profiles, build PDF resumes and evaluate resumes with a rule-based ATS checker. CSV exports open in Excel; native XLSX export was removed to eliminate the vulnerable npm `xlsx` package.

## Features

- Overview dashboard, opportunity search, filters, pagination and analytics.
- Jobs, internships, hackathons and scholarships with external source links.
- Authentication, profiles, saved opportunities and CSV export.
- Resume builder with PDF export and browser-based PDF/DOCX/TXT resume analysis.

## Technology stack

React, JavaScript, Vite, Supabase Auth, PostgreSQL, Recharts, React PDF, PDF.js and Mammoth.

## Setup

Use Node 24 LTS (or a compatible Node release). Copy `.env.example` to `.env` and supply your own Supabase URL and public anon/publishable key. Never use a service-role or secret key in Vite.

```powershell
npm.cmd ci
npm.cmd audit
npm.cmd audit --omit=dev
npm.cmd run lint
npm.cmd run build
node --test tests/helpers.test.mjs
npm.cmd run dev
```

Install from the committed lockfile using `npm ci`. The developer reported zero npm audit findings after updating dependencies; rerun audits periodically because advisories change. Review dependency updates before committing them.

## Database

For a NEW isolated Supabase demo project, run `db/opportunities.sql`, `db/migrations.sql`, then `db/opportunity_security.sql` in SQL Editor. The opportunity schema is reconstructed from connector fields, not exported from a live database. For an EXISTING database, run `db/audit.sql` first, compare columns, unique constraints and RLS, back up, and review policies before applying any migration. Do not publish live data or credentials. Verify two test accounts cannot read or modify each other's profile, resumes, reports or saved items. Authenticated users should only read opportunity tables. Configure Auth site/redirect URLs for your deployment.

## Architecture

External sources → Python connectors → Supabase → React dashboard. The frontend does not require the scheduler HTTP service to browse existing records. ATS scoring is heuristic, not a trained ML model. Resume text extraction happens in the browser; saved resumes and ATS reports are stored in Supabase under user-scoped RLS.

## Project structure

```text
src/auth/       Authentication and session context
src/features/   ATS, profile and resume views
src/lib/        Parsing, scoring, export and saved-item helpers
src/App.jsx     Dashboard and opportunity navigation
db/             Schema, migration and security review scripts
tests/          Helper unit tests
```

## Verification

Test login/logout, all four opportunity views, overview/analytics, filters, CSV export, bookmarks, profile, resume PDF download, PDF/DOCX/TXT ATS parsing and report history. Test only synthetic personal data. Large Vite chunks remain a performance optimization opportunity.

Backend companion: [XShare Scraper](https://github.com/shayantanghosh-dev/xshare-scraper).

### Release status

Developer-reported checks: frontend lint and build passed, two helper tests passed, and 26 manual functional checks passed. Full password reset completion and cross-account isolation still require end-to-end verification. No public deployment is claimed.

## Vercel hosting

Use the Vite framework preset and configure `VITE_SUPABASE_URL` and
`VITE_SUPABASE_KEY` using the project's **publishable** key (never the service role).
In Supabase Auth URL Configuration, set the site URL to the production domain and
allow the exact production root and `/reset-password` URL for email confirmation and
password recovery. The dedicated recovery screen updates the authenticated user's
password and signs the session out. Verify email delivery and recovery end to end.

The restored database's opportunity tables may be empty until the companion ingestion
service is configured. The dashboard does not fabricate job or scholarship listings.
