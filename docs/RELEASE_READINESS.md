# Release readiness checklist

Audit scope: 30 December 2026. This is an engineering portfolio release with synthetic data and free-tier hosting, not a production certification. The controls below distinguish implemented protections from remaining verification or operational work.

| Control | Evidence and remaining work |
|---|---|
| Authentication | Supabase Auth registration/login/recovery; signup and reset enforce consistent 12-character minimum and bounded password bytes. The Supabase advisor reported leaked-password screening disabled; the feature requires Pro or above and was not enabled on the free plan. |
| Authorization | User-scoped RLS SQL and authenticated read-only opportunity tables; synthetic state is separate. Live schema inspection confirmed RLS on all eight public application tables, and the ATS report policy now rejects foreign resume references. Disposable PostgreSQL fixtures verify two identities and anon access. |
| Input validation | URL and CSV safety checks; bounded email/name/password, resume text/file/page and job-description input. |
| Database transactions | PostgreSQL statement atomicity through Supabase; no multi-request ACID guarantee. Cross-record writes require transactional RPC if added. |
| API rate limiting | Supabase provider-managed auth/API quotas; no custom backend gateway. Verify project-specific limits before real user traffic. |
| Error handling | Generic auth messages and explicit report-save failure; no raw file parser console error. |
| Automated testing | Lint, unit tests, production build, Chromium verification and disposable PostgreSQL RLS checks are automated. Hosted email delivery is not exercised. |
| Secret management | Only public anon/publishable credentials in frontend; explicit service-role/secret key rejection. Server-side keys stay in ingestion service. |
| Dependency scanning | CI npm audit, lockfile and weekly Dependabot updates; review alerts on each release. |
| Database migrations | Ordered SQL migration files; fresh application and replay verified in disposable PostgreSQL 17 CI. The ATS ownership migration is applied and recorded in the hosted database; legacy baselines must not be blindly replayed against existing instances. |
| Deployment pipeline | GitHub Actions lint/test/build + Vercel; paired scraper reports reproducible offline. |
| Application monitoring | Vercel deployment logs, Supabase service and logs; dashboard no own backend. External alerts not configured. |
| Request logging | Provider-side request and auth logs; frontend avoids exposing raw auth errors. No central user telemetry. |
| Performance testing | Lazy PDF extraction/rendering; build passes with optional bundle size warning. Chromium measures local interaction readiness against a 20-second regression budget. No live capacity or sustained load test. |
| Accessibility | Chromium/axe WCAG A/AA checks cover login, overview and ATS results, with improved contrast, keyboard focus, labels and status feedback. |
| Mobile responsiveness | Browser regression checks exercise authentication entry, sample overview and ATS score at 320, 390, 768 and 1440 CSS pixels, including document overflow. |
| Backup and recovery | Disposable PostgreSQL fixture dump/restore checks resume/report data and restored RLS. Actual Supabase backup capability depends on plan; hosted auth/storage and real data recovery are not exercised. Sample mode is intentionally ephemeral. |
| Rollback strategy | Restore previous Vercel deployment, then revalidate auth redirects and schema compatibility. Do not re-run destructive SQL. |
| Code review | PR checklist; independent human review remains outstanding. |
| Security testing | Tests cover isolated sample state, URL/CSV safeguards, text limits and deterministic data; disposable PostgreSQL uses two fixture identities to verify cross-account reads/writes and cross-owner resume references; the hosted ownership policy and FK index are catalog-verified. No live adversarial test. The live Supabase advisor reported the leaked-password screening limitation; no live database records or secrets were accessed. |

## Release and rollback checklist

1. Review the diff and dependency advisory results. Run the repository CI and all applicable isolated tests; do not deploy a failed build.
2. Record the currently working deployment revision(s), configuration names (never values), and health endpoint. For persistent data, take a backup before any migration and prove a restore on a separate disposable database.
3. Deploy the reviewed revision; smoke test anonymous access, sign-in, ownership boundaries, invalid inputs and mobile navigation with synthetic data only. Never stress-test a free public deployment.
4. Check provider logs, error frequency and response latency. On regression, restore the previous compatible deployment, verify health and test the critical journey again. Data/schema rollback must be separately planned and validated.
5. Track outstanding controls as release blockers for real production use; do not claim independent review, zero vulnerabilities, availability SLOs or tested disaster recovery without evidence.


## Migration and browser regression evidence

Fresh databases: apply the SQL files in `supabase/migrations/` in order, using disposable PostgreSQL/Supabase for rehearsal. Existing hosted project: the first three files are a baseline of an existing schema and are intentionally not blindly replayed; compare the live schema and migration history before any migration-ledger reconciliation. The live ATS ownership and index migration is recorded as `20261230121146_ats_resume_ownership_and_index`; policy and index were verified after deployment. The earlier provider-specific event-trigger restriction remains recorded in the hosted history. Do not run a blanket `supabase db push` against the existing hosted project before reconciling its legacy baseline.

[Browser verification](https://github.com/shayantanghosh-dev/XShare-Dashboard/actions/workflows/browser-verification.yml) | [Database verification](https://github.com/shayantanghosh-dev/XShare-Dashboard/actions/workflows/database-verification.yml)

Browser tests use synthetic data only, four viewport widths and WCAG A/AA automated checks; local latency is not hosted load capacity or an accessibility certification.
