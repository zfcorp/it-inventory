# Service-role key removed from browser, reset-password route, schema reconcile

This change closes the three critical gaps from the system analysis: the service-role key no longer ships to the browser (admin password resets now go through a new `admin-reset-password` Edge Function that verifies the caller's JWT and `user_profiles.role` server-side), the forgot-password flow has a working landing page at `/reset-password` that consumes the recovery session and calls `supabase.auth.updateUser`, and `supabase/migrations/003_schema_reconcile.sql` reconciles the database with the statuses and columns the app actually writes (`employees.position`, `assets.location`, widened CHECK constraints, an `assets.updated_at` trigger). `src/lib/supabaseAdmin.ts` is deleted, the env var is gone from `.env`/`.env.example`, and the README carries a mandatory key-rotation note. The grep gate passes: no `VITE_SUPABASE_SERVICE_ROLE_KEY` reference remains anywhere in `src/`, `vite.config.ts`, or the build config, and the build is recorded as passing in the commit message.

**Watch for:** the Edge Function's specific error messages ("Only admins can reset passwords", password validation) will never reach the admin UI because `fnError.context` is a `Response` object, not parsed JSON (likely). The fix is incomplete until out-of-band steps happen in the right order: rotate the service-role key, deploy the Edge Function, apply migration 003, and remove the env var from Vercel — until the function is deployed, admin resets of other users' passwords will fail. The Supabase project must also have the reset-password redirect URL whitelisted in Auth settings.

**Verdict**: APPROVED

## High-level view

The service-role key moved from the browser bundle to Deno server-side env in one clean cut: the client now calls `supabase.functions.invoke('admin-reset-password')`, the function authenticates the caller with their session JWT, checks `user_profiles.role = 'admin'` via the service-role client, validates the body, and performs `updateUserById`. The hole is only fully closed once the key is rotated in the Supabase dashboard, which the README instructs but cannot do for the owner.

The recovery flow follows Supabase's implicit/PKCE session detection: the link's tokens are exchanged by the existing client (default `detectSessionInUrl`), the page listens for `PASSWORD_RECOVERY`/`SIGNED_IN` plus an initial `getSession`, and renders an expired-link fallback otherwise. It correctly lives outside the protected route tree.

Schema reconcile is idempotent by design: DO blocks drop any status-mentioning CHECK on `assets`, `maintenance_records`, and `replacement_requests`, then re-add them with the full union, so the migration is safe to re-run on a live database that was already patched out-of-band. The status set in `types/index.ts`, `constants.ts`, and the import templates in `export.ts` now all include `Issued` and agree with the SQL.

Deployment sequencing is the main operational risk: the Edge Function, migration, and key rotation are all manual steps; the README documents them but nothing verifies they happened, and the admin password-reset feature is dead until the function exists in the Supabase project.

<details>
<summary>Issues (4)</summary>

1. **Edge Function error text lost in transit** — `UsersPage` reads `fnError.context.error`, but supabase-js's `FunctionsHttpError.context` is a raw `Response`, so admins see the generic "Function returned an error" instead of the function's specific message. Parse the response body (`await fnError.context.json()`) or return the message in a way the client extracts.
2. **Deploy-before-use ordering not enforced** — until `supabase functions deploy admin-reset-password` runs, admin resets of other users' passwords fail with a function-not-found error. Deploy the function before (or together with) the Vercel redeploy that drops the env var.
3. **Reset redirect URL whitelisting** — `redirectTo: origin + '/reset-password'` only works if that URL is in the Supabase project's Auth → Redirect URLs allowlist; otherwise the recovery email links to the default site URL and the flow breaks again. Add the URL in the dashboard.
4. **No automated coverage for the new paths** — the project has no test framework, so the recovery flow, the status union, and the Edge Function's admin gate are verified only by manual use; at minimum the status-set agreement between `constants.ts` and migration 003 could be a one-file sync check.

</details>

<details>
<summary>Details</summary>

### Admin reset moved behind an authenticated Edge Function

The design is the standard Supabase pattern for privileged operations: the browser sends only an anon-key request carrying the caller's session JWT, and every escalation decision happens server-side. The function verifies the token with `getUser`, then reads `user_profiles.role` through the service-role client, which the caller cannot influence. It validates `user_id` and enforces a 6-character minimum on `new_password` before calling `updateUserById`. The client-side branch for changing one's own password still uses the session's `updateUser` — no server round-trip when the actor is the owner.

The one defect is in the failure path on the client (confirmed): supabase-js returns a `FunctionsHttpError` whose `context` is the raw `Response` object. `fnError.context.error` is therefore always `undefined`, and the first fallback `fnError.message` is the fixed string "Function returned an error", so the function's carefully written 401/403/400 messages never surface in the toast. The reset itself still works or fails correctly; only the diagnostics are lost. Fix by parsing the body: `const body = await fnError.context.json().catch(() => ({}))` and using `body.error`.

Nothing else in the client references the deleted module or the removed env var — the grep across `src/`, `vite.config.ts`, and build config is clean, matching the gate.

### Recovery flow at /reset-password

The page handles both halves of the flow the analysis found broken: the route now exists (registered outside `ProtectedRoute`, so an unauthenticated visitor from an email link can use it), and the token exchange relies on supabase-js's default `detectSessionInUrl` rather than hand-parsing the URL hash. The `PASSWORD_RECOVERY` event is the canonical signal; the fallback `getSession()` covers a page reload after the session is already established. The expired-link fallback with a return-to-login button covers stale tokens. Password rules (min 6, match confirm) mirror the Edge Function's own check, so client and server agree.

The remaining external dependency (likely): Supabase only honors `redirectTo` if the target is in the project's Auth redirect allowlist. If `https://<vercel-domain>/reset-password` isn't listed, the email link goes to the Supabase default site URL and the user lands back at the login page. That's a dashboard setting, not code, but the flow isn't done until it's set.

### Schema reconcile migration

The migration reads as though it was written knowing the live database may already be half-patched: every column add is `IF NOT EXISTS`, the constraint swaps locate existing CHECKs by table plus a `status`/`result` substring in the definition and drop them before re-adding, and the trigger is `CREATE OR REPLACE` plus `DROP TRIGGER IF EXISTS`. Re-running it is a no-op-equivalent reshape. The unions now match the code on all three enums: assets gain `Released`/`Disposed`/`Issued`, maintenance gains `Broken`/`Retired`, replacement gains `Cancelled`, and the type union, `ASSET_STATUSES`, `STATUS_COLORS` (new `Issued` entry), and both import templates in `export.ts` all enumerate the same twelve asset statuses. The `updated_at` trigger removes the app's reliance on every call site remembering to set it manually.

One latent sharp edge (possible, not triggered by the current schema): the drop loops match any CHECK whose definition mentions `status`, so a future unrelated constraint on a status-adjacent column would be silently dropped by a re-run. Given the current column sets, nothing matches except the intended constraints.

### Sequencing and what remains outside the repo

The README operationalizes the residual manual steps: rotate the service-role key (non-negotiable, since the old key was extractable from every previously deployed bundle — removing the variable now does not un-leak it), remove the env var from Vercel and redeploy, deploy the Edge Function, and apply migration 003. The order matters: deploy the function before relying on the feature, and rotate the key before treating the exposure as closed. `.env.example` now documents the function secret instead of the client variable, and the `.env` on disk has only URL and anon key.

No tests exist in the project and none were added; the build/tsc pass recorded in the commit message is the only automated gate, and the diff contains no unrelated refactors — every hunk maps to one of the three fixes.

</details>

<details>
<summary>Files changed</summary>

- `.env.example` — service-role variable removed; Edge Function secret and deploy commands documented; placeholder URL/anon key.
- `README.md` — env section rewritten; mandatory key-rotation migration steps; migration order note; new page in the tree.
- `src/App.tsx` — public `/reset-password` route registered.
- `src/lib/supabaseAdmin.ts` — deleted (client-side service-role client removed).
- `src/pages/ResetPasswordPage.tsx` — new: recovery session detection, new-password form, expired-link fallback.
- `src/pages/UsersPage.tsx` — admin reset of another user's password now invokes the Edge Function; banner text updated.
- `src/types/index.ts` — `'Issued'` added to `AssetStatus`.
- `src/utils/constants.ts` — `Issued` in `ASSET_STATUSES` and `STATUS_COLORS`; sync comment pointing at migration 003.
- `src/utils/export.ts` — import templates list the full status set including `Released`/`Disposed`.
- `supabase/functions/admin-reset-password/index.ts` — new Edge Function: JWT + admin-role check, body validation, service-role `updateUserById`.
- `supabase/migrations/003_schema_reconcile.sql` — new: `employees.position`, `assets.location`, reconciled CHECK constraints, `assets.updated_at` trigger.

Full diff: `git -C 'C:\Users\zfina\OneDrive\Desktop\IT Tech\it-inventory' diff d986666..HEAD`

</details>
