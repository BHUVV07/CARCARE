-- ============================================================================
-- TorqueGrid — Single-Business Migration 0003: Atomic Billing & Purchase RPCs
-- ============================================================================

CREATE OR REPLACE FUNCTION public.create_invoice_atomic(
  p_branch_id UUID,
  p_invoice_type TEXT,
  p_customer_id UUID,
  p_vehicle_id UUID DEFAULT NULL,
  p_job_card_id UUID DEFAULT NULL,
  p_parent_invoice_id UUID DEFAULT NULL,
  p_place_of_supply_state TEXT DEFAULT '27',
  p_customer_gstin TEXT DEFAULT NULL,
  p_non_gst_compliance_reason TEXT DEFAULT NULL,
  p_idempotency_key TEXT DEFAULT NULL,
  p_notes TEXT DEFAULT NULL,
  p_items JSONB DEFAULT '[]'::jsonb,
  p_created_by UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing RECORD;
  v_business RECORD;
  v_branch RECORD;
  v_is_interstate BOOLEAN;
  v_prefix TEXT;
  v_invoice_number TEXT;
  v_invoice_id UUID;
  v_item JSONB;
  v_qty NUMERIC;
  v_price NUMERIC;
  v_discount NUMERIC;
  v_taxable NUMERIC;
  v_gst_rate NUMERIC;
  v_cgst NUMERIC;
  v_sgst NUMERIC;
  v_igst NUMERIC;
  v_line_total NUMERIC;
  v_subtotal NUMERIC := 0;
  v_discount_total NUMERIC := 0;
  v_taxable_total NUMERIC := 0;
  v_cgst_total NUMERIC := 0;
  v_sgst_total NUMERIC := 0;
  v_igst_total NUMERIC := 0;
  v_raw_grand NUMERIC := 0;
  v_round_off NUMERIC := 0;
  v_grand_total NUMERIC := 0;
  v_product RECORD;
  v_tyre RECORD;
  v_vehicle RECORD;
BEGIN
  IF p_idempotency_key IS NOT NULL AND p_idempotency_key <> '' THEN
    SELECT id, invoice_number, grand_total INTO v_existing
    FROM public.invoices
    WHERE idempotency_key = p_idempotency_key
    LIMIT 1;

    IF FOUND THEN
      RETURN jsonb_build_object(
        'id', v_existing.id,
        'invoice_number', v_existing.invoice_number,
        'grand_total', v_existing.grand_total,
        'deduplicated', true
      );
    END IF;
  END IF;

  SELECT * INTO v_business FROM public.business_profile WHERE id = 1;
  SELECT * INTO v_branch FROM public.branches WHERE id = p_branch_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid branch';
  END IF;

  IF p_invoice_type = 'non_gst_receipt' AND v_business.is_gst_registered = true THEN
    IF p_non_gst_compliance_reason IS NULL OR LENGTH(TRIM(p_non_gst_compliance_reason)) < 5 THEN
      RAISE EXCEPTION 'GST-registered workshops must issue GST Tax Invoices for taxable supplies. Provide a valid statutory exemption reason for non-GST receipts.';
    END IF;
  END IF;

  v_is_interstate := (COALESCE(p_place_of_supply_state, v_branch.state_code) <> COALESCE(v_branch.state_code, v_business.state_code));

  v_prefix := CASE p_invoice_type
    WHEN 'gst_tax_invoice' THEN COALESCE(v_business.invoice_prefix, 'INV')
    WHEN 'non_gst_receipt' THEN COALESCE(v_business.non_gst_prefix, 'RCPT')
    WHEN 'credit_note' THEN 'CN'
    WHEN 'debit_note' THEN 'DN'
    ELSE 'INV'
  END;

  v_invoice_number := public.next_document_number(p_branch_id, p_invoice_type, v_prefix);

  INSERT INTO public.invoices (
    branch_id, invoice_number, invoice_type, parent_invoice_id,
    customer_id, vehicle_id, job_card_id, place_of_supply_state, is_interstate,
    business_gstin, customer_gstin, non_gst_compliance_reason, idempotency_key,
    notes, created_by
  ) VALUES (
    p_branch_id, v_invoice_number, p_invoice_type, p_parent_invoice_id,
    p_customer_id, p_vehicle_id, p_job_card_id,
    COALESCE(p_place_of_supply_state, v_branch.state_code), v_is_interstate,
    COALESCE(v_branch.gstin, v_business.gstin), p_customer_gstin,
    p_non_gst_compliance_reason, NULLIF(p_idempotency_key, ''),
    p_notes, p_created_by
  ) RETURNING id INTO v_invoice_id;

  IF p_vehicle_id IS NOT NULL THEN
    SELECT * INTO v_vehicle FROM public.vehicles WHERE id = p_vehicle_id;
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items) LOOP
    v_qty := GREATEST(COALESCE((v_item->>'quantity')::NUMERIC, 1), 0.01);
    v_price := GREATEST(COALESCE((v_item->>'unit_price')::NUMERIC, 0), 0);
    v_discount := GREATEST(COALESCE((v_item->>'discount_amount')::NUMERIC, 0), 0);
    v_taxable := GREATEST((v_qty * v_price) - v_discount, 0);

    IF p_invoice_type = 'non_gst_receipt' THEN
      v_gst_rate := 0;
    ELSE
      v_gst_rate := GREATEST(COALESCE((v_item->>'gst_rate')::NUMERIC, 18), 0);
    END IF;

    IF v_is_interstate THEN
      v_igst := ROUND(v_taxable * v_gst_rate / 100.0, 2);
      v_cgst := 0;
      v_sgst := 0;
    ELSE
      v_cgst := ROUND(v_taxable * (v_gst_rate / 2.0) / 100.0, 2);
      v_sgst := ROUND(v_taxable * (v_gst_rate / 2.0) / 100.0, 2);
      v_igst := 0;
    END IF;

    v_line_total := v_taxable + v_cgst + v_sgst + v_igst;

    INSERT INTO public.invoice_items (
      invoice_id, item_type, service_id, product_id,
      description, hsn_sac_code, quantity, unit_price, discount_amount,
      taxable_amount, gst_rate, cgst_amount, sgst_amount, igst_amount, line_total
    ) VALUES (
      v_invoice_id,
      COALESCE(v_item->>'item_type', 'service'),
      NULLIF(v_item->>'service_id', '')::UUID,
      NULLIF(v_item->>'product_id', '')::UUID,
      COALESCE(v_item->>'description', 'Item'),
      COALESCE(NULLIF(v_item->>'hsn_sac_code', ''), '998729'),
      v_qty, v_price, v_discount,
      v_taxable, v_gst_rate, v_cgst, v_sgst, v_igst, v_line_total
    );

    IF COALESCE(v_item->>'item_type', 'service') = 'product' AND NULLIF(v_item->>'product_id', '') IS NOT NULL THEN
      IF p_invoice_type = 'credit_note' THEN
        PERFORM public.adjust_stock_atomic(
          p_branch_id, (v_item->>'product_id')::UUID,
          CEIL(v_qty)::INTEGER, 'sales_return', v_price,
          'invoice', v_invoice_id, 'Credit note return ' || v_invoice_number, p_created_by
        );
      ELSE
        PERFORM public.adjust_stock_atomic(
          p_branch_id, (v_item->>'product_id')::UUID,
          -CEIL(v_qty)::INTEGER, 'sale_out', v_price,
          'invoice', v_invoice_id, 'Sold on ' || v_invoice_number, p_created_by
        );

        SELECT * INTO v_product FROM public.products WHERE id = (v_item->>'product_id')::UUID;
        IF v_product.is_tyre = true AND p_vehicle_id IS NOT NULL THEN
          SELECT * INTO v_tyre FROM public.tyres WHERE product_id = v_product.id;
          INSERT INTO public.tyre_replacement_records (
            branch_id, vehicle_id, customer_id, invoice_id, product_id,
            position, new_tyre_brand, new_tyre_size, dot_batch, odometer_at_fitment,
            warranty_months, warranty_expiry
          ) VALUES (
            p_branch_id, p_vehicle_id, p_customer_id, v_invoice_id, v_product.id,
            COALESCE(NULLIF(v_item->>'tyre_position', ''), 'all_four'),
            COALESCE(v_tyre.brand, v_product.name),
            CASE WHEN v_tyre.id IS NOT NULL THEN v_tyre.width || '/' || v_tyre.aspect_ratio || ' R' || v_tyre.rim_diameter ELSE v_product.name END,
            v_tyre.batch_number,
            COALESCE(v_vehicle.current_odometer, 0),
            v_product.warranty_months,
            CASE WHEN v_product.warranty_months > 0 THEN (CURRENT_DATE + (v_product.warranty_months || ' months')::INTERVAL)::DATE ELSE NULL END
          );
        END IF;
      END IF;
    END IF;

    v_subtotal := v_subtotal + (v_qty * v_price);
    v_discount_total := v_discount_total + v_discount;
    v_taxable_total := v_taxable_total + v_taxable;
    v_cgst_total := v_cgst_total + v_cgst;
    v_sgst_total := v_sgst_total + v_sgst;
    v_igst_total := v_igst_total + v_igst;
  END LOOP;

  v_raw_grand := v_taxable_total + v_cgst_total + v_sgst_total + v_igst_total;
  v_grand_total := ROUND(v_raw_grand);
  v_round_off := v_grand_total - v_raw_grand;

  UPDATE public.invoices
  SET
    subtotal = v_subtotal,
    discount_total = v_discount_total,
    taxable_value = v_taxable_total,
    cgst_total = v_cgst_total,
    sgst_total = v_sgst_total,
    igst_total = v_igst_total,
    round_off = v_round_off,
    grand_total = v_grand_total,
    balance_due = CASE WHEN p_invoice_type = 'credit_note' THEN 0 ELSE v_grand_total END,
    payment_status = CASE WHEN p_invoice_type = 'credit_note' THEN 'refunded' ELSE 'unpaid' END,
    updated_at = now()
  WHERE id = v_invoice_id;

  IF p_invoice_type IN ('gst_tax_invoice', 'non_gst_receipt', 'debit_note') THEN
    UPDATE public.customers
    SET
      outstanding_balance = outstanding_balance + v_grand_total,
      visit_count = visit_count + 1,
      last_visit_at = now(),
      loyalty_points = loyalty_points + FLOOR(v_grand_total / 100)::INTEGER,
      updated_at = now()
    WHERE id = p_customer_id;
  ELSIF p_invoice_type = 'credit_note' THEN
    UPDATE public.customers
    SET outstanding_balance = GREATEST(outstanding_balance - v_grand_total, 0), updated_at = now()
    WHERE id = p_customer_id;
  END IF;

  IF p_vehicle_id IS NOT NULL AND p_invoice_type IN ('gst_tax_invoice', 'non_gst_receipt') THEN
    INSERT INTO public.vehicle_service_history (
      branch_id, vehicle_id, customer_id, job_card_id, invoice_id,
      service_date, odometer_reading, services_summary, parts_summary, total_amount
    ) VALUES (
      p_branch_id, p_vehicle_id, p_customer_id, p_job_card_id, v_invoice_id,
      CURRENT_DATE,
      COALESCE(v_vehicle.current_odometer, 0),
      COALESCE((SELECT jsonb_agg(jsonb_build_object('description', description, 'amount', line_total)) FROM public.invoice_items WHERE invoice_id = v_invoice_id AND item_type = 'service'), '[]'::jsonb),
      COALESCE((SELECT jsonb_agg(jsonb_build_object('description', description, 'qty', quantity, 'amount', line_total)) FROM public.invoice_items WHERE invoice_id = v_invoice_id AND item_type = 'product'), '[]'::jsonb),
      v_grand_total
    );

    UPDATE public.vehicles SET last_service_date = CURRENT_DATE, updated_at = now() WHERE id = p_vehicle_id;
  END IF;

  INSERT INTO public.audit_logs (
    branch_id, actor_user_id, action, resource_type, resource_id, new_data
  ) VALUES (
    p_branch_id, p_created_by, 'invoice.created', 'invoice', v_invoice_id::TEXT,
    jsonb_build_object('invoice_number', v_invoice_number, 'invoice_type', p_invoice_type, 'grand_total', v_grand_total)
  );

  RETURN jsonb_build_object(
    'id', v_invoice_id,
    'invoice_number', v_invoice_number,
    'grand_total', v_grand_total,
    'deduplicated', false
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.record_payment_atomic(
  p_branch_id UUID,
  p_customer_id UUID,
  p_invoice_id UUID DEFAULT NULL,
  p_amount NUMERIC DEFAULT 0,
  p_payment_method TEXT DEFAULT 'upi',
  p_is_advance BOOLEAN DEFAULT false,
  p_upi_reference TEXT DEFAULT NULL,
  p_idempotency_key TEXT DEFAULT NULL,
  p_notes TEXT DEFAULT NULL,
  p_received_by UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing RECORD;
  v_payment_number TEXT;
  v_payment_id UUID;
  v_invoice RECORD;
  v_new_paid NUMERIC;
  v_new_due NUMERIC;
  v_status TEXT;
BEGIN
  IF p_amount <= 0 THEN
    RAISE EXCEPTION 'Payment amount must be greater than zero';
  END IF;

  IF p_idempotency_key IS NOT NULL AND p_idempotency_key <> '' THEN
    SELECT id, payment_number, amount INTO v_existing
    FROM public.payments
    WHERE idempotency_key = p_idempotency_key
    LIMIT 1;
    IF FOUND THEN
      RETURN jsonb_build_object('id', v_existing.id, 'payment_number', v_existing.payment_number, 'deduplicated', true);
    END IF;
  END IF;

  v_payment_number := public.next_document_number(p_branch_id, 'payment', 'PAY');

  INSERT INTO public.payments (
    branch_id, invoice_id, customer_id, payment_number,
    amount, payment_method, is_advance, upi_reference, idempotency_key, notes, received_by
  ) VALUES (
    p_branch_id, p_invoice_id, p_customer_id, v_payment_number,
    p_amount, p_payment_method, p_is_advance, p_upi_reference, NULLIF(p_idempotency_key, ''), p_notes, p_received_by
  ) RETURNING id INTO v_payment_id;

  IF p_invoice_id IS NOT NULL THEN
    SELECT * INTO v_invoice FROM public.invoices WHERE id = p_invoice_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Invoice not found';
    END IF;

    v_new_paid := LEAST(v_invoice.amount_paid + p_amount, v_invoice.grand_total);
    v_new_due := GREATEST(v_invoice.grand_total - v_new_paid, 0);
    v_status := CASE WHEN v_new_due = 0 THEN 'paid' WHEN v_new_paid > 0 THEN 'partial' ELSE 'unpaid' END;

    UPDATE public.invoices
    SET amount_paid = v_new_paid, balance_due = v_new_due, payment_status = v_status, updated_at = now()
    WHERE id = p_invoice_id;

    UPDATE public.customers
    SET outstanding_balance = GREATEST(outstanding_balance - p_amount, 0), updated_at = now()
    WHERE id = p_customer_id;
  ELSIF p_is_advance THEN
    UPDATE public.customers
    SET advance_balance = advance_balance + p_amount, updated_at = now()
    WHERE id = p_customer_id;
  END IF;

  RETURN jsonb_build_object('id', v_payment_id, 'payment_number', v_payment_number, 'deduplicated', false);
END;
$$;

CREATE OR REPLACE FUNCTION public.receive_purchase_order_atomic(
  p_purchase_order_id UUID,
  p_supplier_invoice_no TEXT DEFAULT NULL,
  p_received_by UUID DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_po RECORD;
  v_item RECORD;
  v_delta INTEGER;
BEGIN
  SELECT * INTO v_po
  FROM public.purchase_orders
  WHERE id = p_purchase_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Purchase order not found';
  END IF;

  IF v_po.status = 'received' THEN
    RAISE EXCEPTION 'Purchase order already received';
  END IF;

  FOR v_item IN
    SELECT * FROM public.purchase_items WHERE purchase_order_id = p_purchase_order_id
  LOOP
    v_delta := v_item.ordered_qty - v_item.received_qty;
    IF v_delta > 0 THEN
      PERFORM public.adjust_stock_atomic(
        v_po.branch_id,
        v_item.product_id,
        v_delta,
        'purchase_in',
        v_item.unit_cost,
        'purchase_order',
        p_purchase_order_id,
        'Goods received for PO ' || v_po.po_number,
        p_received_by
      );

      UPDATE public.purchase_items
      SET received_qty = ordered_qty
      WHERE id = v_item.id;
    END IF;
  END LOOP;

  UPDATE public.purchase_orders
  SET
    status = 'received',
    supplier_invoice_no = COALESCE(p_supplier_invoice_no, supplier_invoice_no),
    updated_at = now()
  WHERE id = p_purchase_order_id;

  UPDATE public.suppliers
  SET outstanding_balance = outstanding_balance + GREATEST(v_po.total_amount - v_po.amount_paid, 0), updated_at = now()
  WHERE id = v_po.supplier_id;
END;
$$;
