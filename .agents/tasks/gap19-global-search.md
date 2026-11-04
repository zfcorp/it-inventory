# Gap #19 — Global Search

## Status
Complete

## Summary
Added a site-wide global search bar to the header that searches across both assets and employees and shows results in a dropdown with click-through navigation. All changes are contained to `src/components/layout/Header.tsx`.

## Changes
- **File:** `src/components/layout/Header.tsx` (only file modified)
  - Added imports: `Search`, `Loader2`, `Package`, `Users` (lucide-react); `supabase` (`../../lib/supabase`); `StatusBadge` (`../ui/StatusBadge`); `AssetStatus` type (`../../types`).
  - Added a `GlobalSearch` component (defined in the same file, above `Header`).
  - Mounted `GlobalSearch` in the Header JSX between the page title and the right-side `ml-auto` div, inside `<div className="flex-1 max-w-xs mx-4 hidden md:block relative">`.

## GlobalSearch behavior
- Input with a `Search` icon (size 14) on the left and a `Loader2` spinner (animate-spin) on the right while querying. Placeholder: "Search assets, employees...".
- Debounce: 300ms after typing stops.
- Minimum 2 characters before querying.
- Runs two parallel Supabase queries:
  - Assets: `.from('assets').select('id, asset_id, particulars, status, categories(name)').or('asset_id.ilike.%q%,particulars.ilike.%q%,serial_no.ilike.%q%').limit(6)`
  - Employees: `.from('employees').select('id, name, departments(name), branches(name)').ilike('name', '%q%').limit(4)`
- Results grouped into "Assets" and "Employees" sections; a section is omitted when it has no results. Max 10 results total (6 + 4).
- Loading state shows "Searching..." with a spinner; empty state shows `No results for "query"`.
- Dropdown closes on click-outside (ref + mousedown listener, same pattern as the existing user dropdown) and on Escape.
- Clicking an asset navigates to `/inventory/${asset.id}`; clicking an employee navigates to `/employees/${emp.id}`. Both clear the query and close the dropdown.

## Result row design
- Asset row: blue `Package` icon (size 13), `particulars` (font-medium text-sm, truncated), `asset_id` (font-mono text-xs text-gray-400), `StatusBadge` size "sm" on the right, and category in gray text-xs when available.
- Employee row: `Users` icon (size 13, text-purple-500), `name` (font-medium text-sm), department + branch (text-xs text-gray-400).

## Dropdown styles
- Panel: `absolute top-full mt-2 left-0 w-full min-w-[320px] bg-white border border-gray-200 rounded-2xl shadow-xl z-50 overflow-hidden`
- Section headers: `px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-400 bg-gray-50`
- Result rows: `flex items-center gap-2.5 px-3 py-2.5 hover:bg-blue-50 cursor-pointer transition-colors border-b border-gray-50 last:border-0`
- No results: `px-4 py-6 text-center text-sm text-gray-400`

## Type note
The Supabase client (created without a schema generic) infers the shape of `.select(...)` results and types nested relations such as `categories(name)` and `departments(name)` as arrays rather than single objects. The local `AssetSearchResult` / `EmployeeSearchResult` interfaces therefore declare those joined fields as arrays and access them via `[0]` to keep `tsc --noEmit` passing.

## Verification
- `npx tsc --noEmit` → passes (exit code 0).
- Confirmed by reading the final `Header.tsx`: `GlobalSearch` exists, is mounted in `Header`, uses a 300ms debounce, queries both assets and employees, and navigates on click.
