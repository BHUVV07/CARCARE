-- ============================================================================
-- TorqueGrid — Single-Business Automotive Workshop Management System
-- Migration 0001: Normalized Single-Business Relational Schema
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. CENTRAL BUSINESS PROFILE (Singleton Configuration Table)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.business_profile (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  business_name TEXT NOT NULL DEFAULT 'Apex Automotive Workshop',
  tagline TEXT NOT NULL DEFAULT 'Wheel Alignment, Tyres, Car Wash & Multi-Brand Service',
  workshop_type TEXT NOT NULL DEFAULT 'multi_brand_workshop' CHECK (workshop_type IN (
    'wheel_alignment',
    'tyre_dealership',
    'car_wash',
    'detailing_studio',
    'multi_brand_workshop'
  )),
  owner_name TEXT NOT NULL DEFAULT 'Workshop Owner',
  email TEXT NOT NULL DEFAULT 'owner@workshop.in',
  phone TEXT NOT NULL DEFAULT '9822012345',
  gstin TEXT,
  pan TEXT,
  is_gst_registered BOOLEAN NOT NULL DEFAULT false,
  annual_turnover_slab TEXT NOT NULL DEFAULT 'below_20l' CHECK (annual_turnover_slab IN (
    'below_20l',
    '20l_to_40l',
    '40l_to_1_5cr',
    'above_1_5cr'
  )),
  tax_compliance_acknowledged BOOLEAN NOT NULL DEFAULT true,
  state_code TEXT NOT NULL DEFAULT '27',
  address TEXT,
  city TEXT,
  state TEXT DEFAULT 'Maharashtra',
  pincode TEXT,
  logo_url TEXT,
  upi_id TEXT,
  upi_name TEXT,
  accepted_payment_methods JSONB NOT NULL DEFAULT '["cash","upi","card","bank_transfer"]'::jsonb,
  invoice_prefix TEXT NOT NULL DEFAULT 'INV',
  non_gst_prefix TEXT NOT NULL DEFAULT 'RCPT',
  job_card_prefix TEXT NOT NULL DEFAULT 'JC',
  default_alignment_followup_days INTEGER NOT NULL DEFAULT 180,
  default_alignment_followup_km INTEGER NOT NULL DEFAULT 5000,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.business_profile (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. ROLES & PERMISSIONS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (code IN (
    'business_owner',
    'branch_manager',
    'accountant',
    'technician',
    'inventory_manager',
    'receptionist'
  )),
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  default_permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.permissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  module TEXT NOT NULL,
  action TEXT NOT NULL,
  description TEXT NOT NULL
);

INSERT INTO public.roles (code, name, description, default_permissions) VALUES
  ('business_owner', 'Business Owner', 'Central administrator with full access across all branches, settings, billing, and staff', '["*"]'::jsonb),
  ('branch_manager', 'Branch Manager', 'Manages branch operations, job cards, staff, inventory & billing', '["dashboard:read","customers:*","vehicles:*","job_cards:*","services:*","alignment:*","inventory:*","suppliers:read","billing:*","expenses:*","appointments:*","notifications:*","employees:read","employees:attendance","reports:read","reminders:*"]'::jsonb),
  ('accountant', 'Accountant', 'Manages GST/Non-GST invoices, payments, expenses, purchases & financial reports', '["dashboard:read","customers:read","vehicles:read","job_cards:read","billing:*","expenses:*","suppliers:*","inventory:read","employees:salary","reports:*"]'::jsonb),
  ('technician', 'Technician', 'Handles assigned job cards, vehicle inspections, alignment & service checklists', '["dashboard:read","customers:read","vehicles:read","job_cards:read","job_cards:update","alignment:*","services:read","inventory:read","reminders:read"]'::jsonb),
  ('inventory_manager', 'Inventory Manager', 'Manages tyres, parts, stock movements, transfers, suppliers & purchase orders', '["dashboard:read","inventory:*","suppliers:*","job_cards:read","reports:read"]'::jsonb),
  ('receptionist', 'Receptionist', 'Manages customer intake, vehicles, appointments, job cards & receipt payments', '["dashboard:read","customers:*","vehicles:*","job_cards:create","job_cards:read","appointments:*","billing:create","billing:read","notifications:*","reminders:read"]'::jsonb)
ON CONFLICT (code) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 3. BRANCHES & STAFF USERS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  phone TEXT,
  email TEXT,
  address TEXT,
  city TEXT,
  state TEXT,
  state_code TEXT NOT NULL DEFAULT '27',
  pincode TEXT,
  gstin TEXT,
  is_headquarters BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL,
  role_code TEXT NOT NULL REFERENCES public.roles(code),
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  avatar_url TEXT,
  custom_permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 4. EMPLOYEES, ATTENDANCE & SALARIES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.employees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  employee_code TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  role_code TEXT NOT NULL REFERENCES public.roles(code),
  designation TEXT NOT NULL,
  joining_date DATE NOT NULL DEFAULT CURRENT_DATE,
  monthly_salary NUMERIC(12, 2) NOT NULL DEFAULT 0,
  commission_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
  specialization TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'on_leave', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.employee_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('present', 'absent', 'half_day', 'leave')),
  check_in TIME,
  check_out TIME,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (employee_id, attendance_date)
);

CREATE TABLE IF NOT EXISTS public.employee_salary_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  salary_month TEXT NOT NULL,
  base_salary NUMERIC(12, 2) NOT NULL,
  incentives NUMERIC(12, 2) NOT NULL DEFAULT 0,
  deductions NUMERIC(12, 2) NOT NULL DEFAULT 0,
  net_paid NUMERIC(12, 2) NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'bank_transfer',
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'paid' CHECK (status IN ('pending', 'paid')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (employee_id, salary_month)
);

-- ----------------------------------------------------------------------------
-- 5. CENTRALIZED CUSTOMERS & VEHICLES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  home_branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  mobile TEXT NOT NULL UNIQUE,
  email TEXT,
  address TEXT,
  city TEXT,
  gstin TEXT,
  customer_type TEXT NOT NULL DEFAULT 'individual' CHECK (customer_type IN ('individual', 'fleet', 'corporate', 'dealer')),
  loyalty_points INTEGER NOT NULL DEFAULT 0,
  membership_tier TEXT NOT NULL DEFAULT 'standard' CHECK (membership_tier IN ('standard', 'silver', 'gold', 'platinum')),
  membership_expiry DATE,
  outstanding_balance NUMERIC(12, 2) NOT NULL DEFAULT 0,
  advance_balance NUMERIC(12, 2) NOT NULL DEFAULT 0,
  visit_count INTEGER NOT NULL DEFAULT 0,
  last_visit_at TIMESTAMPTZ,
  whatsapp_opt_in BOOLEAN NOT NULL DEFAULT true,
  sms_opt_in BOOLEAN NOT NULL DEFAULT true,
  email_opt_in BOOLEAN NOT NULL DEFAULT true,
  marketing_opt_in BOOLEAN NOT NULL DEFAULT false,
  opted_out_at TIMESTAMPTZ,
  notes TEXT,
  registration_date DATE NOT NULL DEFAULT CURRENT_DATE,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  registration_number TEXT NOT NULL UNIQUE,
  manufacturer TEXT NOT NULL,
  model TEXT NOT NULL,
  variant TEXT,
  fuel_type TEXT NOT NULL DEFAULT 'petrol' CHECK (fuel_type IN ('petrol', 'diesel', 'cng', 'electric', 'hybrid')),
  manufacturing_year INTEGER,
  vehicle_category TEXT NOT NULL DEFAULT 'hatchback' CHECK (vehicle_category IN (
    'hatchback', 'sedan', 'suv', 'muv', 'luxury', 'commercial', 'two_wheeler'
  )),
  current_odometer INTEGER NOT NULL DEFAULT 0,
  tyre_spec_front TEXT,
  tyre_spec_rear TEXT,
  vin TEXT,
  color TEXT,
  last_service_date DATE,
  share_token TEXT NOT NULL DEFAULT encode(gen_random_bytes(16), 'hex'),
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.vehicle_ownership_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id UUID NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  previous_customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  new_customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  odometer_at_transfer INTEGER,
  notes TEXT,
  transferred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.vehicle_odometer_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id UUID NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  job_card_id UUID,
  odometer_reading INTEGER NOT NULL,
  source TEXT NOT NULL DEFAULT 'job_card' CHECK (source IN ('job_card', 'alignment', 'inspection', 'customer_submission', 'manual')),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 6. SERVICES & CATEGORIES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.service_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID REFERENCES public.service_categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  sac_code TEXT NOT NULL DEFAULT '998729',
  description TEXT,
  base_price NUMERIC(10, 2) NOT NULL DEFAULT 0,
  gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 18.00,
  estimated_duration_mins INTEGER NOT NULL DEFAULT 45,
  is_package BOOLEAN NOT NULL DEFAULT false,
  package_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  default_discount_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 7. INVENTORY, TYRES, SUPPLIERS & PURCHASES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  contact_person TEXT,
  phone TEXT NOT NULL,
  email TEXT,
  gstin TEXT,
  address TEXT,
  city TEXT,
  state TEXT,
  payment_terms_days INTEGER NOT NULL DEFAULT 30,
  outstanding_balance NUMERIC(12, 2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id UUID REFERENCES public.suppliers(id) ON DELETE SET NULL,
  category TEXT NOT NULL CHECK (category IN (
    'car_tyres',
    'alloy_wheels',
    'spare_parts',
    'car_accessories',
    'lubricants',
    'cleaning_materials',
    'car_care_products',
    'workshop_consumables'
  )),
  name TEXT NOT NULL,
  sku TEXT NOT NULL UNIQUE,
  barcode TEXT,
  hsn_code TEXT NOT NULL DEFAULT '40111010',
  unit TEXT NOT NULL DEFAULT 'PCS',
  purchase_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  selling_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 28.00,
  reorder_level INTEGER NOT NULL DEFAULT 4,
  warranty_months INTEGER NOT NULL DEFAULT 0,
  warranty_terms TEXT,
  is_tyre BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.tyres (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL UNIQUE REFERENCES public.products(id) ON DELETE CASCADE,
  brand TEXT NOT NULL,
  model TEXT NOT NULL,
  width INTEGER NOT NULL,
  aspect_ratio INTEGER NOT NULL,
  rim_diameter INTEGER NOT NULL,
  tyre_type TEXT NOT NULL DEFAULT 'tubeless' CHECK (tyre_type IN ('tubeless', 'tube_type', 'run_flat', 'all_terrain', 'mud_terrain')),
  load_index TEXT,
  speed_rating TEXT,
  manufacturing_date TEXT,
  batch_number TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.inventory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  quantity_available INTEGER NOT NULL DEFAULT 0 CHECK (quantity_available >= 0),
  quantity_damaged INTEGER NOT NULL DEFAULT 0 CHECK (quantity_damaged >= 0),
  bin_location TEXT,
  last_verified_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (branch_id, product_id)
);

CREATE TABLE IF NOT EXISTS public.stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  movement_type TEXT NOT NULL CHECK (movement_type IN (
    'purchase_in',
    'sale_out',
    'transfer_out',
    'transfer_in',
    'adjustment',
    'purchase_return',
    'sales_return',
    'damage',
    'physical_audit'
  )),
  quantity_change INTEGER NOT NULL,
  quantity_before INTEGER NOT NULL,
  quantity_after INTEGER NOT NULL,
  unit_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
  reference_type TEXT,
  reference_id UUID,
  notes TEXT,
  performed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.stock_transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  from_branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  to_branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  transfer_number TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_transit', 'received', 'cancelled')),
  notes TEXT,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  received_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  received_at TIMESTAMPTZ,
  CHECK (from_branch_id <> to_branch_id)
);

CREATE TABLE IF NOT EXISTS public.stock_transfer_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_id UUID NOT NULL REFERENCES public.stock_transfers(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL CHECK (quantity > 0)
);

CREATE TABLE IF NOT EXISTS public.purchase_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  supplier_id UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE RESTRICT,
  po_number TEXT NOT NULL UNIQUE,
  order_date DATE NOT NULL DEFAULT CURRENT_DATE,
  expected_date DATE,
  status TEXT NOT NULL DEFAULT 'ordered' CHECK (status IN ('draft', 'ordered', 'partially_received', 'received', 'cancelled', 'returned')),
  supplier_invoice_no TEXT,
  subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
  gst_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  amount_paid NUMERIC(12, 2) NOT NULL DEFAULT 0,
  notes TEXT,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.purchase_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_order_id UUID NOT NULL REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  ordered_qty INTEGER NOT NULL CHECK (ordered_qty > 0),
  received_qty INTEGER NOT NULL DEFAULT 0 CHECK (received_qty >= 0),
  unit_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
  gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 18.00,
  total_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
  batch_number TEXT,
  manufacturing_date TEXT
);

CREATE TABLE IF NOT EXISTS public.supplier_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  supplier_id UUID NOT NULL REFERENCES public.suppliers(id) ON DELETE CASCADE,
  purchase_order_id UUID REFERENCES public.purchase_orders(id) ON DELETE SET NULL,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  payment_method TEXT NOT NULL DEFAULT 'bank_transfer',
  reference_no TEXT,
  payment_date DATE NOT NULL DEFAULT CURRENT_DATE,
  notes TEXT,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 8. JOB CARDS, ALIGNMENT RECORDS & VEHICLE INSPECTIONS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.job_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  job_number TEXT NOT NULL UNIQUE,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  vehicle_id UUID NOT NULL REFERENCES public.vehicles(id) ON DELETE RESTRICT,
  odometer_reading INTEGER NOT NULL DEFAULT 0,
  fuel_level TEXT NOT NULL DEFAULT 'half',
  vehicle_condition TEXT,
  existing_damage_notes TEXT,
  damage_markers JSONB NOT NULL DEFAULT '[]'::jsonb,
  inspection_photos JSONB NOT NULL DEFAULT '[]'::jsonb,
  customer_complaints TEXT,
  technician_observations TEXT,
  status TEXT NOT NULL DEFAULT 'vehicle_received' CHECK (status IN (
    'vehicle_received',
    'inspection_pending',
    'work_in_progress',
    'waiting_for_parts',
    'quality_check',
    'completed',
    'delivered',
    'cancelled'
  )),
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('normal', 'urgent', 'vip')),
  assigned_technician_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  estimated_delivery_at TIMESTAMPTZ,
  actual_delivery_at TIMESTAMPTZ,
  customer_approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (customer_approval_status IN ('pending', 'approved', 'rejected')),
  customer_approved_at TIMESTAMPTZ,
  approval_token TEXT NOT NULL DEFAULT encode(gen_random_bytes(16), 'hex'),
  estimated_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.job_card_services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_card_id UUID NOT NULL REFERENCES public.job_cards(id) ON DELETE CASCADE,
  service_id UUID REFERENCES public.services(id) ON DELETE SET NULL,
  service_name TEXT NOT NULL,
  sac_code TEXT NOT NULL DEFAULT '998729',
  technician_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price NUMERIC(10, 2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 18.00,
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed')),
  notes TEXT
);

CREATE TABLE IF NOT EXISTS public.job_card_parts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_card_id UUID NOT NULL REFERENCES public.job_cards(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  product_name TEXT NOT NULL,
  hsn_code TEXT NOT NULL DEFAULT '40111010',
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  unit_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 28.00,
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  deducted_from_stock BOOLEAN NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS public.alignment_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  vehicle_id UUID NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  job_card_id UUID REFERENCES public.job_cards(id) ON DELETE SET NULL,
  technician_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  odometer_reading INTEGER NOT NULL DEFAULT 0,
  machine_source TEXT NOT NULL DEFAULT 'manual' CHECK (machine_source IN ('manual', 'hunter', 'john_bean', 'bosch', 'generic_api')),
  machine_raw_payload JSONB,
  before_readings JSONB NOT NULL DEFAULT '{}'::jsonb,
  after_readings JSONB NOT NULL DEFAULT '{}'::jsonb,
  manufacturer_specs JSONB NOT NULL DEFAULT '{}'::jsonb,
  alignment_status TEXT NOT NULL DEFAULT 'adjusted_to_spec' CHECK (alignment_status IN (
    'within_spec', 'adjusted_to_spec', 'attention_required', 'out_of_spec'
  )),
  technician_observations TEXT,
  recommended_followup_date DATE,
  recommended_followup_km INTEGER,
  share_token TEXT NOT NULL DEFAULT encode(gen_random_bytes(16), 'hex'),
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.vehicle_inspections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  vehicle_id UUID NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  job_card_id UUID REFERENCES public.job_cards(id) ON DELETE SET NULL,
  inspector_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  odometer_reading INTEGER NOT NULL DEFAULT 0,
  tyre_tread_fl_mm NUMERIC(4, 1),
  tyre_tread_fr_mm NUMERIC(4, 1),
  tyre_tread_rl_mm NUMERIC(4, 1),
  tyre_tread_rr_mm NUMERIC(4, 1),
  tyre_condition_notes TEXT,
  battery_health TEXT,
  brake_pad_status TEXT,
  fluid_levels TEXT,
  suspension_notes TEXT,
  checklist JSONB NOT NULL DEFAULT '{}'::jsonb,
  recommendations TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 9. GST & NON-GST BILLING, PAYMENTS, CASH CLOSING & EXPENSES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.invoice_sequences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  doc_type TEXT NOT NULL,
  fiscal_year TEXT NOT NULL,
  last_seq INTEGER NOT NULL DEFAULT 0,
  UNIQUE (branch_id, doc_type, fiscal_year)
);

CREATE TABLE IF NOT EXISTS public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  invoice_number TEXT NOT NULL UNIQUE,
  invoice_type TEXT NOT NULL CHECK (invoice_type IN ('gst_tax_invoice', 'non_gst_receipt', 'credit_note', 'debit_note')),
  parent_invoice_id UUID REFERENCES public.invoices(id) ON DELETE SET NULL,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  vehicle_id UUID REFERENCES public.vehicles(id) ON DELETE SET NULL,
  job_card_id UUID REFERENCES public.job_cards(id) ON DELETE SET NULL,
  invoice_date DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date DATE,
  place_of_supply_state TEXT NOT NULL DEFAULT '27',
  is_interstate BOOLEAN NOT NULL DEFAULT false,
  business_gstin TEXT,
  customer_gstin TEXT,
  subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0,
  discount_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  taxable_value NUMERIC(12, 2) NOT NULL DEFAULT 0,
  cgst_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  sgst_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  igst_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  round_off NUMERIC(6, 2) NOT NULL DEFAULT 0,
  grand_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
  amount_paid NUMERIC(12, 2) NOT NULL DEFAULT 0,
  balance_due NUMERIC(12, 2) NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'partial', 'paid', 'cancelled', 'refunded')),
  status TEXT NOT NULL DEFAULT 'finalized' CHECK (status IN ('finalized', 'cancelled')),
  cancellation_reason TEXT,
  cancelled_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  cancelled_at TIMESTAMPTZ,
  non_gst_compliance_reason TEXT,
  idempotency_key TEXT UNIQUE,
  notes TEXT,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.invoice_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES public.invoices(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL CHECK (item_type IN ('service', 'product')),
  service_id UUID REFERENCES public.services(id) ON DELETE SET NULL,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  description TEXT NOT NULL,
  hsn_sac_code TEXT NOT NULL,
  quantity NUMERIC(10, 2) NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  taxable_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
  cgst_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  sgst_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  igst_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  line_total NUMERIC(12, 2) NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  invoice_id UUID REFERENCES public.invoices(id) ON DELETE SET NULL,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  payment_number TEXT NOT NULL UNIQUE,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('cash', 'upi', 'card', 'bank_transfer', 'advance_adjustment')),
  is_advance BOOLEAN NOT NULL DEFAULT false,
  upi_reference TEXT,
  gateway_payment_id TEXT,
  payment_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  idempotency_key TEXT UNIQUE,
  notes TEXT,
  received_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.daily_cash_closings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  closing_date DATE NOT NULL,
  opening_cash NUMERIC(12, 2) NOT NULL DEFAULT 0,
  cash_sales NUMERIC(12, 2) NOT NULL DEFAULT 0,
  upi_sales NUMERIC(12, 2) NOT NULL DEFAULT 0,
  card_sales NUMERIC(12, 2) NOT NULL DEFAULT 0,
  cash_expenses NUMERIC(12, 2) NOT NULL DEFAULT 0,
  expected_closing_cash NUMERIC(12, 2) NOT NULL DEFAULT 0,
  actual_closing_cash NUMERIC(12, 2) NOT NULL DEFAULT 0,
  variance NUMERIC(12, 2) NOT NULL DEFAULT 0,
  notes TEXT,
  closed_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  closed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (branch_id, closing_date)
);

CREATE TABLE IF NOT EXISTS public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN (
    'shop_rent',
    'electricity',
    'employee_salaries',
    'equipment_maintenance',
    'cleaning_expenses',
    'transportation',
    'marketing_expenses',
    'miscellaneous'
  )),
  title TEXT NOT NULL,
  vendor_name TEXT,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  gst_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  payment_method TEXT NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash', 'upi', 'card', 'bank_transfer')),
  expense_date DATE NOT NULL DEFAULT CURRENT_DATE,
  receipt_url TEXT,
  reference_no TEXT,
  notes TEXT,
  recorded_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 10. PERMANENT VEHICLE SERVICE HISTORY & TYRE REPLACEMENTS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.vehicle_service_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  vehicle_id UUID NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  job_card_id UUID REFERENCES public.job_cards(id) ON DELETE SET NULL,
  invoice_id UUID REFERENCES public.invoices(id) ON DELETE SET NULL,
  service_date DATE NOT NULL DEFAULT CURRENT_DATE,
  odometer_reading INTEGER NOT NULL DEFAULT 0,
  services_summary JSONB NOT NULL DEFAULT '[]'::jsonb,
  parts_summary JSONB NOT NULL DEFAULT '[]'::jsonb,
  inspection_summary TEXT,
  recommendations TEXT,
  total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.tyre_replacement_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  vehicle_id UUID NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  invoice_id UUID REFERENCES public.invoices(id) ON DELETE SET NULL,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  position TEXT NOT NULL CHECK (position IN ('front_left', 'front_right', 'rear_left', 'rear_right', 'spare', 'all_four')),
  new_tyre_brand TEXT NOT NULL,
  new_tyre_size TEXT NOT NULL,
  dot_batch TEXT,
  odometer_at_fitment INTEGER NOT NULL DEFAULT 0,
  warranty_months INTEGER NOT NULL DEFAULT 0,
  warranty_expiry DATE,
  old_tyre_notes TEXT,
  fitted_at DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 11. APPOINTMENTS, NOTIFICATIONS & MAINTENANCE REMINDERS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  booking_code TEXT NOT NULL UNIQUE,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  vehicle_id UUID REFERENCES public.vehicles(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  vehicle_reg_no TEXT NOT NULL,
  vehicle_model TEXT,
  requested_services JSONB NOT NULL DEFAULT '[]'::jsonb,
  appointment_date DATE NOT NULL,
  time_slot TEXT NOT NULL,
  assigned_technician_id UUID REFERENCES public.employees(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN (
    'pending', 'confirmed', 'rescheduled', 'checked_in', 'completed', 'cancelled', 'no_show'
  )),
  source TEXT NOT NULL DEFAULT 'dashboard' CHECK (source IN ('dashboard', 'public_booking')),
  notes TEXT,
  is_demo BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.notification_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL CHECK (event_type IN (
    'appointment_confirmation',
    'appointment_reminder',
    'job_card_created',
    'service_completed',
    'invoice_shared',
    'payment_reminder',
    'tyre_inspection_reminder',
    'alignment_reminder',
    'customer_followup',
    'promotional_offer'
  )),
  channel TEXT NOT NULL DEFAULT 'whatsapp' CHECK (channel IN ('whatsapp', 'sms', 'email')),
  name TEXT NOT NULL,
  subject TEXT,
  body_template TEXT NOT NULL,
  schedule_offset_hours INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (event_type, channel)
);

CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  vehicle_id UUID REFERENCES public.vehicles(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('whatsapp', 'sms', 'email')),
  recipient TEXT NOT NULL,
  subject TEXT,
  message_body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sent', 'delivered', 'failed', 'opted_out_skipped')),
  provider_message_id TEXT,
  error_message TEXT,
  scheduled_for TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.maintenance_reminder_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  service_type TEXT NOT NULL CHECK (service_type IN (
    'wheel_alignment',
    'tyre_inspection',
    'tyre_rotation',
    'wheel_balancing',
    'oil_change',
    'general_service',
    'car_detailing'
  )),
  interval_km INTEGER,
  interval_days INTEGER,
  vehicle_category TEXT DEFAULT 'all',
  message_template TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.maintenance_reminders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL,
  rule_id UUID REFERENCES public.maintenance_reminder_rules(id) ON DELETE SET NULL,
  vehicle_id UUID NOT NULL REFERENCES public.vehicles(id) ON DELETE CASCADE,
  customer_id UUID NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  service_type TEXT NOT NULL,
  trigger_reason TEXT NOT NULL CHECK (trigger_reason IN ('km_interval', 'days_interval', 'combined')),
  last_service_date DATE,
  last_service_odometer INTEGER,
  due_date DATE,
  due_odometer INTEGER,
  current_odometer INTEGER,
  status TEXT NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming', 'due', 'notified', 'completed', 'dismissed')),
  notified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 12. AUDIT LOGS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id UUID REFERENCES public.branches(id) ON DELETE SET NULL,
  actor_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  actor_email TEXT,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  old_data JSONB,
  new_data JSONB,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 13. PERFORMANCE INDEXES
-- ----------------------------------------------------------------------------
CREATE INDEX IF NOT EXISTS idx_employees_branch ON public.employees(branch_id);
CREATE INDEX IF NOT EXISTS idx_customers_mobile ON public.customers(mobile);
CREATE INDEX IF NOT EXISTS idx_vehicles_reg ON public.vehicles(registration_number);
CREATE INDEX IF NOT EXISTS idx_vehicles_customer ON public.vehicles(customer_id);
CREATE INDEX IF NOT EXISTS idx_vehicles_share_token ON public.vehicles(share_token);
CREATE INDEX IF NOT EXISTS idx_job_cards_branch_status ON public.job_cards(branch_id, status);
CREATE INDEX IF NOT EXISTS idx_job_cards_vehicle ON public.job_cards(vehicle_id);
CREATE INDEX IF NOT EXISTS idx_alignment_vehicle ON public.alignment_records(vehicle_id);
CREATE INDEX IF NOT EXISTS idx_alignment_share_token ON public.alignment_records(share_token);
CREATE INDEX IF NOT EXISTS idx_inventory_branch ON public.inventory(branch_id);
CREATE INDEX IF NOT EXISTS idx_products_barcode ON public.products(barcode);
CREATE INDEX IF NOT EXISTS idx_invoices_branch_date ON public.invoices(branch_id, invoice_date);
CREATE INDEX IF NOT EXISTS idx_invoices_customer ON public.invoices(customer_id);
CREATE INDEX IF NOT EXISTS idx_payments_date ON public.payments(payment_date);
CREATE INDEX IF NOT EXISTS idx_expenses_branch_date ON public.expenses(branch_id, expense_date);
CREATE INDEX IF NOT EXISTS idx_appointments_branch_date ON public.appointments(branch_id, appointment_date);
CREATE INDEX IF NOT EXISTS idx_reminders_status ON public.maintenance_reminders(status);
CREATE INDEX IF NOT EXISTS idx_audit_logs_time ON public.audit_logs(created_at DESC);
