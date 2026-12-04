-- ============================================================================
-- TorqueGrid — Single-Business Isolated Demo Data Helper
-- Tagged is_demo = true and removable anytime without touching live records.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.seed_demo_workshop_records(
  p_branch_id UUID,
  p_user_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cust1 UUID;
  v_cust2 UUID;
  v_cust3 UUID;
  v_veh1 UUID;
  v_veh2 UUID;
  v_veh3 UUID;
  v_sup1 UUID;
  v_prod1 UUID;
  v_prod2 UUID;
  v_prod3 UUID;
  v_emp1 UUID;
  v_emp2 UUID;
  v_jc1 UUID;
  v_jc2 UUID;
  v_srv_wa UUID;
  v_srv_wb UUID;
  v_srv_wash UUID;
BEGIN
  IF EXISTS (SELECT 1 FROM public.customers WHERE is_demo = true LIMIT 1) THEN
    RETURN jsonb_build_object('status', 'already_seeded');
  END IF;

  PERFORM public.seed_default_workshop_services();

  SELECT id INTO v_srv_wa FROM public.services WHERE code = 'SRV-WA' LIMIT 1;
  SELECT id INTO v_srv_wb FROM public.services WHERE code = 'SRV-WB' LIMIT 1;
  SELECT id INTO v_srv_wash FROM public.services WHERE code = 'SRV-WASH' LIMIT 1;

  INSERT INTO public.employees (branch_id, employee_code, full_name, phone, role_code, designation, monthly_salary, specialization)
  VALUES
    (p_branch_id, 'EMP-DEMO-01', 'Ramesh Kulkarni', '9822011223', 'technician', 'Senior Alignment Specialist', 24000, '3D Wheel Alignment & Suspension'),
    (p_branch_id, 'EMP-DEMO-02', 'Suresh Jadhav', '9822011224', 'technician', 'Tyre & Detailing Technician', 19500, 'Tyre Fitment & Ceramic Detailing')
  ON CONFLICT (employee_code) DO NOTHING;

  SELECT id INTO v_emp1 FROM public.employees WHERE employee_code = 'EMP-DEMO-01' LIMIT 1;
  SELECT id INTO v_emp2 FROM public.employees WHERE employee_code = 'EMP-DEMO-02' LIMIT 1;

  INSERT INTO public.customers (home_branch_id, full_name, mobile, email, address, city, customer_type, loyalty_points, membership_tier, visit_count, is_demo)
  VALUES (p_branch_id, 'Vikramaditya Deshmukh', '9823045671', 'vikram.d@example.in', 'Baner Road, Balewadi', 'Pune', 'individual', 240, 'gold', 4, true)
  ON CONFLICT (mobile) DO UPDATE SET full_name = EXCLUDED.full_name
  RETURNING id INTO v_cust1;

  INSERT INTO public.customers (home_branch_id, full_name, mobile, email, address, city, customer_type, loyalty_points, membership_tier, visit_count, is_demo)
  VALUES (p_branch_id, 'Priya Nair', '9845099881', 'priya.nair@example.in', 'Kothrud Depot Lane', 'Pune', 'individual', 110, 'silver', 2, true)
  ON CONFLICT (mobile) DO UPDATE SET full_name = EXCLUDED.full_name
  RETURNING id INTO v_cust2;

  INSERT INTO public.customers (home_branch_id, full_name, mobile, email, address, city, gstin, customer_type, loyalty_points, membership_tier, visit_count, is_demo)
  VALUES (p_branch_id, 'Sahyadri Logistics Fleet', '9765011229', 'fleet@sahyadri.example.in', 'MIDC Chakan Phase II', 'Pune', '27AABCS1429B1Z5', 'fleet', 680, 'platinum', 9, true)
  ON CONFLICT (mobile) DO UPDATE SET full_name = EXCLUDED.full_name
  RETURNING id INTO v_cust3;

  INSERT INTO public.vehicles (customer_id, registration_number, manufacturer, model, variant, fuel_type, manufacturing_year, vehicle_category, current_odometer, tyre_spec_front, tyre_spec_rear, is_demo)
  VALUES (v_cust1, 'MH12TR4821', 'Hyundai', 'Creta', 'SX(O) IVT', 'petrol', 2023, 'suv', 32450, '215/60 R17', '215/60 R17', true)
  ON CONFLICT (registration_number) DO UPDATE SET current_odometer = EXCLUDED.current_odometer
  RETURNING id INTO v_veh1;

  INSERT INTO public.vehicles (customer_id, registration_number, manufacturer, model, variant, fuel_type, manufacturing_year, vehicle_category, current_odometer, tyre_spec_front, tyre_spec_rear, is_demo)
  VALUES (v_cust2, 'MH14KJ9012', 'Tata', 'Nexon', 'XZ+ Diesel', 'diesel', 2022, 'suv', 45800, '215/60 R16', '215/60 R16', true)
  ON CONFLICT (registration_number) DO UPDATE SET current_odometer = EXCLUDED.current_odometer
  RETURNING id INTO v_veh2;

  INSERT INTO public.vehicles (customer_id, registration_number, manufacturer, model, variant, fuel_type, manufacturing_year, vehicle_category, current_odometer, tyre_spec_front, tyre_spec_rear, is_demo)
  VALUES (v_cust3, 'MH12PQ7734', 'Toyota', 'Innova Crysta', '2.4 GX', 'diesel', 2021, 'muv', 86200, '205/65 R16', '205/65 R16', true)
  ON CONFLICT (registration_number) DO UPDATE SET current_odometer = EXCLUDED.current_odometer
  RETURNING id INTO v_veh3;

  INSERT INTO public.suppliers (name, contact_person, phone, gstin, city, state, is_demo)
  VALUES ('Bharat Tyre Distributors', 'Anil Mehta', '9820055443', '27AABCB1234F1Z2', 'Mumbai', 'Maharashtra', true)
  RETURNING id INTO v_sup1;

  INSERT INTO public.products (supplier_id, category, name, sku, barcode, hsn_code, purchase_price, selling_price, gst_rate, reorder_level, warranty_months, is_tyre, is_demo)
  VALUES (v_sup1, 'car_tyres', 'MRF Wanderer Street 215/60 R17', 'TYR-MRF-2156017', '8901234500011', '40111010', 6200, 7850, 28, 4, 60, true, true)
  ON CONFLICT (sku) DO UPDATE SET selling_price = EXCLUDED.selling_price
  RETURNING id INTO v_prod1;

  INSERT INTO public.tyres (product_id, brand, model, width, aspect_ratio, rim_diameter, tyre_type, load_index, speed_rating, manufacturing_date, batch_number)
  VALUES (v_prod1, 'MRF', 'Wanderer Street', 215, 60, 17, 'tubeless', '96', 'H', '4126', 'MRF-B4126')
  ON CONFLICT (product_id) DO NOTHING;

  INSERT INTO public.products (supplier_id, category, name, sku, barcode, hsn_code, purchase_price, selling_price, gst_rate, reorder_level, warranty_months, is_tyre, is_demo)
  VALUES (v_sup1, 'car_tyres', 'Michelin Primacy 4 ST 215/60 R16', 'TYR-MIC-2156016', '8901234500028', '40111010', 8400, 10450, 28, 4, 60, true, true)
  ON CONFLICT (sku) DO UPDATE SET selling_price = EXCLUDED.selling_price
  RETURNING id INTO v_prod2;

  INSERT INTO public.tyres (product_id, brand, model, width, aspect_ratio, rim_diameter, tyre_type, load_index, speed_rating, manufacturing_date, batch_number)
  VALUES (v_prod2, 'Michelin', 'Primacy 4 ST', 215, 60, 16, 'tubeless', '95', 'V', '3826', 'MIC-B3826')
  ON CONFLICT (product_id) DO NOTHING;

  INSERT INTO public.products (supplier_id, category, name, sku, barcode, hsn_code, purchase_price, selling_price, gst_rate, reorder_level, warranty_months, is_tyre, is_demo)
  VALUES (v_sup1, 'lubricants', 'Castrol EDGE 5W-30 Full Synthetic (4L)', 'LUB-CAS-5W30-4L', '8901234500035', '27101980', 2450, 3290, 18, 5, 0, false, true)
  ON CONFLICT (sku) DO UPDATE SET selling_price = EXCLUDED.selling_price
  RETURNING id INTO v_prod3;

  PERFORM public.adjust_stock_atomic(p_branch_id, v_prod1, 12, 'purchase_in', 6200, 'demo_seed', NULL, 'Initial demo stock', p_user_id);
  PERFORM public.adjust_stock_atomic(p_branch_id, v_prod2, 3, 'purchase_in', 8400, 'demo_seed', NULL, 'Initial demo stock (low stock demo)', p_user_id);
  PERFORM public.adjust_stock_atomic(p_branch_id, v_prod3, 10, 'purchase_in', 2450, 'demo_seed', NULL, 'Initial demo stock', p_user_id);

  INSERT INTO public.job_cards (
    branch_id, job_number, customer_id, vehicle_id, odometer_reading,
    vehicle_condition, customer_complaints, status, priority, assigned_technician_id,
    customer_approval_status, estimated_total, created_by, is_demo
  ) VALUES (
    p_branch_id, 'JC/DEMO/0001', v_cust1, v_veh1, 32450,
    'Clean exterior, mild scuff on front bumper', 'Slight pull to left above 80 km/h',
    'work_in_progress', 'normal', v_emp1, 'approved', 1800, p_user_id, true
  ) RETURNING id INTO v_jc1;

  INSERT INTO public.job_card_services (job_card_id, service_id, service_name, technician_id, quantity, unit_price, gst_rate, total_amount, status)
  VALUES
    (v_jc1, v_srv_wa, 'Wheel Alignment (3D Computerised)', v_emp1, 1, 700, 18, 826, 'completed'),
    (v_jc1, v_srv_wb, 'Wheel Balancing (4 Wheels + Weights)', v_emp1, 1, 600, 18, 708, 'in_progress');

  INSERT INTO public.job_cards (
    branch_id, job_number, customer_id, vehicle_id, odometer_reading,
    vehicle_condition, customer_complaints, status, priority, assigned_technician_id,
    customer_approval_status, estimated_total, created_by, is_demo
  ) VALUES (
    p_branch_id, 'JC/DEMO/0002', v_cust2, v_veh2, 45800,
    'Good condition', 'Foam wash + tyre tread check',
    'quality_check', 'urgent', v_emp2, 'approved', 590, p_user_id, true
  ) RETURNING id INTO v_jc2;

  INSERT INTO public.job_card_services (job_card_id, service_id, service_name, technician_id, quantity, unit_price, gst_rate, total_amount, status)
  VALUES
    (v_jc2, v_srv_wash, 'Foam Car Wash (Exterior + Vacuum)', v_emp2, 1, 500, 18, 590, 'completed');

  INSERT INTO public.alignment_records (
    branch_id, vehicle_id, customer_id, job_card_id, technician_id, odometer_reading,
    machine_source, before_readings, after_readings, manufacturer_specs, alignment_status,
    technician_observations, recommended_followup_date, recommended_followup_km, is_demo
  ) VALUES (
    p_branch_id, v_veh1, v_cust1, v_jc1, v_emp1, 32450, 'manual',
    '{"front_left_camber": -0.45, "front_right_camber": -0.35, "rear_left_camber": -1.10, "rear_right_camber": -1.05, "front_left_toe": 0.18, "front_right_toe": -0.22, "rear_left_toe": 0.12, "rear_right_toe": 0.14, "caster_left": 4.20, "caster_right": 4.15, "thrust_angle": 0.08}'::jsonb,
    '{"front_left_camber": -0.40, "front_right_camber": -0.38, "rear_left_camber": -1.08, "rear_right_camber": -1.06, "front_left_toe": 0.05, "front_right_toe": 0.05, "rear_left_toe": 0.10, "rear_right_toe": 0.10, "caster_left": 4.22, "caster_right": 4.20, "thrust_angle": 0.01}'::jsonb,
    '{"front_left_camber_min": -0.80, "front_left_camber_max": 0.20, "front_right_camber_min": -0.80, "front_right_camber_max": 0.20, "front_toe_min": 0.00, "front_toe_max": 0.12, "rear_toe_min": 0.02, "rear_toe_max": 0.18, "caster_min": 3.50, "caster_max": 5.00, "thrust_max": 0.05}'::jsonb,
    'adjusted_to_spec',
    'Corrected front right toe-out drift. Tyres rotated front-to-back; tread depth even at 5.5mm.',
    (CURRENT_DATE + interval '180 days')::DATE,
    37450,
    true
  );

  PERFORM public.create_invoice_atomic(
    p_branch_id, 'gst_tax_invoice', v_cust3, v_veh3, NULL, NULL,
    '27', '27AABCS1429B1Z5', NULL, 'demo-inv-001',
    'Fleet tyre + alignment package',
    jsonb_build_array(
      jsonb_build_object('item_type', 'product', 'product_id', v_prod1, 'description', 'MRF Wanderer Street 215/60 R17', 'hsn_sac_code', '40111010', 'quantity', 2, 'unit_price', 7850, 'discount_amount', 0, 'gst_rate', 28, 'tyre_position', 'front_left'),
      jsonb_build_object('item_type', 'service', 'service_id', v_srv_wa, 'description', 'Wheel Alignment (3D Computerised)', 'hsn_sac_code', '998729', 'quantity', 1, 'unit_price', 700, 'discount_amount', 0, 'gst_rate', 18)
    ),
    p_user_id
  );

  INSERT INTO public.expenses (branch_id, category, title, vendor_name, amount, gst_amount, payment_method, expense_date, is_demo)
  VALUES
    (p_branch_id, 'electricity', 'MSEDCL Workshop Power Bill', 'MSEDCL', 12450, 0, 'upi', CURRENT_DATE - 2, true),
    (p_branch_id, 'equipment_maintenance', '3D Aligner Camera Calibration', 'Hunter Service India', 4500, 810, 'bank_transfer', CURRENT_DATE - 5, true);

  INSERT INTO public.appointments (
    branch_id, booking_code, customer_id, vehicle_id,
    customer_name, customer_phone, vehicle_reg_no, vehicle_model,
    requested_services, appointment_date, time_slot, assigned_technician_id, status, is_demo
  ) VALUES (
    p_branch_id, 'APT-DEMO-01', v_cust1, v_veh1,
    'Vikramaditya Deshmukh', '9823045671', 'MH12TR4821', 'Hyundai Creta',
    '["Wheel Alignment (3D Computerised)", "Nitrogen Tyre Filling (4 Tyres)"]'::jsonb,
    CURRENT_DATE + 1, '10:30 AM', v_emp1, 'confirmed', true
  );

  PERFORM public.evaluate_vehicle_reminders(p_branch_id, v_veh2, 51200);

  RETURN jsonb_build_object('status', 'seeded');
END;
$$;

CREATE OR REPLACE FUNCTION public.clear_demo_workshop_records()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.appointments WHERE is_demo = true;
  DELETE FROM public.expenses WHERE is_demo = true;
  DELETE FROM public.alignment_records WHERE is_demo = true;
  DELETE FROM public.invoices WHERE is_demo = true;
  DELETE FROM public.job_cards WHERE is_demo = true;
  DELETE FROM public.products WHERE is_demo = true;
  DELETE FROM public.suppliers WHERE is_demo = true;
  DELETE FROM public.vehicles WHERE is_demo = true;
  DELETE FROM public.customers WHERE is_demo = true;
  DELETE FROM public.employees WHERE employee_code LIKE 'EMP-DEMO-%';
END;
$$;
