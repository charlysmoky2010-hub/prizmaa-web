# PRIZMAA cloud access — root cause and recovery evidence (2026-12-26)

Scope: read-only provider checks, public HTTP/DNS probes and a single free-tier
restore attempt. No member data, Auth users, RLS policies, billing settings or
deployments were changed. No database cleanup was performed.

## Observed facts

| Check | Observation |
| --- | --- |
| Supabase project | `prizmaa-founder-private`, ref `iyxmfiyvikrbfrscsaja`, region `eu-central-1`, created 2026-10-16, status **INACTIVE** |
| Supabase service health | `No active services available` |
| `<ref>.supabase.co` A record | NXDOMAIN from local resolver, Cloudflare DoH and Google DoH |
| `db.<ref>.supabase.co` A record | NXDOMAIN |
| `<ref>.storage.supabase.co` | Still resolves; `/storage/v1/version` returns **HTTP 540** |
| `supabase.co` apex | Resolves normally |
| Local public probe (2026-12-26) | 6/9 passed (static beta pages), 3/9 failed with `ENOTFOUND` (Auth health + two anonymous RLS checks) |
| Last GitHub workflow run before this change | Run `50871584934` (2026-12-21, `surgery/cloud-recovery-20261221`): build + security job **success**; `public-runtime` probe **failure** (6/9, `ENOTFOUND`) |
| Free-tier restore attempt via Management API | **HTTP 402**; no body detail was exposed by the connector. Project remained `INACTIVE` |

## Root cause chain

1. The Supabase project is **paused/inactive**. Supabase's documented 540
   response on the storage hostname confirms the project still exists; it was
   not deleted. Paused Free-plan projects stop serving their API hostname, so
   `<ref>.supabase.co` returns NXDOMAIN. The `ENOTFOUND` in CI is therefore a
   symptom of the paused backend, not a resolver fault in the GitHub runner and
   not a typo in the project reference.
2. Restoring the paused project is refused with **HTTP 402**. Supabase documents
   402 as a service restriction under its Fair Use Policy (quota overage), which
   applies to all projects in the affected organization. The earlier local
   decision record `PRIZMAA_PLATFORM_DECISION_20261102.md` (SSD, read-only)
   already documented a 402 with `exceed_db_size_quota` in the same shared
   organization: PRIZMAA's own database was about 14 MB, while the related
   TITANIUS/SPINOZA project held about 1.6 GB against the 500 MB Free database
   limit (about 1.2 GB was `net._http_response`).
3. The older 402 quota error and today's DNS error are therefore **two links in
   the same chain**, not the same message: the 402 is what blocks the restore;
   the pause is what withdraws DNS. Neither proves the PRIZMAA data is corrupted.
4. PR #11's new `test:release-gate` step had not run in GitHub Actions because
   the workflow's `pull_request` trigger only matched PRs targeting `main`,
   while PR #11 targets `surgery/cloud-recovery-20261221`.

## What is not allowed, and therefore not done

- No data deletion (for example, trimming the other project's
  `net._http_response`) without explicit owner approval for that data.
- No paid plan, no new subscription, no billing change.
- No bypass of RLS, Auth or release gates, no public signup or member discovery.
- No claim of release readiness from a static preview alone.

## Free, non-destructive options (need a human decision where data moves)

1. Bring the shared organization back under the Free quota by archiving or
   clearing non-PRIZMAA operational data with owner approval, then retry the
   free restore. PRIZMAA itself is small and its settings/data stay intact.
2. Move the paused PRIZMAA project to a Free organization without the
   restriction (paused projects do not count toward the two-active-project
   limit; transfer eligibility must be confirmed in the Supabase dashboard).
3. Until one of those is done, keep the static preview online, keep the private
   beta closed, and use the separate local PRIZMAA server (port 8092, SSD) as
   the interim private workspace.
4. After a successful restore, confirm real activity to reduce re-pausing risk
   and rerun `node scripts/probe-prizmaa-public.mjs`; only a 9/9 result plus
   authorized human E2E testing may advance the release gate.

## Changes in this branch

- `scripts/prizmaa-runtime-diagnosis.mjs`: pure classifier for DNS, paused (540),
  quota/restriction (402), RLS-exposure and transport failures.
- `scripts/probe-prizmaa-public.mjs`: records a failure class per check and
  prints a diagnosis summary. It still exits non-zero on any failure.
- `scripts/test-prizmaa-runtime-diagnosis.mjs`: deterministic tests for every
  classification above, including the observed 6/9 outage.
- `.github/workflows/prizmaa-ci.yml`: runs the diagnosis tests in the verify job
  and allows validation on PRs targeting integration branches, not only `main`.

## Verification limits

- The live probe is expected to stay at 6/9 until the Supabase project is
  restored. A static preview 200 is not proof of authentication or member E2E.
- No real-member authentication, messaging or data-rights E2E test was run.
- This branch does not restore the project, change billing or delete data.
