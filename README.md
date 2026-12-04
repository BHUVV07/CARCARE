# TorqueGrid — Dedicated Single-Business Automotive Workshop Management System

TorqueGrid is a complete, production-ready automotive workshop management platform built for a single Indian automotive service business operating one or more branches (wheel alignment centres, tyre dealerships, car wash centres, detailing studios, and multi-brand workshops).

## Core Architecture

- **Frontend**: Next.js (App Router), React, TypeScript, Tailwind CSS, Shadcn UI, Recharts, jsPDF, SheetJS (`xlsx`).
- **Backend**: Next.js Route Handlers with Zod validation, input sanitization, rate limiting, role-based access control (RBAC), and idempotency keys.
- **Database & Auth**: Supabase PostgreSQL with role-based Row Level Security (RLS), atomic PL/pgSQL RPCs (`next_document_number`, `adjust_stock_atomic`, `complete_stock_transfer_atomic`, `create_invoice_atomic`, `record_payment_atomic`, `receive_purchase_order_atomic`, `evaluate_vehicle_reminders`), Supabase Auth, and Supabase Storage.

## Single-Business Modules

1. **Central Business Profile & Customisation** (`/settings`): Configure business name, logo upload, address, GSTIN, PAN, invoice/receipt/job-card prefixes, UPI & payment methods, and alignment follow-up defaults.
2. **Real-Time Business Dashboard** (`/dashboard`): Total vehicles serviced, today's customers, wheel alignments, balancing, car washes, tyres sold, daily & monthly revenue, expenses, profit summary, pending payments, low-stock alerts, upcoming appointments, and branch-wise performance.
3. **Role-Based Staff & Access Control** (`/employees`): Business Owner, Branch Manager, Accountant, Technician, Inventory Manager, and Receptionist roles with granular custom permissions, account enable/disable, password resets, attendance, and payroll.
4. **Multi-Branch Operations** (`/branches`): Add and manage multiple branches with branch-specific inventory & employees, inter-branch stock transfers, centralized customer & vehicle records, and consolidated reports.
5. **Customers, Vehicles & Job Cards** (`/customers`, `/vehicles`, `/job-cards`, `/services`): 360° CRM, ownership transfers, 8-stage job cards, scratch/damage markers, 14 default services, printable job cards, digital approval links (`/approve/[token]`), and shareable vehicle history (`/history/[token]`).
6. **Wheel Alignment, Balancing & Inspections** (`/alignment`): Before-and-after Camber, Toe, Caster, Thrust Angle vs OEM tolerances, tyre tread measurements, printable/shareable reports (`/alignment-report/[token]`).
7. **Inventory, Tyres & Suppliers** (`/inventory`, `/suppliers`): All 8 categories, tyre DOT/batch metadata, barcode lookup, stock movements, purchase orders, GRN receipt, and supplier payables.
8. **Indian GST & Non-GST Billing, Expenses & Reports** (`/billing`, `/expenses`, `/reports`): CGST/SGST/IGST calculations, Non-GST compliance guard, Credit/Debit notes, A4/80mm thermal prints, PDF, Daily Cash Closing, P&L, and 14 analytical reports exportable to CSV, Excel, and PDF.
9. **Online Appointments, WhatsApp/SMS & Mileage Reminders** (`/appointments`, `/book`, `/notifications`, `/reminders`): Public booking portal (`/book`), opt-in/opt-out notification templates, and deterministic km/day maintenance reminders.

## Setup & Deployment

1. Copy `.env.example` to `.env.local` and configure your Supabase URL, Anon Key, and Service Role Key.
2. Apply the SQL migrations in Supabase SQL Editor:
   - `supabase/migrations/0001_initial_schema.sql`
   - `supabase/migrations/0002_rls_and_rpcs.sql`
   - `supabase/migrations/0003_billing_and_purchase_rpcs.sql`
   - Optional isolated demo helper: `supabase/seed_demo.sql`
3. Start the app (`npm run dev`) and visit `/setup` once to initialize the central Business Owner account and Headquarters branch.
4. Verify anytime with:
   ```bash
   npm run typecheck
   npm run lint
   npm test
   npm run build
   ```
