import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext, requirePermission } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { validateGstComplianceRule } from "@/lib/billing/gst";
import { sanitizeText } from "@/lib/security/sanitize";
import { dispatchCustomerNotification, renderNotificationTemplate } from "@/lib/notifications/dispatcher";

const createInvoiceSchema = z.object({
  branch_id: z.string().uuid().optional(),
  invoice_type: z.enum(["gst_tax_invoice", "non_gst_receipt", "credit_note", "debit_note"]),
  parent_invoice_id: z.string().uuid().optional().nullable(),
  customer_id: z.string().uuid(),
  vehicle_id: z.string().uuid().optional().nullable(),
  job_card_id: z.string().uuid().optional().nullable(),
  place_of_supply_state: z.string().length(2).default("27"),
  customer_gstin: z.string().max(15).optional().nullable(),
  non_gst_compliance_reason: z.string().max(300).optional().nullable(),
  idempotency_key: z.string().max(80).optional().nullable(),
  notes: z.string().max(400).optional().transform((v) => sanitizeText(v)),
  items: z
    .array(
      z.object({
        item_type: z.enum(["service", "product"]),
        service_id: z.string().uuid().optional().nullable(),
        product_id: z.string().uuid().optional().nullable(),
        description: z.string().min(1),
        hsn_sac_code: z.string().default("998729"),
        quantity: z.coerce.number().positive(),
        unit_price: z.coerce.number().min(0),
        discount_amount: z.coerce.number().min(0).default(0),
        gst_rate: z.coerce.number().min(0).max(28).default(18),
        tyre_position: z.string().optional(),
      })
    )
    .min(1),
  initial_payment: z
    .object({
      amount: z.coerce.number().min(0),
      payment_method: z.enum(["cash", "upi", "card", "bank_transfer", "advance_adjustment"]),
      upi_reference: z.string().optional(),
    })
    .optional(),
});

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const branchId = searchParams.get("branchId");

  const { context, errorResponse } = await getSessionContext(branchId);
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "billing:read");
  if (permErr) return permErr;

  const supabase = await createServerSupabaseClient();
  let invQuery = supabase
    .from("invoices")
    .select(
      `*,
      customers(id, full_name, mobile, gstin, address),
      vehicles(id, registration_number, manufacturer, model),
      invoice_items(*)`
    )
    .order("created_at", { ascending: false });

  let payQuery = supabase
    .from("payments")
    .select("*, customers(full_name, mobile), invoices(invoice_number)")
    .order("payment_date", { ascending: false });

  let closeQuery = supabase
    .from("daily_cash_closings")
    .select("*")
    .order("closing_date", { ascending: false });

  if (branchId && branchId !== "all") {
    invQuery = invQuery.eq("branch_id", branchId);
    payQuery = payQuery.eq("branch_id", branchId);
    closeQuery = closeQuery.eq("branch_id", branchId);
  }

  const [invRes, payRes, closeRes] = await Promise.all([
    invQuery.limit(150),
    payQuery.limit(150),
    closeQuery.limit(30),
  ]);

  return NextResponse.json({
    invoices: invRes.data || [],
    payments: payRes.data || [],
    cashClosings: closeRes.data || [],
  });
}

export async function POST(req: Request) {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "billing:create");
  if (permErr) return permErr;

  const body = await req.json();
  const admin = createAdminSupabaseClient();

  if (body.action === "record_payment") {
    const branchId = body.branch_id || context.branchId;
    const { data, error } = await admin.rpc("record_payment_atomic", {
      p_branch_id: branchId,
      p_customer_id: body.customer_id,
      p_invoice_id: body.invoice_id || null,
      p_amount: Number(body.amount),
      p_payment_method: body.payment_method || "upi",
      p_is_advance: Boolean(body.is_advance),
      p_upi_reference: sanitizeText(body.upi_reference),
      p_idempotency_key: body.idempotency_key || null,
      p_notes: sanitizeText(body.notes),
      p_received_by: context.userId,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ payment: data }, { status: 201 });
  }

  if (body.action === "daily_cash_closing") {
    const branchId = body.branch_id || context.branchId;
    const closingDate = body.closing_date || new Date().toISOString().slice(0, 10);
    const supabase = await createServerSupabaseClient();

    const [{ data: dayPays }, { data: dayExps }] = await Promise.all([
      supabase
        .from("payments")
        .select("amount, payment_method")
        .eq("branch_id", branchId)
        .gte("payment_date", `${closingDate}T00:00:00`)
        .lte("payment_date", `${closingDate}T23:59:59`),
      supabase
        .from("expenses")
        .select("amount, payment_method")
        .eq("branch_id", branchId)
        .eq("expense_date", closingDate),
    ]);

    const cashSales = (dayPays || [])
      .filter((p) => p.payment_method === "cash")
      .reduce((s, p) => s + Number(p.amount), 0);
    const upiSales = (dayPays || [])
      .filter((p) => p.payment_method === "upi")
      .reduce((s, p) => s + Number(p.amount), 0);
    const cardSales = (dayPays || [])
      .filter((p) => p.payment_method === "card")
      .reduce((s, p) => s + Number(p.amount), 0);
    const cashExpenses = (dayExps || [])
      .filter((e) => e.payment_method === "cash")
      .reduce((s, e) => s + Number(e.amount), 0);

    const openingCash = Number(body.opening_cash || 0);
    const expected = openingCash + cashSales - cashExpenses;
    const actual = Number(body.actual_closing_cash ?? expected);

    const { data: closing, error } = await supabase
      .from("daily_cash_closings")
      .upsert(
        {
          branch_id: branchId,
          closing_date: closingDate,
          opening_cash: openingCash,
          cash_sales: cashSales,
          upi_sales: upiSales,
          card_sales: cardSales,
          cash_expenses: cashExpenses,
          expected_closing_cash: expected,
          actual_closing_cash: actual,
          variance: actual - expected,
          notes: sanitizeText(body.notes),
          closed_by: context.userId,
        },
        { onConflict: "branch_id,closing_date" }
      )
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ closing }, { status: 201 });
  }

  const parsed = createInvoiceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid invoice payload" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const branchId = d.branch_id || context.branchId;

  const compliance = validateGstComplianceRule({
    invoiceType: d.invoice_type,
    isGstRegistered: context.business.is_gst_registered,
    workshopGstin: context.business.gstin,
    nonGstReason: d.non_gst_compliance_reason,
  });
  if (!compliance.valid) {
    return NextResponse.json({ error: compliance.message }, { status: 400 });
  }

  const supabase = await createServerSupabaseClient();
  const { data: invResult, error: invErr } = await admin.rpc("create_invoice_atomic", {
    p_branch_id: branchId,
    p_invoice_type: d.invoice_type,
    p_customer_id: d.customer_id,
    p_vehicle_id: d.vehicle_id || null,
    p_job_card_id: d.job_card_id || null,
    p_parent_invoice_id: d.parent_invoice_id || null,
    p_place_of_supply_state: d.place_of_supply_state,
    p_customer_gstin: d.customer_gstin || null,
    p_non_gst_compliance_reason: d.non_gst_compliance_reason || null,
    p_idempotency_key: d.idempotency_key || null,
    p_notes: d.notes || null,
    p_items: d.items,
    p_created_by: context.userId,
  });

  if (invErr) return NextResponse.json({ error: invErr.message }, { status: 400 });

  if (d.initial_payment && d.initial_payment.amount > 0 && invResult?.id && !invResult.deduplicated) {
    await admin.rpc("record_payment_atomic", {
      p_branch_id: branchId,
      p_customer_id: d.customer_id,
      p_invoice_id: invResult.id,
      p_amount: d.initial_payment.amount,
      p_payment_method: d.initial_payment.payment_method,
      p_is_advance: false,
      p_upi_reference: d.initial_payment.upi_reference || null,
      p_idempotency_key: d.idempotency_key ? `${d.idempotency_key}_pay` : null,
      p_notes: "Payment collected at billing",
      p_received_by: context.userId,
    });
  }

  if (invResult?.id && !invResult.deduplicated) {
    const [{ data: cust }, { data: tpl }] = await Promise.all([
      supabase.from("customers").select("full_name, mobile").eq("id", d.customer_id).single(),
      supabase
        .from("notification_templates")
        .select("body_template")
        .eq("event_type", "invoice_shared")
        .eq("channel", "whatsapp")
        .eq("is_active", true)
        .maybeSingle(),
    ]);

    if (cust && tpl) {
      await dispatchCustomerNotification({
        branchId,
        customerId: d.customer_id,
        vehicleId: d.vehicle_id || null,
        eventType: "invoice_shared",
        channel: "whatsapp",
        recipient: cust.mobile,
        messageBody: renderNotificationTemplate(tpl.body_template, {
          customer_name: cust.full_name,
          invoice_number: invResult.invoice_number,
          amount: invResult.grand_total,
          workshop_name: context.business.business_name,
          invoice_link: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/billing`,
        }),
      });
    }
  }

  return NextResponse.json({ invoice: invResult }, { status: 201 });
}

export async function PATCH(req: Request) {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "billing:update");
  if (permErr) return permErr;

  const body = await req.json();
  if (body.action === "cancel_invoice") {
    const { invoice_id, cancellation_reason } = body;
    if (!invoice_id || !cancellation_reason || cancellation_reason.trim().length < 5) {
      return NextResponse.json(
        { error: "Provide a valid cancellation reason (min 5 characters) for audit trail." },
        { status: 400 }
      );
    }

    const supabase = await createServerSupabaseClient();
    const { data: inv } = await supabase
      .from("invoices")
      .select("id, invoice_number, status, customer_id, balance_due")
      .eq("id", invoice_id)
      .single();

    if (!inv || inv.status === "cancelled") {
      return NextResponse.json({ error: "Invoice not found or already cancelled" }, { status: 400 });
    }

    const { error } = await supabase
      .from("invoices")
      .update({
        status: "cancelled",
        payment_status: "cancelled",
        balance_due: 0,
        cancellation_reason: sanitizeText(cancellation_reason),
        cancelled_by: context.userId,
        cancelled_at: new Date().toISOString(),
      })
      .eq("id", invoice_id);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    if (Number(inv.balance_due) > 0) {
      const { data: cust } = await supabase
        .from("customers")
        .select("outstanding_balance")
        .eq("id", inv.customer_id)
        .single();
      if (cust) {
        await supabase
          .from("customers")
          .update({
            outstanding_balance: Math.max(Number(cust.outstanding_balance) - Number(inv.balance_due), 0),
          })
          .eq("id", inv.customer_id);
      }
    }

    await supabase.from("audit_logs").insert({
      branch_id: context.branchId,
      actor_user_id: context.userId,
      actor_email: context.email,
      action: "invoice.cancelled",
      resource_type: "invoice",
      resource_id: inv.id,
      new_data: { invoice_number: inv.invoice_number, reason: cancellation_reason },
    });

    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
