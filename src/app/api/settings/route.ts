import { NextResponse } from "next/server";
import { getSessionContext, requirePermission } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { sanitizeText } from "@/lib/security/sanitize";

export async function GET() {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "settings:read");
  if (permErr) return permErr;

  const supabase = await createServerSupabaseClient();
  const [bizRes, custCount, empCount, brCount] = await Promise.all([
    supabase.from("business_profile").select("*").eq("id", 1).single(),
    supabase.from("customers").select("id", { count: "exact", head: true }),
    supabase.from("employees").select("id", { count: "exact", head: true }),
    supabase.from("branches").select("id", { count: "exact", head: true }),
  ]);

  return NextResponse.json({
    business: bizRes.data,
    stats: {
      customers: custCount.count || 0,
      employees: empCount.count || 0,
      branches: brCount.count || 0,
    },
  });
}

export async function PATCH(req: Request) {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "settings:update");
  if (permErr) return permErr;

  const body = await req.json();
  const supabase = await createServerSupabaseClient();

  const { data, error } = await supabase
    .from("business_profile")
    .update({
      business_name: sanitizeText(body.business_name),
      tagline: sanitizeText(body.tagline),
      workshop_type: body.workshop_type || "multi_brand_workshop",
      owner_name: sanitizeText(body.owner_name),
      email: sanitizeText(body.email),
      phone: sanitizeText(body.phone),
      address: sanitizeText(body.address),
      city: sanitizeText(body.city),
      state: sanitizeText(body.state),
      state_code: body.state_code || "27",
      pincode: sanitizeText(body.pincode),
      logo_url: body.logo_url ? String(body.logo_url).trim() : null,
      is_gst_registered: Boolean(body.is_gst_registered),
      gstin: body.gstin ? sanitizeText(body.gstin).toUpperCase() : null,
      pan: body.pan ? sanitizeText(body.pan).toUpperCase() : null,
      annual_turnover_slab: body.annual_turnover_slab || "below_20l",
      upi_id: sanitizeText(body.upi_id) || null,
      upi_name: sanitizeText(body.upi_name) || null,
      accepted_payment_methods: Array.isArray(body.accepted_payment_methods)
        ? body.accepted_payment_methods
        : ["cash", "upi", "card", "bank_transfer"],
      invoice_prefix: sanitizeText(body.invoice_prefix || "INV").toUpperCase(),
      non_gst_prefix: sanitizeText(body.non_gst_prefix || "RCPT").toUpperCase(),
      job_card_prefix: sanitizeText(body.job_card_prefix || "JC").toUpperCase(),
      default_alignment_followup_days: Number(body.default_alignment_followup_days || 180),
      default_alignment_followup_km: Number(body.default_alignment_followup_km || 5000),
      updated_at: new Date().toISOString(),
    })
    .eq("id", 1)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await supabase.from("audit_logs").insert({
    branch_id: context.branchId,
    actor_user_id: context.userId,
    actor_email: context.email,
    action: "business_profile.updated",
    resource_type: "business_profile",
    resource_id: "1",
  });

  return NextResponse.json({ business: data });
}

export async function POST(req: Request) {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "settings:update");
  if (permErr) return permErr;

  const body = await req.json();
  const admin = createAdminSupabaseClient();

  if (body.action === "load_demo_data") {
    const { data, error } = await admin.rpc("seed_demo_workshop_records", {
      p_branch_id: context.branchId,
      p_user_id: context.userId,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ result: data });
  }

  if (body.action === "clear_demo_data") {
    const { error } = await admin.rpc("clear_demo_workshop_records");
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
