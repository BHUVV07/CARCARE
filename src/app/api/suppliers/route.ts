import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext, requirePermission } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { gstinSchema, indianMobileSchema, sanitizeText } from "@/lib/security/sanitize";

const supplierSchema = z.object({
  name: z.string().min(2).max(120).transform(sanitizeText),
  contact_person: z.string().max(100).optional().transform((v) => sanitizeText(v)),
  phone: indianMobileSchema,
  email: z.string().email().optional().or(z.literal("")),
  gstin: gstinSchema.optional().default(""),
  address: z.string().max(300).optional().transform((v) => sanitizeText(v)),
  city: z.string().max(80).optional().transform((v) => sanitizeText(v)),
  state: z.string().max(80).optional().transform((v) => sanitizeText(v)),
  payment_terms_days: z.coerce.number().int().min(0).default(30),
});

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const branchId = searchParams.get("branchId");

  const { context, errorResponse } = await getSessionContext(branchId);
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "suppliers:read");
  if (permErr) return permErr;

  const supabase = await createServerSupabaseClient();
  const [supRes, poRes, payRes] = await Promise.all([
    supabase.from("suppliers").select("*").order("name"),
    supabase
      .from("purchase_orders")
      .select("*, suppliers(name, phone), purchase_items(*, products(name, sku))")
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("supplier_payments")
      .select("*, suppliers(name)")
      .order("payment_date", { ascending: false })
      .limit(50),
  ]);

  return NextResponse.json({
    suppliers: supRes.data || [],
    purchaseOrders: poRes.data || [],
    supplierPayments: payRes.data || [],
  });
}

export async function POST(req: Request) {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "suppliers:create");
  if (permErr) return permErr;

  const body = await req.json();
  const supabase = await createServerSupabaseClient();
  const admin = createAdminSupabaseClient();

  if (body.action === "create_po") {
    const branchId = body.branch_id || context.branchId;
    const { supplier_id, expected_date, notes, items } = body;
    if (!supplier_id || !items?.length) {
      return NextResponse.json({ error: "Supplier and at least one item required" }, { status: 400 });
    }

    const { data: poNumber } = await admin.rpc("next_document_number", {
      p_branch_id: branchId,
      p_doc_type: "po",
      p_prefix: "PO",
    });

    let subtotal = 0;
    let gstAmount = 0;
    for (const it of items) {
      const lineSub = Number(it.ordered_qty) * Number(it.unit_cost);
      const lineGst = (lineSub * Number(it.gst_rate || 0)) / 100;
      subtotal += lineSub;
      gstAmount += lineGst;
    }

    const { data: po, error } = await supabase
      .from("purchase_orders")
      .insert({
        branch_id: branchId,
        supplier_id,
        po_number: poNumber,
        expected_date: expected_date || null,
        subtotal,
        gst_amount: gstAmount,
        total_amount: Math.round(subtotal + gstAmount),
        notes: sanitizeText(notes),
        created_by: context.userId,
      })
      .select()
      .single();

    if (error || !po) {
      return NextResponse.json({ error: error?.message || "Failed to create PO" }, { status: 500 });
    }

    await supabase.from("purchase_items").insert(
      items.map((it: { product_id: string; ordered_qty: number; unit_cost: number; gst_rate: number }) => ({
        purchase_order_id: po.id,
        product_id: it.product_id,
        ordered_qty: it.ordered_qty,
        unit_cost: it.unit_cost,
        gst_rate: it.gst_rate || 18,
        total_cost: Number(it.ordered_qty) * Number(it.unit_cost) * (1 + Number(it.gst_rate || 18) / 100),
      }))
    );

    return NextResponse.json({ purchaseOrder: po }, { status: 201 });
  }

  if (body.action === "pay_supplier") {
    const { supplier_id, purchase_order_id, amount, payment_method, reference_no, notes } = body;
    const payAmt = Number(amount);
    if (!supplier_id || payAmt <= 0) {
      return NextResponse.json({ error: "Valid supplier and amount required" }, { status: 400 });
    }

    const { data: payment, error } = await supabase
      .from("supplier_payments")
      .insert({
        branch_id: context.branchId,
        supplier_id,
        purchase_order_id: purchase_order_id || null,
        amount: payAmt,
        payment_method: payment_method || "bank_transfer",
        reference_no: sanitizeText(reference_no),
        notes: sanitizeText(notes),
        created_by: context.userId,
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const { data: sup } = await supabase
      .from("suppliers")
      .select("outstanding_balance")
      .eq("id", supplier_id)
      .single();
    if (sup) {
      await supabase
        .from("suppliers")
        .update({ outstanding_balance: Math.max(Number(sup.outstanding_balance) - payAmt, 0) })
        .eq("id", supplier_id);
    }

    return NextResponse.json({ payment }, { status: 201 });
  }

  const parsed = supplierSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid supplier" }, { status: 400 });
  }

  const { data: supplier, error } = await supabase
    .from("suppliers")
    .insert({
      ...parsed.data,
      email: parsed.data.email || null,
      gstin: parsed.data.gstin || null,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ supplier }, { status: 201 });
}

export async function PATCH(req: Request) {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "suppliers:update");
  if (permErr) return permErr;

  const body = await req.json();
  const admin = createAdminSupabaseClient();

  if (body.action === "receive_po") {
    const { error } = await admin.rpc("receive_purchase_order_atomic", {
      p_purchase_order_id: body.purchase_order_id,
      p_supplier_invoice_no: sanitizeText(body.supplier_invoice_no),
      p_received_by: context.userId,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ success: true });
  }

  if (body.action === "purchase_return") {
    const { branch_id, product_id, quantity, notes } = body;
    const { error } = await admin.rpc("adjust_stock_atomic", {
      p_branch_id: branch_id || context.branchId,
      p_product_id: product_id,
      p_quantity_delta: -Math.abs(Number(quantity)),
      p_movement_type: "purchase_return",
      p_notes: sanitizeText(notes || "Returned to supplier"),
      p_performed_by: context.userId,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}
