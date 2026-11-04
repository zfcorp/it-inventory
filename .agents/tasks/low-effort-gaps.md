# Low-Effort Gaps — Fix Report

Workflow: `wf_f47a3ad329a6a964`
Verification: `npx tsc --noEmit` → exit code 0, no type errors.

---

## GAP 4 — Date issued auto-populated on assignment
**File:** `src/components/AssetFormModal.tsx`
**Change:** In the "Issued To → Employee" `<select>` `onChange`, when a non-empty
employee is chosen and `form.date_issued` is currently empty, set it to today's
date (`YYYY-MM-DD`). An existing `date_issued` is never overwritten.
**Result:** Issue date auto-fills on first assignment only.

## GAP 5 — Return date capture
**File:** `src/components/AssetFormModal.tsx`
**Change:** In `handleModeChange`, when switching to `none` (Unassigned) while
editing an asset that currently has an employee assigned
(`isEdit && asset?.issued_to_employee_id`), set `form.date_issued` to today and
prepend a `Returned: <today>` note to `form.notes` (only if that prefix is not
already present). Not applied when adding a new asset.
**Result:** Unassigning an issued asset records the return date and a return note.

## GAP 6 — Missing employee fields: position/job title
**Files:** `src/types/index.ts`, `src/pages/EmployeesPage.tsx`,
`src/pages/EmployeeProfilePage.tsx`
**Changes:**
- Added `position: string | null` to the `Employee` type.
- Added a "Position / Job Title" field to the Add/Edit employee modal.
- Included `position` in the insert/update payload.
- Showed `position` as a third (small gray) line under name/department in the
  employee list table when present.
- Added a "Position" column to the XLSX import template and parsed it on import
  (reads `Position` / `position` / `Job Title` header). Added a Position column to
  the import preview table and updated the upload hint text.
- Showed `position` on the EmployeeProfilePage info card (Email / Phone /
  Position / Total Assets, now a 4-column responsive grid).
- `src/components/layout/Sidebar.tsx` does not reference employee fields and
  required no change; types compile clean.
**DB column needed:** The Supabase `employees` table needs a `position` column
(`text`, nullable) added manually in Supabase. Until then, inserts/updates
include the field but Supabase silently ignores it (the row still saves).

## GAP 9 — No reject/cancel on Replacement page
**Files:** `src/pages/ReplacementPage.tsx`, `src/utils/constants.ts`,
`src/types/index.ts`
**Changes:**
- Added `'Cancelled'` to the `ReplacementStatus` type.
- Added `'Cancelled'` to `REPLACEMENT_STATUSES` and a red color
  (`bg-red-100 text-red-700`) to `REPLACEMENT_STATUS_COLORS`.
- Added a "Cancel Request" text button inside the Advance cell, visible to
  Admin only, for rows that are not already `Cancelled` or `Completed`.
- Clicking opens the existing `ConfirmDialog`. On confirm: set
  `replacement_requests.status = 'Cancelled'`, set `assets.status` back to
  `Available` (safest default since prior status isn't tracked), write an
  `asset_history` entry (`action='Replacement Cancelled'`, `previous_value='For Replacement'`,
  `new_value='Available'`), and log to audit.
- `allowedNextStatuses` now returns `[]` for `Cancelled` (terminal) and also for
  `Completed` (preserves its existing terminal behavior), and filters
  `Cancelled` out of the "Move to..." advance options (it is reached only via the
  Cancel button).
- The status filter dropdown includes `Cancelled` automatically (maps over
  `REPLACEMENT_STATUSES`).

## GAP 10 — Maintenance records can't be deleted
**File:** `src/pages/MaintenancePage.tsx`
**Changes:**
- Imported `Trash2` from lucide-react and `ConfirmDialog`.
- Added `isAdmin` flag, plus `deleteRecord`/`deleting` state.
- Added a Trash2 icon button per row in the Actions cell, Admin only.
- Clicking opens `ConfirmDialog` with message
  "Delete this maintenance record? This cannot be undone." On confirm: delete
  from `maintenance_records` by id, log to audit, show success toast, refresh.
- Widened the Actions column header to fit both buttons.

## GAP 11 — No search on Replacement page
**File:** `src/pages/ReplacementPage.tsx`
**Changes:**
- Added a text search input (with `Search` icon) next to the status filter.
- Filters the already-fetched `requests` array client-side (PAGE_SIZE is 30) by
  `asset_id`, `particulars`, employee name, and `problem` (case-insensitive).
- The table body now renders the filtered array; the empty state shows
  "No matching requests" when a search yields nothing.

## GAP 12 — Date issued missing on printed Accountability Report
**File:** `src/components/EmployeeAccountabilityReport.tsx`
**Change:** Verified — no code change needed. The PRINT document table already
renders Date Issued via `a.date_issued ? formatDate(a.date_issued) : '—'`, and
the SCREEN preview table already renders Date Issued via
`formatDate(a.date_issued)`. `formatDate` is imported and `date_issued` is
selected in the asset query. Both tables already had the Date Issued column
header and the matching cell. Left as-is.

## GAP 17 — No password confirmation on user create
**File:** `src/pages/UsersPage.tsx`
**Changes:**
- Added `confirmPassword: ''` to the Add User form state and a `passwordError`
  state.
- Added a "Confirm Password" field below the Password field.
- On save, `handleAddUser` validates `form.password === form.confirmPassword`;
  on mismatch it shows "Passwords do not match" below the confirm field and
  aborts the save.
- The error clears when either the Password or Confirm Password field changes.
- Both Password and Confirm Password inputs show a red border while the error is
  active.
- All form-reset call sites updated to include `confirmPassword` and clear the
  error. No changes to the Edit Role modal.

## GAP 18 — IMEI not validated
**File:** `src/components/AssetFormModal.tsx`
**Changes:**
- Added a `validateAndSaveImei` wrapper that, when a non-empty IMEI is not
  exactly 15 digits (`/^\d{15}$/`), fires a soft warning toast
  "IMEI should be 15 digits — saved anyway" and still saves the value. Used in
  both the create and edit save paths.
- Added helper text "Enter 15-digit IMEI number" (small gray) below the IMEI
  input.

## GAP 20 — Peripherals missing detail fields
**File:** `src/pages/AssetDetailPage.tsx`
**Changes:**
- Added `PERIPHERAL_FIELDS = ['Brand','Model','Serial Number','Condition',
  'Warranty Expiration','Notes']`.
- `getFields` now returns `PERIPHERAL_FIELDS` when the category name includes
  any of: `keyboard`, `mouse`, `headset`, `webcam`, `docking`, `charger`, `hub`,
  `hdmi`, `adapter`, `peripheral`. Placed after the network/printer/phone checks
  so `Hub Switch`/`Network Switch` still resolve to network fields, while
  `USB Hub` resolves to peripherals. `MONITOR_FIELDS` remains the final fallback.

---

## Manual Supabase changes required
- **`employees.position`** — add a `text` (nullable) column to the `employees`
  table. Without it, the position field is sent on insert/update but silently
  ignored by Supabase, so values won't persist until the column exists.
