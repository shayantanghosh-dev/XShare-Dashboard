# Release readiness checklist

Audit scope: 30 December 2026. This is an engineering portfolio release with synthetic data and free-tier hosting, not a production certification. The controls below distinguish implemented protections from remaining verification or operational work.

| Control | Evidence and remaining work |
|---|---|
| Authentication | Supabase Auth registration/login/recovery; signup and reset enforce consistent 12-character minimum and bounded password bytes. The Supabase advisor reported leaked-password screening disabled; the feature requires Pro or above and was not enabled on the free plan. |
| Authorization | User-scoped RLS SQL and authenticated read-only opportunity tables; synthetic state is separate. Read-only live schema inspection confirmed RLS enabled on all eight public application tables; verify deployed policies with two disposable accounts. |
| Input validation | URL and CSV safety checks; bounded email/name/password, resume text/file/page and job-description input. |
| Database transactions | PostgreSQL statement atomicity through Supabase; no multi-request ACID guarantee. Cross-record writes require transactional RPC if added. |
| API rate limiting | Supabase provider-managed auth/API quotas; no custom backend gateway. Verify project-specific limits before real user traffic. |
| Error handling | Generic auth messages and explicit report-save failure; no raw file parser console error. |
| Automated testing | 8 local tests, lint and production build pass; authenticated end-to-end email and RLS testing outstanding. |
| Secret management | Only public anon/publishable credentials in frontend; explicit service-role/secret key rejection. Server-side keys stay in ingestion service. |
| Dependency scanning | CI npm audit, lockfile and weekly Dependabot updates; review alerts on each release. |
| Database migrations | SQL migration and RLS scripts; run db/audit.sql and back up before applying. Versioned migration runner outstanding. |
| Deployment pipeline | GitHub Actions lint/test/build + Vercel; paired scraper reports reproducible offline. |
| Application monitoring | Vercel deployment logs, Supabase service and logs; dashboard no own backend. External alerts not configured. |
| Request logging | Provider-side request and auth logs; frontend avoids exposing raw auth errors. No central user telemetry. |
| Performance testing | Lazy PDF extraction/rendering; build passes with optional bundle size warning. No fresh load test; benchmark first paint and large fixture locally. |
| Accessibility | Keyboard-focusable ATS file input, associated job-description label, status/alert feedback and explicit resume selector label. |
| Mobile responsiveness | Responsive layout; re-test auth, category filters and resume editor at narrow widths before release. |
| Backup and recovery | Supabase data backup capability depends on plan; export authorized data and test restore in a separate project. Sample mode intentionally ephemeral. |
| Rollback strategy | Restore previous Vercel deployment, then revalidate auth redirects and schema compatibility. Do not re-run destructive SQL. |
| Code review | PR checklist; independent human review remains outstanding. |
| Security testing | Tests cover isolated sample state, URL/CSV safeguards, text limits and deterministic data; real two-account RLS test not run. The live Supabase advisor reported the leaked-password screening limitation; no live database records or secrets were accessed. |

## Release and rollback checklist

1. Review the diff and dependency advisory results. Run the repository CI and all applicable isolated tests; do not deploy a failed build.
2. Record the currently working deployment revision(s), configuration names (never values), and health endpoint. For persistent data, take a backup before any migration and prove a restore on a separate disposable database.
3. Deploy the reviewed revision; smoke test anonymous access, sign-in, ownership boundaries, invalid inputs and mobile navigation with synthetic data only. Never stress-test a free public deployment.
4. Check provider logs, error frequency and response latency. On regression, restore the previous compatible deployment, verify health and test the critical journey again. Data/schema rollback must be separately planned and validated.
5. Track outstanding controls as release blockers for real production use; do not claim independent review, zero vulnerabilities, availability SLOs or tested disaster recovery without evidence.
