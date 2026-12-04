-- ============================================================================
-- TorqueGrid — Single-Business Migration 0002: Role-Based RLS & Atomic RPCs
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. AUTHENTICATION & ROLE HELPERS
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.is_active_staff()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users WHERE id = auth.uid() AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.get_auth_role_code()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role_code FROM public.users WHERE id = auth.uid() AND is_active = true LIMIT 1;
$$;

-- ----------------------------------------------------------------------------
-- 2. ENABLE ROW LEVEL SECURITY ON ALL TABLES
-- ----------------------------------------------------------------------------
ALTER TABLE public.business_profile ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.employee_salary_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicle_ownership_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicle_odometer_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tyres ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_transfer_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_card_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_card_parts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alignment_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicle_inspections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_sequences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_cash_closings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vehicle_service_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tyre_replacement_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.maintenance_reminder_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.maintenance_reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 3. SINGLE-BUSINESS RLS POLICIES
-- ----------------------------------------------------------------------------
CREATE POLICY "roles_select_staff" ON public.roles FOR SELECT USING (public.is_active_staff());
CREATE POLICY "permissions_select_staff" ON public.permissions FOR SELECT USING (public.is_active_staff());

CREATE POLICY "business_profile_select_staff" ON public.business_profile
  FOR SELECT USING (public.is_active_staff());
CREATE POLICY "business_profile_owner_update" ON public.business_profile
  FOR UPDATE USING (public.get_auth_role_code() = 'business_owner');

CREATE POLICY "users_select_staff" ON public.users
  FOR SELECT USING (id = auth.uid() OR public.is_active_staff());
CREATE POLICY "users_owner_manage" ON public.users
  FOR ALL USING (public.get_auth_role_code() = 'business_owner' OR id = auth.uid());

DO $$
DECLARE
  tbl TEXT;
  staff_tables TEXT[] := ARRAY[
    'branches',
    'employees',
    'employee_attendance',
    'employee_salary_records',
    'customers',
    'vehicles',
    'vehicle_ownership_history',
    'vehicle_odometer_logs',
    'service_categories',
    'services',
    'suppliers',
    'products',
    'tyres',
    'inventory',
    'stock_movements',
    'stock_transfers',
    'stock_transfer_items',
    'purchase_orders',
    'purchase_items',
    'supplier_payments',
    'job_cards',
    'job_card_services',
    'job_card_parts',
    'alignment_records',
    'vehicle_inspections',
    'invoice_sequences',
    'invoices',
    'invoice_items',
    'payments',
    'daily_cash_closings',
    'expenses',
    'vehicle_service_history',
    'tyre_replacement_records',
    'appointments',
    'notification_templates',
    'notifications',
    'maintenance_reminder_rules',
    'maintenance_reminders',
    'audit_logs'
  ];
BEGIN
  FOREACH tbl IN ARRAY staff_tables LOOP
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT USING (public.is_active_staff())',
      tbl || '_staff_select', tbl
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT WITH CHECK (public.is_active_staff())',
      tbl || '_staff_insert', tbl
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE USING (public.is_active_staff()) WITH CHECK (public.is_active_staff())',
      tbl || '_staff_update', tbl
    );
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR DELETE USING (public.is_active_staff())',
      tbl || '_staff_delete', tbl
    );
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 4. INDIAN FISCAL YEAR & TRANSACTION-SAFE DOCUMENT NUMBERING
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_indian_fiscal_year(d DATE DEFAULT CURRENT_DATE)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  yr INTEGER := EXTRACT(YEAR FROM d);
  mo INTEGER := EXTRACT(MONTH FROM d);
BEGIN
  IF mo >= 4 THEN
    RETURN yr::TEXT || '-' || RIGHT((yr + 1)::TEXT, 2);
  ELSE
    RETURN (yr - 1)::TEXT || '-' || RIGHT(yr::TEXT, 2);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.next_document_number(
  p_branch_id UUID,
  p_doc_type TEXT,
  p_prefix TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_fy TEXT := public.get_indian_fiscal_year(CURRENT_DATE);
  v_seq INTEGER;
  v_branch_code TEXT;
BEGIN
  SELECT code INTO v_branch_code FROM public.branches WHERE id = p_branch_id;
  v_branch_code := COALESCE(v_branch_code, 'HQ');

  INSERT INTO public.invoice_sequences (branch_id, doc_type, fiscal_year, last_seq)
  VALUES (p_branch_id, p_doc_type, v_fy, 1)
  ON CONFLICT (branch_id, doc_type, fiscal_year)
  DO UPDATE SET last_seq = public.invoice_sequences.last_seq + 1
  RETURNING last_seq INTO v_seq;

  RETURN p_prefix || '/' || v_branch_code || '/' || v_fy || '/' || LPAD(v_seq::TEXT, 4, '0');
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. DEFAULT WORKSHOP SERVICES, TEMPLATES & REMINDER RULES SEEDER
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.seed_default_workshop_services()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  cat_alignment UUID;
  cat_tyre UUID;
  cat_wash UUID;
  cat_detailing UUID;
  cat_mech UUID;
BEGIN
  INSERT INTO public.service_categories (name, slug, sort_order)
  VALUES
    ('Alignment & Balancing', 'alignment-balancing', 1),
    ('Tyre Care', 'tyre-care', 2),
    ('Car Wash & Cleaning', 'car-wash', 3),
    ('Detailing Studio', 'detailing', 4),
    ('Periodic & General Service', 'general-service', 5)
  ON CONFLICT (slug) DO NOTHING;

  SELECT id INTO cat_alignment FROM public.service_categories WHERE slug = 'alignment-balancing';
  SELECT id INTO cat_tyre FROM public.service_categories WHERE slug = 'tyre-care';
  SELECT id INTO cat_wash FROM public.service_categories WHERE slug = 'car-wash';
  SELECT id INTO cat_detailing FROM public.service_categories WHERE slug = 'detailing';
  SELECT id INTO cat_mech FROM public.service_categories WHERE slug = 'general-service';

  INSERT INTO public.services (category_id, name, code, sac_code, base_price, gst_rate, estimated_duration_mins)
  VALUES
    (cat_alignment, 'Wheel Alignment (3D Computerised)', 'SRV-WA', '998729', 700, 18, 40),
    (cat_alignment, 'Wheel Balancing (4 Wheels + Weights)', 'SRV-WB', '998729', 600, 18, 30),
    (cat_tyre, 'Tyre Replacement & Fitment', 'SRV-TR', '998729', 350, 18, 30),
    (cat_tyre, 'Tyre Rotation (4/5 Wheels)', 'SRV-ROT', '998729', 400, 18, 25),
    (cat_tyre, 'Tyre Puncture Repair (Mushroom/Tubeless)', 'SRV-PUN', '998729', 250, 18, 20),
    (cat_tyre, 'Nitrogen Tyre Filling (4 Tyres)', 'SRV-NIT', '998729', 200, 18, 15),
    (cat_wash, 'Foam Car Wash (Exterior + Vacuum)', 'SRV-WASH', '998729', 500, 18, 45),
    (cat_wash, 'Interior Deep Cleaning', 'SRV-INT', '998729', 1500, 18, 120),
    (cat_detailing, 'Exterior Detailing & Paint Correction', 'SRV-EXT', '998729', 3500, 18, 240),
    (cat_detailing, 'Full Car Detailing Package', 'SRV-DET', '998729', 5500, 18, 360),
    (cat_mech, 'Battery Replacement & Charging Check', 'SRV-BAT', '998729', 300, 18, 30),
    (cat_mech, 'Engine Oil & Filter Change', 'SRV-OIL', '998729', 850, 18, 45),
    (cat_mech, 'General Periodic Servicing', 'SRV-GEN', '998729', 2200, 18, 150),
    (cat_mech, 'Accessories Installation', 'SRV-ACC', '998729', 600, 18, 60)
  ON CONFLICT (code) DO NOTHING;

  INSERT INTO public.notification_templates (event_type, channel, name, body_template)
  VALUES
    ('appointment_confirmation', 'whatsapp', 'Appointment Confirmed', 'Namaste {{customer_name}}, your booking ({{booking_code}}) for {{vehicle_reg}} on {{date}} at {{time_slot}} is confirmed at {{workshop_name}}.'),
    ('job_card_created', 'whatsapp', 'Job Card Opened', 'Hello {{customer_name}}, job card {{job_number}} has been created for {{vehicle_reg}} (Odo: {{odometer}} km) at {{workshop_name}}.'),
    ('service_completed', 'whatsapp', 'Vehicle Ready for Delivery', 'Good news {{customer_name}}! Your {{vehicle_reg}} is ready for pickup at {{workshop_name}}. Job Card: {{job_number}}.'),
    ('invoice_shared', 'whatsapp', 'Invoice Generated', 'Thank you for visiting {{workshop_name}}! Invoice {{invoice_number}} for Rs. {{amount}} is ready. View: {{invoice_link}}'),
    ('payment_reminder', 'whatsapp', 'Payment Due Reminder', 'Dear {{customer_name}}, a balance of Rs. {{balance_due}} is pending against invoice {{invoice_number}} at {{workshop_name}}.'),
    ('alignment_reminder', 'whatsapp', 'Wheel Alignment Due', 'Hello {{customer_name}}, your {{vehicle_reg}} has reached {{due_odometer}} km / 6 months since last alignment. Book an inspection at {{workshop_name}}.'),
    ('tyre_inspection_reminder', 'whatsapp', 'Tyre Inspection Due', 'Hello {{customer_name}}, it is time for a scheduled tyre tread & pressure inspection for {{vehicle_reg}} at {{workshop_name}}.')
  ON CONFLICT (event_type, channel) DO NOTHING;

  IF NOT EXISTS (SELECT 1 FROM public.maintenance_reminder_rules LIMIT 1) THEN
    INSERT INTO public.maintenance_reminder_rules (name, service_type, interval_km, interval_days, message_template)
    VALUES
      ('Wheel Alignment Check (5,000 km / 180 days)', 'wheel_alignment', 5000, 180, 'Your vehicle {{vehicle_reg}} is due for a routine wheel alignment inspection after 5,000 km or 6 months.'),
      ('Tyre Inspection & Tread Check (5,000 km / 180 days)', 'tyre_inspection', 5000, 180, 'Routine tyre safety and tread inspection recommended for {{vehicle_reg}}.'),
      ('Tyre Rotation (10,000 km / 270 days)', 'tyre_rotation', 10000, 270, 'Scheduled tyre rotation recommended for {{vehicle_reg}} to promote even tread wear.'),
      ('Periodic General Service (10,000 km / 365 days)', 'general_service', 10000, 365, 'Annual / 10,000 km periodic service is due for {{vehicle_reg}}.');
  END IF;
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. TRANSACTION-SAFE STOCK ADJUSTMENT & TRANSFER RPCS
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.adjust_stock_atomic(
  p_branch_id UUID,
  p_product_id UUID,
  p_quantity_delta INTEGER,
  p_movement_type TEXT,
  p_unit_cost NUMERIC DEFAULT 0,
  p_reference_type TEXT DEFAULT NULL,
  p_reference_id UUID DEFAULT NULL,
  p_notes TEXT DEFAULT NULL,
  p_performed_by UUID DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_before INTEGER;
  v_after INTEGER;
BEGIN
  INSERT INTO public.inventory (branch_id, product_id, quantity_available)
  VALUES (p_branch_id, p_product_id, 0)
  ON CONFLICT (branch_id, product_id) DO NOTHING;

  SELECT quantity_available INTO v_before
  FROM public.inventory
  WHERE branch_id = p_branch_id AND product_id = p_product_id
  FOR UPDATE;

  v_after := v_before + p_quantity_delta;
  IF v_after < 0 THEN
    RAISE EXCEPTION 'Insufficient stock for product % (available: %, requested change: %)', p_product_id, v_before, p_quantity_delta;
  END IF;

  UPDATE public.inventory
  SET
    quantity_available = v_after,
    quantity_damaged = CASE
      WHEN p_movement_type = 'damage' AND p_quantity_delta < 0 THEN quantity_damaged + ABS(p_quantity_delta)
      ELSE quantity_damaged
    END,
    last_verified_at = CASE WHEN p_movement_type = 'physical_audit' THEN now() ELSE last_verified_at END,
    updated_at = now()
  WHERE branch_id = p_branch_id AND product_id = p_product_id;

  INSERT INTO public.stock_movements (
    branch_id, product_id, movement_type,
    quantity_change, quantity_before, quantity_after,
    unit_cost, reference_type, reference_id, notes, performed_by
  ) VALUES (
    p_branch_id, p_product_id, p_movement_type,
    p_quantity_delta, v_before, v_after,
    p_unit_cost, p_reference_type, p_reference_id, p_notes, p_performed_by
  );

  RETURN v_after;
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_stock_transfer_atomic(
  p_transfer_id UUID,
  p_received_by UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_transfer RECORD;
  v_item RECORD;
BEGIN
  SELECT * INTO v_transfer
  FROM public.stock_transfers
  WHERE id = p_transfer_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Stock transfer not found';
  END IF;

  IF v_transfer.status = 'received' THEN
    RAISE EXCEPTION 'Stock transfer already received';
  END IF;

  FOR v_item IN
    SELECT * FROM public.stock_transfer_items WHERE transfer_id = p_transfer_id
  LOOP
    PERFORM public.adjust_stock_atomic(
      v_transfer.from_branch_id,
      v_item.product_id,
      -v_item.quantity,
      'transfer_out',
      0,
      'stock_transfer',
      p_transfer_id,
      'Transfer out ' || v_transfer.transfer_number,
      p_received_by
    );

    PERFORM public.adjust_stock_atomic(
      v_transfer.to_branch_id,
      v_item.product_id,
      v_item.quantity,
      'transfer_in',
      0,
      'stock_transfer',
      p_transfer_id,
      'Transfer in ' || v_transfer.transfer_number,
      p_received_by
    );
  END LOOP;

  UPDATE public.stock_transfers
  SET status = 'received', received_by = p_received_by, received_at = now()
  WHERE id = p_transfer_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. RULE-BASED MAINTENANCE REMINDER EVALUATOR
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.evaluate_vehicle_reminders(
  p_branch_id UUID,
  p_vehicle_id UUID,
  p_current_odometer INTEGER
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_vehicle RECORD;
  v_rule RECORD;
  v_last_date DATE;
  v_last_odo INTEGER;
  v_due_odo INTEGER;
  v_due_date DATE;
  v_is_due BOOLEAN;
  v_reason TEXT;
  v_count INTEGER := 0;
BEGIN
  SELECT * INTO v_vehicle FROM public.vehicles WHERE id = p_vehicle_id;
  IF NOT FOUND THEN
    RETURN 0;
  END IF;

  FOR v_rule IN
    SELECT * FROM public.maintenance_reminder_rules
    WHERE is_active = true
      AND (vehicle_category = 'all' OR vehicle_category = v_vehicle.vehicle_category)
  LOOP
    SELECT service_date, odometer_reading
    INTO v_last_date, v_last_odo
    FROM public.vehicle_service_history
    WHERE vehicle_id = p_vehicle_id
    ORDER BY service_date DESC, created_at DESC
    LIMIT 1;

    v_last_date := COALESCE(v_last_date, v_vehicle.last_service_date, v_vehicle.created_at::DATE);
    v_last_odo := COALESCE(v_last_odo, v_vehicle.current_odometer, 0);
    v_due_odo := CASE WHEN v_rule.interval_km IS NOT NULL THEN v_last_odo + v_rule.interval_km ELSE NULL END;
    v_due_date := CASE WHEN v_rule.interval_days IS NOT NULL THEN v_last_date + v_rule.interval_days ELSE NULL END;

    v_is_due := false;
    v_reason := 'combined';

    IF v_due_odo IS NOT NULL AND p_current_odometer >= v_due_odo THEN
      v_is_due := true;
      v_reason := 'km_interval';
    END IF;

    IF v_due_date IS NOT NULL AND CURRENT_DATE >= v_due_date THEN
      IF v_is_due THEN
        v_reason := 'combined';
      ELSE
        v_is_due := true;
        v_reason := 'days_interval';
      END IF;
    END IF;

    IF v_is_due THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.maintenance_reminders
        WHERE vehicle_id = p_vehicle_id
          AND service_type = v_rule.service_type
          AND status IN ('due', 'notified')
      ) THEN
        INSERT INTO public.maintenance_reminders (
          branch_id, rule_id, vehicle_id, customer_id,
          service_type, trigger_reason, last_service_date, last_service_odometer,
          due_date, due_odometer, current_odometer, status
        ) VALUES (
          p_branch_id, v_rule.id, p_vehicle_id, v_vehicle.customer_id,
          v_rule.service_type, v_reason, v_last_date, v_last_odo,
          v_due_date, v_due_odo, p_current_odometer, 'due'
        );
        v_count := v_count + 1;
      END IF;
    END IF;
  END LOOP;

  RETURN v_count;
END;
$$;

-- ----------------------------------------------------------------------------
-- 8. STORAGE BUCKET FOR RECEIPTS, LOGOS & INSPECTION PHOTOS
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public)
VALUES ('workshop-assets', 'workshop-assets', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "workshop_assets_staff_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'workshop-assets');

CREATE POLICY "workshop_assets_staff_write" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'workshop-assets' AND public.is_active_staff());

CREATE POLICY "workshop_assets_staff_delete" ON storage.objects
  FOR DELETE USING (bucket_id = 'workshop-assets' AND public.is_active_staff());
