# System Gaps Analysis — IT Inventory (it-inventory)

Read-only investigation of `C:\Users\zfina\OneDrive\Desktop\IT Tech\it-inventory` @ commit `d986666` (main). Every gap below is verified against the file contents cited, unless explicitly marked **[needs confirmation]**.

---

## Summary

The app is a solid single-tenant CRUD tracker, but it has one **critical security hole** (the Supabase service-role key is shipped inside the browser bundle and used there), a **broken forgot-password flow** (redirect to a route that does not exist), and **schema drift** (the app writes columns and status values the checked-in migrations do not define). Beyond that, the standard asset-management feature set is missing notifications, warranty/licensing tracking, bulk operations, and any test or CI safety net. The top fixes, in order: rotate and remove the service-role key from the client, add a `/reset-password` route, write the missing migration to reconcile schema and code, and harden error handling and RLS.

---

## 1. Security gaps

### 1.1 CRITICAL — Service-role key exposed in the browser bundle

- `src/lib/supabaseAdmin.ts` reads `import.meta.env.VITE_SUPABASE_SERVICE_ROLE_KEY` and builds a Supabase client with it. Any `VITE_*` variable is inlined verbatim into the public JavaScript bundle by Vite at build time.
- It is used client-side: `src/pages/UsersPage.tsx` (import at line 4, `handleChangePassword` around lines 99–110) calls `adminClient.auth.admin.updateUserById(...)` from the browser to reset other users' passwords.
- `.env` currently contains a real service-role JWT (`VITE_SUPABASE_SERVICE_ROLE_KEY=eyJ...role is "service_role"...`, `exp` ≈ year 2037). `.env` is git-ignored (verified: `git ls-files` shows only `.env.example`), but the key ships in the deployed bundle whenever the Vercel build has this env var set — which it must for the admin password-reset feature to work at all.
- The README itself warns (Environment Variables section): "Never expose it on a public-facing deployment" — the code contradicts the doc.
- Impact: anyone who opens the deployed site can extract the key from the JS bundle and get full read/write access to every table, bypassing all RLS, plus the auth admin API.
- Fix: rotate the service-role key immediately in the Supabase dashboard, remove `VITE_SUPABASE_SERVICE_ROLE_KEY` from Vercel env, and move password-reset-for-others into a Supabase Edge Function that checks the caller is an admin. Delete `src/lib/sabaseAdmin` usage from the client.

### 1.2 CRITICAL — Forgot-password flow is broken

- `src/pages/LoginPage.tsx` (lines 27–31) calls `supabase.auth.resetPasswordForEmail(forgotEmail, { redirectTo: window.location.origin + '/reset-password' })`.
- `src/App.tsx` defines no `/reset-password` route (routes are only `/login`, `/`, `inventory`, `inventory/:id`, `employees`, `employees/:id`, `maintenance`, `replacement`, `reports`, `audit-log`, `users`, `settings`, and the catch-all `*` → redirect to `/`). The recovery link therefore lands on the catch-all and bounces to the login page with no way to set a new password.

### 1.3 HIGH — Forgible audit trail and history

- `src/utils/auditLogger.ts` inserts into `audit_logs` with a client-supplied `user_name` (line ~22). The migration `supabase/migrations/001_initial_schema.sql` grants `INSERT` on `audit_logs` and `asset_history` to **any authenticated user** (`"Auth insert"` policies), and the `user_name` / `changed_by_name` values come from the browser. Any authenticated user can write fake entries implicating others, and there is no server-side trigger recording `auth.uid()`.
- UI-level role guards only hide pages; the actual data protection relies on the RLS policies, which are reasonable for writes but allow every authenticated user to SELECT everything, including `audit_logs` (route guard for the audit page is UI-only).

### 1.4 MEDIUM — User input interpolated into PostgREST filter strings

Raw search text is embedded in `.or(...)` / `.ilike(...)` strings in at least 8 places: `src/components/layout/Header.tsx:70`, `src/pages/AuditLogPage.tsx:70`, `src/pages/EmployeesPage.tsx:67`, `src/pages/InventoryPage.tsx:169`, `src/pages/MaintenancePage.tsx:85`, `src/pages/ReplacementPage.tsx:81`, `src/components/HardwareRequestForm.tsx:225`, `src/components/HardwareIssueForm.tsx:185`. A query containing `,`, `(`, `.` or `%` (e.g. employee search "Dela Cruz, Jr.") breaks or silently alters the filter. Not SQL injection, but a correctness/robustness bug at a trust boundary.

### 1.5 MEDIUM — Auth and account gaps

- No email-confirmation/verification flow visible in `UsersPage.handleAddUser` — it signs up and immediately inserts a profile; whether Supabase's "confirm email" is on is a project setting **[needs confirmation in the Supabase dashboard]**.
- `user_profiles` has no self-service UPDATE policy (only the admin one in migration 001), so users can never edit their own name; and there is no deactivation check — `is_active` exists in the schema but I found no code that rejects sign-in for inactive users.

---

## 2. Data-model gaps (schema drift + missing structures)

### 2.1 CRITICAL — App writes fields the migrations never created

- `employees.position` is in `src/types/index.ts` (line 56) and sent on insert/update in `src/pages/EmployeesPage.tsx` (payload line ~170), but `supabase/migrations/001_initial_schema.sql` has no `position` column. The repo's own note `.agents/tasks/low-effort-gaps.md` (lines 41–43, 133–136) admits the column must be added "manually in Supabase" and that until then values are silently dropped.
- `assets.location` is in the type (line ~60, "physical location") and exported by `src/utils/export.ts`, but neither migration adds it (001 defines `branch_id`; 002 adds `issued_to_branch_id` only).
- Status enums diverge: `src/types/index.ts` / `src/utils/constants.ts` include `'Released'`, `'Disposed'`, maintenance results `'Broken'`, `'Retired'`, replacement status `'Cancelled'` — none of which appear in the CHECK constraints of migration 001. Conversely, the DB CHECK allows `'Issued'`, which is missing from `ASSET_STATUSES` in `src/utils/constants.ts` while `export.ts` import instructions list it as valid. Either the live DB was altered out-of-band **[needs confirmation: run `\d assets` / check enum values in Supabase]** or these writes fail at runtime.
- Net effect: there is no migration `003+`; the migration folder no longer describes the live schema, so any fresh environment (or Supabase project reset) will break the app.

### 2.2 Missing structures for standard ITAM features

Verified absent from both migrations and `src/types`:
- **Warranty as data**: warranty is only a free-text JSONB field label (`'Warranty Expiration'` in `AssetDetailPage.tsx` field lists, lines 18–23); no queryable `warranty_expiry DATE` column, so no expiry report/alert is possible.
- **Software/license tracking**: no table, no type, no UI (grep for "license/software" matches only README and package-lock).
- **Vendor/supplier/purchase-order** fields on assets: only `cost_per_unit` and `date_acquired`.
- **Assignment lifecycle beyond current state**: `issued_to_employee_id` + `date_issued` are single current-value fields; history exists in `asset_history` but there is no `expected_return_date`, no checkout/return scheduling, and a returned asset overwrites `date_issued` to null (verified in `EmployeeProfilePage.handleReturn`, lines ~105–109), losing the issue date except in history text.
- **Depreciation / disposal records**: statuses `Retired`/`Disposed` (if they even exist in the DB) with no disposal date, reason, or book value.
- **Employee uniqueness**: no unique constraint on `employees.email`; import auto-creates employees by name match, inviting duplicates.
- **Asset `updated_at` trigger**: the column exists but nothing maintains it server-side; the app sets `updated_at` manually in some updates (`ReplacementPage.tsx:182`) and not others, so it is unreliable.

---

## 3. Functional gaps (verified absences)

1. **No notifications/reminders.** `grep "reminder|notification|cron"` across the repo: no matches. The `Bell` button in `src/components/layout/Header.tsx` (line 261) has no `onClick` — a dead placeholder. No `supabase/functions/` directory exists (only `supabase/migrations/`). So no warranty expiry, overdue-maintenance, or replacement-request alerts.
2. **No bulk operations.** The only bulk feature is Excel import (`ImportModal.tsx`). No multi-select/checkbox anywhere in the inventory UI (grep for `checkbox|selectedIds|multi-select`: no matches) — no bulk assign, return, retire, or branch-move.
3. **No real approval workflow.** `HardwareRequestForm.tsx` is a *printable form* with signature lines; `replacement_requests` has statuses but no approver column, no notification to approvers, no request → PO → receive chain.
4. **Incomplete reporting.** `ReportsPage.tsx` exports asset lists and the employee accountability sheet; there is no aging report (assets in repair/replacement for N days), no cost/maintenance-spend rollup, no warranty-expiry or audit-summary report.
5. **Role granularity is 3 fixed roles** (`admin/staff/viewer`, `types/index.ts`). No per-branch or per-department scoping: a staff user of one branch can edit every branch's assets.
6. **Lifecycle state machine is unconstrained**: any status can be set to any other from the UI (e.g. `Retired` → `Working`); `Issued` vs `Working` semantics overlap with no rule.
7. **Search doesn't cover IMEI or location** — `Header.tsx` global search matches `asset_id`, `particulars`, `serial_no` only; IMEI (stored in `asset_details.detail_data` JSONB) is unsearchable, as is any JSONB field, because there is no GIN index / computed column for it.

---

## 4. Code-quality / architecture gaps

1. **Silent query failures.** Many fetches destructure only `{ data }` and discard `error`: `UsersPage.fetchUsers` (line 37), `AuditLogPage` (line 72), `ReplacementPage` (line 68), `MaintenancePage` (line 87), `Header.tsx` global search, `DashboardPage` (lines 102, 249, 353). On failure the UI shows an empty list with no error state.
2. **Dead/leftover code.** `src/counter.ts` (Vite template leftover, 9 lines), `src/style.css`, `src/assets/typescript.svg`, `src/assets/hero.png`, `src/assets/logo.png.png`, `public/logo.png.png` (doubled extension), `src/assets/logo.ts`. Also a whole nested stale copy of the project at `it-inventory/it-inventory/` (git-ignored via the `it-inventory` line in `.gitignore`, but present on disk and confusing).
3. **Duplicate status/enum definitions** drift between `types/index.ts`, `constants.ts`, the SQL CHECK constraints, and the import-template instruction sheets in `export.ts` (which list `'Issued'` as valid while the constants omit it and DB may not accept `'Released'`/`'Disposed'`).
4. **Component size/monolith pages.** `DashboardPage.tsx` (551), `InventoryPage.tsx` (514), `ReplacementPage.tsx` (503), `SettingsPage.tsx` (447), `AssetFormModal.tsx`` (463), `ImportModal.tsx` (452) lines each — data fetching, mapping and rendering inline in the pages, with no shared data-access layer; the same Supabase query patterns are re-implemented per page.
5. **Dashboard scalability.** `DashboardPage.tsx` line ~353 fetches all assets (`.select('id, status, cost_per_unit, ...')` with no `.range()`) to compute stats — fine at hundreds of rows, degrading at tens of thousands.
6. **Dependency risk.** `xlsx@^0.18.5` (package.json) is the known-vulnerable SheetJS npm line (prototype-pollution/ReDoS CVEs; SheetJS stopped publishing fixes to npm). Should-fix: migrate to the SheetJS CDN build or `exceljs`.

---

## 5. Operational gaps

1. **No tests.** `package.json` has no `test` script and no test framework (`devDependencies`: vite/tailwind/typescript tooling only). Nothing verifies the import parsers, status transitions, or export helpers.
2. **No CI for the real deployment.** The only workflow, `.github/workflows/deploy.yml`, builds and publishes **GitHub Pages** (with `vite.config.ts` switching `base` to `/it-inventory/` under `GITHUB_ACTIONS`) — a second, competing deployment target, while production is Vercel, which has no lint/typecheck gate beyond the build itself. There is no lint config at all (no eslint/prettier files in the repo).
3. **No monitoring/error tracking.** No Sentry or equivalent; `auditLogger.ts` swallows failures to `console.error`.
4. **No DB backup/restore procedure documented.** Nothing in the repo; Supabase PITR/backups are dashboard settings **[needs confirmation: check the Supabase project's backup add-on]**.
5. **No seeded admin bootstrap in migrations.** Migration 001 ends with manual instructions for creating the first admin — a chicken-and-egg step that is easy to skip.

---

## Prioritized recommendations

**Critical (do now)**
1. Rotate the Supabase service-role key, remove `VITE_SUPABASE_SERVICE_ROLE_KEY` from Vercel, and move the other-user password reset into an Edge Function. (1.1)
2. Add the `/reset-password` route and a set-new-password page. (1.2)
3. Write migration `003_schema_reconcile.sql`: add `employees.position`, `assets.location`, reconcile status CHECK constraints with the union of UI/DB values (or move statuses to a Postgres enum kept in one place), plus a trigger for `assets.updated_at`. Apply and verify against the live DB. (2.1)

**Should-fix (next sprint)**
4. Server-side audit integrity: DB trigger on `audit_logs`/`asset_history` that stamps `auth.uid()` and rejects client-supplied identity. (1.3)
5. Escape/sanitize all `.or()` filter inputs, or switch to `.textSearch()`/ILIKE with bound params. (1.4)
6. Add `{ error }` handling to every fetch; show an error state instead of an empty list. (4.1)
7. Add a test framework (Vitest) starting with the pure logic — import parsing, date parsing, export row mapping — plus a typecheck CI job on push. (5.1, 5.2)
8. Delete dead code and the nested `it-inventory/it-inventory` copy. (4.2)

**Nice-to-have (roadmap)**
9. Queryable `warranty_expiry` column + expiry dashboard alert; email notification via a scheduled Edge Function.
10. Software/license table and per-seat assignment.
11. Bulk multi-select operations on the inventory grid.
12. Replace `xlsx@0.18.5`; per-branch role scoping; aging and spend reports.

---

## Verified vs. needs confirmation

**Verified in code/migrations:** every item in sections 1.1–1.4, 2.1 (drift), 2.2, 3, 4, 5.1–5.3, 5.5, with files and lines cited above.

**Needs the user / Supabase dashboard to confirm:**
- Whether the live database already has `employees.position`, `assets.location`, and the extended status CHECKs applied out-of-band (the repo's own task notes say position was added manually — if so, only the missing migration file is the gap, not the column).
- Whether `VITE_SUPABASE_SERVICE_ROLE_KEY` is actually set in the Vercel project (it must be for the UsersPage password feature to function, which is itself proof it's exposed).
- Whether Supabase email confirmation is enabled for sign-ups.
- Whether Supabase PITR/backups are enabled for the project.
