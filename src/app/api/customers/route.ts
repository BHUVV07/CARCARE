import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext, requirePermission } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { indianMobileSchema, gstinSchema, sanitizeText } from "@/lib/security/sanitize";

const customerSchema = z.object({
  full_name: z.string().min(2).max(120).transform(sanitizeText),
  mobile: indianMobileSchema,
  email: z.string().email().optional().or(z.literal("")),
  address: z.string().max(300).optional().transform((v) => sanitizeText(v)),
  city: z.string().max(80).optional().transform((v) => sanitizeText(v)),
  gstin: gstinSchema.optional().default(""),
  customer_type: z.enum(["individual", "fleet", "corporate", "dealer"]).default("individual"),
  membership_tier: z.enum(["standard", "silver", "gold", "platinum"]).default("standard"),
  loyalty_points: z.coerce.number().int().min(0).default(0),
  whatsapp_opt_in: z.boolean().default(true),
  sms_opt_in: z.boolean().default(true),
  email_opt_in: z.boolean().default(true),
  marketing_opt_in: z.boolean().default(false),
  notes: z.string().max(500).optional().transform((v) => sanitizeText(v)),
});

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() || "";
  const customerId = searchParams.get("id");

  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "customers:read");
  if (permErr) return permErr;

  const supabase = await createServerSupabaseClient();

  if (customerId) {
    const [custRes, vehiclesRes, invoicesRes, jobsRes, notifRes] = await Promise.all([
      supabase.from("customers").select("*").eq("id", customerId).single(),
      supabase.from("vehicles").select("*").eq("customer_id", customerId),
      supabase
        .from("invoices")
        .select("id, invoice_number, invoice_type, invoice_date, grand_total, balance_due, payment_status")
        .eq("customer_id", customerId)
        .order("invoice_date", { ascending: false }),
      supabase
        .from("job_cards")
        .select("id, job_number, status, odometer_reading, created_at, vehicles(registration_number, manufacturer, model)")
        .eq("customer_id", customerId)
        .order("created_at", { ascending: false }),
      supabase
        .from("notifications")
        .select("id, event_type, channel, message_body, status, created_at")
        .eq("customer_id", customerId)
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

    if (custRes.error || !custRes.data) {
      return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    }

    return NextResponse.json({
      customer: custRes.data,
      vehicles: vehiclesRes.data || [],
      invoices: invoicesRes.data || [],
      jobCards: jobsRes.data || [],
      notifications: notifRes.data || [],
    });
  }

  let query = supabase
    .from("customers")
    .select("*, vehicles(id, registration_number, manufacturer, model)")
    .order("created_at", { ascending: false });

  if (q) {
    query = query.or(`full_name.ilike.%${q}%,mobile.ilike.%${q}%,email.ilike.%${q}%`);
  }

  const { data, error } = await query.limit(250);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ customers: data || [] });
}

export async function POST(req: Request) {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "customers:create");
  if (permErr) return permErr;

  const body = await req.json();
  const parsed = customerSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid customer input" }, { status: 400 });
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("customers")
    .insert({
      home_branch_id: context.branchId || null,
      ...parsed.data,
      email: parsed.data.email || null,
      gstin: parsed.data.gstin || null,
    })
    .select()
    .single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json({ error: "A customer with this mobile number already exists." }, { status: 409 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ customer: data }, { status: 201 });
}

export async function PATCH(req: Request) {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "customers:update");
  if (permErr) return permErr;

  const body = await req.json();
  const { id, ...rest } = body;
  if (!id) return NextResponse.json({ error: "Customer ID required" }, { status: 400 });

  const parsed = customerSchema.partial().safeParse(rest);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid update" }, { status: 400 });
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("customers")
    .update({ ...parsed.data, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ customer: data });
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Customer ID required" }, { status: 400 });

  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "customers:delete");
  if (permErr) return permErr;

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.from("customers").delete().eq("id", id);

  if (error) {
    return NextResponse.json(
      { error: "Cannot delete customer with existing invoices or job cards." },
      { status: 409 }
    );
  }
  return NextResponse.json({ success: true });
}
