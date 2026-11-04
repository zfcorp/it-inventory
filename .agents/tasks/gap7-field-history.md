# Gap #7 — Field-level edit history for assets

## Status
Complete. `npx tsc --noEmit` passes (exit code 0).

## Summary
The Edit Asset save path now records exactly which fields changed and what the
old vs new values were. The diff is written both to `asset_history` (visible in
the Asset Detail History tab) and to `audit_logs` (visible in the Audit Log
page Details column). No schema changes — only existing columns are used.

## Files changed
1. `src/components/AssetFormModal.tsx` — diff computation + conditional writes in the EDIT path only.
2. `src/pages/AssetDetailPage.tsx` — multi-line rendering of ` | `-separated history values.
3. `src/pages/AuditLogPage.tsx` — expandable diff in the Details column.

## Diff logic (AssetFormModal, `handleSave` → `if (isEdit)` branch)

The diff is computed between the original `asset` prop and the new `payload`,
**before** the `supabase.from('assets').update(...)` call.

Normalization: `normVal(v)` maps `null` / `undefined` / `''` (after trim) all to
`''`. A change is recorded only when the normalized old and new values differ —
so `null → ''` is NOT a change. When a side is empty it is labeled `(empty)`.

Fields compared (human-readable labels):
- `particulars` → 'Particulars'
- `asset_id` → 'Asset ID'
- `serial_no` → 'Serial No.'
- `cost_per_unit` → 'Cost Per Unit' — compared as numbers; formatted with `formatPeso` for display
- `status` → 'Status'
- `category_id` → 'Category' — id resolved to category name via the `categories` prop
- `branch_id` → 'Branch' — id resolved to branch name via the `branches` prop
- `issued_to_employee_id` → 'Issued To' — id resolved to employee name via the `employees` prop
- `date_acquired` → 'Date Acquired'
- `date_issued` → 'Date Issued'
- `location` → 'Location'
- `notes` → 'Notes'

Each changed field produces `{ field, from, to }`.

### Writes after a successful update
- `statusChanged = normVal(asset.status) !== normVal(autoStatus)`.
- The pre-existing status-specific `asset_history` entry (`action: 'Asset Updated'`,
  previous/new = status only) is kept **only when the status actually changed**.
- A single field-level `asset_history` entry is written **only when there is at least
  one change**:
  - `action: 'Asset Edited'`
  - `previous_value: changes.map(c => `${c.field}: ${c.from}`).join(' | ')`
  - `new_value: changes.map(c => `${c.field}: ${c.to}`).join(' | ')`
  - `notes: `${changes.length} field(s) changed``
- `logAudit` is called (replacing the old call) **only when there is at least one change**:
  - `action: `Updated asset ${form.asset_id}``
  - `previousValue` / `newValue`: first 3 changes joined with ` | ` (keeps narrow columns readable)
  - `details: JSON.stringify(changes)` — the full diff as JSON
- If nothing changed, neither `asset_history` nor `audit_logs` is written; the asset
  row is still updated in the DB.
- IMEI save and `onSaved()` are unchanged.

The ADD path is untouched.

## AssetDetailPage — History tab
New `HistoryValues` component renders the previous/new pair. When either side
contains the ` | ` separator, each segment is shown on its own line (segment i of
previous paired with segment i of new); otherwise the original inline
`previous → next` rendering is used. Status-only entries (no ` | `) still render
inline exactly as before.

## AuditLogPage — Details column
New `parseDiff` parses `details`; if it is a non-empty JSON array of
`{ field, from, to }`, a `DiffDetails` component shows a `▸ N field change(s)`
indicator that expands on click to list each `field: from → to` line. Non-diff or
absent `details` fall back to the raw value / em-dash, preserving existing rows.
The Previous / New Value columns are unchanged.

## Verification
- `npx tsc --noEmit` from project root → exit code 0, no type errors.
- Re-read the final `AssetFormModal` edit path: diff computed before update,
  status entry gated on `statusChanged`, diff entry + `logAudit` gated on
  `changes.length > 0`, ADD path and IMEI/onSaved untouched.
