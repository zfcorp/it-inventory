# Gap #1 — Asset Return Workflow

## Summary

Implemented a dedicated asset return flow that guides an admin/staff user through returning an assigned asset. The flow captures who returned it, the date returned, a return reason, optional notes, and sets the asset status (defaulting to `Available`). It writes both an `asset_history` entry and an `audit_logs` entry.

## Changes

### A. New component — `src/components/ReturnAssetModal.tsx`

A reusable modal (size `md`) that:
- Shows a read-only blue info row: "Returning from: {employee name}".
- **Return Date** — `DateInput`, required, defaults to today (YYYY-MM-DD).
- **Reason** — required select with: Resigned, Transferred, Defective, End of Assignment, Upgrade/Replacement, Other.
- **Asset Status After Return** — select from `ASSET_STATUSES`, defaults to `Available`.
- **Notes / Condition on Return** — optional textarea (2 rows).

On confirm:
1. Validates return date and reason are non-empty (inline errors).
2. Updates the asset row: clears `issued_to_employee_id`, `issued_to_branch_id`, `date_issued`; sets `status` and `notes`; bumps `updated_at`.
3. Inserts an `asset_history` row (`action: 'Asset Returned'`, `previous_value` = employee name, `new_value` = return status, `notes` = reason · date · notes).
4. Calls `logAudit` with the return action, employee name as previous value, return status as new value, and a JSON details payload.
5. Calls `onReturned()`.

Error toasts (e.g. supabase failure) are shown from the modal; the success toast is shown by the parent via `onReturned`, matching the existing `AssetFormModal` pattern and avoiding duplicate toasts.

### B. `src/pages/InventoryPage.tsx`

- Imported `ReturnAssetModal` and the `CornerDownLeft` icon.
- Added `returnAsset` state.
- Added a Return button (`CornerDownLeft`, size 13, title "Return Asset", `hover:bg-teal-50 hover:text-teal-600`) in the Actions column of **both** the standard inventory table and the phone/tablet table. Visible only when `canEdit && asset.issued_to_employee_id`.
- Mounted `ReturnAssetModal` at the bottom; `onReturned` closes the modal, refetches assets, and shows a success toast.

### C. `src/pages/AssetDetailPage.tsx`

- Imported `ReturnAssetModal` and the `CornerDownLeft` icon.
- Added `returnModal` state.
- Added a "Return Asset" button (`CornerDownLeft`, size 14) next to the Edit button in the header, visible only when `canEdit && asset.issued_to_employee_id`.
- Mounted `ReturnAssetModal` at the bottom; `onReturned` closes the modal, refetches all data, and shows a success toast.

## Verification

- `npx tsc --noEmit` — passed (exit code 0, no errors).
- No database schema changes; existing `assets`, `asset_history`, and `audit_logs` tables are used as-is.

## Notes

- The asset `notes` field is overwritten with the return notes on return (per spec). Pre-existing notes on the asset row are not preserved through this action.
