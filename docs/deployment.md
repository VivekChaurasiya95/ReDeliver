# Deployment Guide

## Recommended services
- Frontend: Next.js deployment (e.g. Vercel).
- Backend: FastAPI service (e.g. Render, Railway or Fly.io).
- Database: managed PostgreSQL (e.g. Neon or Supabase).
- Worker/scheduler: persistent worker process.
- LLM: configured provider through privacy gateway.

## Environments
- `local`
- `staging` / `sandbox`
- `production` (only after client/legal approval)

Never mix production and sandbox TMS keys or datasets.

## Deployment steps
1. Provision PostgreSQL and apply migrations.
2. Configure backend secrets.
3. Deploy API and worker.
4. Verify health endpoints and database connectivity.
5. Create sandbox tenant key using TMS API for development/evaluation.
6. Run TMS contract smoke tests.
7. Run evaluator tests.
8. Deploy frontend and configure backend origin.
9. Verify CORS, secure cookies and role access.
10. Run a synthetic NDR through full flow.

## Release checks
- Migrations are reversible or have a documented recovery plan.
- Worker concurrency and rate limiter are configured.
- Logs are redacted.
- TMS credentials are encrypted.
- Poller and reconciliation jobs are active.
- Alerting is configured for repeated TMS failures, queue backlog, opt-out write failures and PII incidents.
