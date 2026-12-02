# Zurich Finance Corp — IT Inventory System

A web-based IT asset management system built for Zurich Finance Corp. Tracks hardware inventory, employee accountability, maintenance records, and generates printable reports — all backed by a real-time Supabase database.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18 + TypeScript |
| Build tool | Vite |
| Styling | Tailwind CSS |
| Database / Auth | Supabase (PostgreSQL) |
| Charts | Recharts |
| Excel / CSV export | SheetJS (xlsx) |
| Icons | Lucide React |
| Routing | React Router v6 |

---

## Getting Started

### Prerequisites

- Node.js 18+
- A Supabase project (tables described below)

### Installation

```bash
# 1. Clone the repo
git clone <repo-url>
cd it-inventory

# 2. Install dependencies
npm install

# 3. Set up environment variables
cp .env.example .env
# Edit .env and fill in your Supabase credentials (see below)

# 4. Start the dev server
npm run dev
```

The app runs at **http://localhost:5173** by default.

### Build for production

```bash
npm run build       # outputs to /dist
npm run preview     # preview the production build locally
```

---

## Environment Variables

Create a `.env` file in the project root with the following keys:

```env
VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<your-anon-key>
```

> **There is no service-role key variable any more.** Vite inlines every `VITE_*` variable into the public JavaScript bundle, so the old `VITE_SUPABASE_SERVICE_ROLE_KEY` shipped the key to every visitor. Admin password resets now go through the `admin-reset-password` Supabase Edge Function, which reads `SUPABASE_SERVICE_ROLE_KEY` from the server-side environment (deployed Edge Functions get `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` automatically). If needed, set it explicitly with `supabase secrets set SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>`, then `supabase functions deploy admin-reset-password`.

### ⚠️ Required migration — rotate the service-role key

The service-role key was previously exposed in the deployed browser bundle. **You must rotate it now**, even though the client no longer uses it:

1. Supabase Dashboard → Project Settings → API → **rotate the `service_role` key**.
2. Remove `VITE_SUPABASE_SERVICE_ROLE_KEY` from the Vercel project's environment variables (if set) and redeploy.
3. Deploy the Edge Function: `supabase functions deploy admin-reset-password` (the new key is picked up automatically).

---

## Project Structure

```
src/
├── assets/             Static assets (logo, hero image)
├── components/
│   ├── layout/         Sidebar, Header, Layout wrapper
│   ├── ui/             Reusable UI primitives (Modal, Toast, StatusBadge, etc.)
│   ├── AssetFormModal.tsx         Add / Edit asset form
│   ├── EmployeeAccountabilityReport.tsx
│   ├── HardwareRequestForm.tsx
│   └── HardwareIssueForm.tsx
├── contexts/
│   └── AuthContext.tsx            Auth state + user profile
├── lib/
│   └── supabase.ts                Supabase anon client
├── pages/
│   ├── DashboardPage.tsx          Overview stats + charts + alerts
│   ├── InventoryPage.tsx          Asset table with tabs per category
│   ├── AssetDetailPage.tsx        Single asset detail + history
│   ├── EmployeesPage.tsx          Employee list
│   ├── EmployeeProfilePage.tsx    Employee profile + assigned assets
│   ├── MaintenancePage.tsx        Maintenance records
│   ├── ReplacementPage.tsx        Replacement tracking
│   ├── ReportsPage.tsx            Accountability reports + printable forms
│   ├── AuditLogPage.tsx           Admin-only audit trail
│   ├── UsersPage.tsx              Admin-only user management
│   ├── SettingsPage.tsx           Admin-only app settings
│   └── LoginPage.tsx              Login + forgot password
│   └── ResetPasswordPage.tsx      Set new password from recovery link
└── utils/
    ├── constants.ts               Statuses, formatters, chart colors
    ├── export.ts                  Excel / CSV export helpers
    └── auditLogger.ts             Audit log writer
```

---

## Features

### Dashboard
- Live count of total assets, broken down by status (Working, Available, For Repair, etc.)
- Charts: assets by category (bar), assets by status (pie)
- Smart alerts: unassigned assets, items for repair/replacement, missing asset IDs
- Quick-drill alert panels that expand to show the affected assets

### Inventory
Organized into category tabs in the sidebar:

| Tab | Categories covered |
|---|---|
| Laptops | Laptop |
| PC | Desktop PC |
| Printers | Printer, Multifunction Printer |
| Routers | Router, Access Point |
| HUB Switches | Hub Switch, Network Switch |
| Monitors | Monitor |
| Peripherals | Keyboard, Mouse, Headset, Webcam, Docking Station, and more |
| Phones | Company Phone (active) |
| Replaced Phones | Company Phone (status = Replaced) |
| Tablets | Tablet |

Each tab supports:
- Full-text search (Asset ID, serial number, name)
- Filters: status, branch, assignment, date acquired range
- Add / Edit / Delete assets (role-dependent)
- Per-asset IMEI Number field for phones and tablets
- Excel and CSV export
- Bulk import via Excel template
- Pagination (50 per page)

### Asset Detail
- Full asset info: particulars, category, serial number, cost, location, status
- Assignment history timeline
- Edit inline

### Employees
- Two-column list (Name/Department + Branch)
- Add / Edit / Delete employees
- Bulk import via Excel template
- Click through to employee profile

### Employee Profile
- All assets currently assigned to the employee
- Total asset value
- Contact info

### Accountability Report
- Select any employee from the sidebar list
- Preview their full accountability sheet on screen
- Export to Excel or CSV
- **Print / Save as PDF** — generates a properly formatted A4 document with:
  - Company header and logo
  - Employee info block
  - Assets table with headers repeated across pages
  - Signature section (Received by / Issued by)
  - Automatic page breaks that never split a row

### Hardware Request Form
Printable A4 form with:
1. Hardware Type checklist
2. Quantity Needed
3. Reason for Request checklist
4. Specifications / Model
5. Related Assets (searchable link to existing assets)
6. Approval workflow signatures (Requested By, Manager, IT Officer, President)

### Hardware Issue Form
Printable A4 form for reporting hardware issues, linked to a specific asset.

### Maintenance
- Log and track maintenance events per asset

### Replacement
- Track assets flagged for or undergoing replacement

### Audit Log *(admin only)*
- Full history of all create / update / delete actions with timestamps and user info

### User Management *(admin only)*
- View and manage system users
- Roles: `admin`, `staff`, `viewer`

### Settings *(admin only)*
- Manage departments, branches, and categories

---

## Roles & Permissions

| Feature | Viewer | Staff | Admin |
|---|:---:|:---:|:---:|
| View inventory | ✓ | ✓ | ✓ |
| Add / Edit assets | — | ✓ | ✓ |
| Delete assets | — | — | ✓ |
| View employees | ✓ | ✓ | ✓ |
| Add / Edit employees | — | ✓ | ✓ |
| Delete employees | — | — | ✓ |
| View reports | ✓ | ✓ | ✓ |
| Audit log | — | — | ✓ |
| User management | — | — | ✓ |
| Settings | — | — | ✓ |

---

## Database Tables

The app expects the following Supabase tables (see `supabase/migrations/` — run `001_initial_schema.sql`, `002_issued_to_branch.sql`, then `003_schema_reconcile.sql` in the Supabase SQL Editor; all migrations are idempotent). Migration 003 adds `employees.position` and `assets.location`, widens the status CHECK constraints to the full union used by the app (including `Released`, `Disposed`, `Issued`, maintenance results `Broken`/`Retired`, replacement `Cancelled`), and adds a server-side `assets.updated_at` trigger.

| Table | Description |
|---|---|
| `assets` | Core asset records |
| `asset_details` | Extra JSON detail per asset (e.g. IMEI) — `detail_data` jsonb column |
| `asset_history` | Change history per asset |
| `categories` | Asset categories with `name` and `type_group` |
| `branches` | Company branches / offices |
| `departments` | Departments |
| `employees` | Employee records |
| `audit_logs` | System-wide audit trail |
| `profiles` | Supabase auth user profiles with `role` field |

### Key asset columns

| Column | Type | Notes |
|---|---|---|
| `id` | uuid | Primary key |
| `asset_id` | text | Human-readable ID (e.g. `Laptop_Z61`) |
| `particulars` | text | Description / model |
| `category_id` | uuid | FK → categories |
| `serial_no` | text | Serial number |
| `status` | text | Working, Available, For Repair, etc. |
| `issued_to_employee_id` | uuid | FK → employees |
| `issued_to_branch_id` | uuid | FK → branches |
| `branch_id` | uuid | Home branch |
| `cost_per_unit` | numeric | Purchase price |
| `date_acquired` | date | |
| `date_issued` | date | |
| `location` | text | Physical location / room |
| `notes` | text | Free-text remarks |
| `no` | integer | Display order number |

---

## Deployment

The project includes a GitHub Actions workflow at `.github/workflows/deploy.yml` for automated deployment. The build output is the `/dist` folder — serve it from any static host (Vercel, Netlify, GitHub Pages, etc.).

For Vercel, the recommended `vercel.json`:

```json
{
  "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
}
```

This handles client-side routing so direct URL access and page refreshes work correctly.

---

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start development server (http://localhost:5173) |
| `npm run build` | Type-check and build for production |
| `npm run preview` | Preview the production build locally |

---

## License

Internal use — Zurich Finance Corp. Not for public distribution.
