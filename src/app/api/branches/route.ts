import { NextResponse } from "next/server";
import { getSessionContext, requirePermission } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { sanitizeText } from "@/lib/security/sanitize";

export async function GET() {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "branches:read");
  if (permErr) return permErr;

  const supabase = await createServerSupabaseClient();
  const [branchRes, invRes, empRes, stockRes] = await Promise.all([
    supabase.from("branches").select("*").order("is_headquarters", { ascending: false }),
    supabase
      .from("invoices")
      .select("branch_id, grand_total")
      .eq("status", "finalized")
      .neq("invoice_type", "credit_note"),
    supabase.from("employees").select("branch_id").eq("status", "active"),
    supabase.from("inventory").select("branch_id, quantity_available"),
  ]);

  const branches = (branchRes.data || []).map((b) => {
    const revenue = (invRes.data || [])
      .filter((i) => i.branch_id === b.id)
      .reduce((s, i) => s + Number(i.grand_total), 0);
    const staffCount = (empRes.data || []).filter((e) => e.branch_id === b.id).length;
    const stockUnits = (stockRes.data || [])
      .filter((st) => st.branch_id === b.id)
      .reduce((s, st) => s + Number(st.quantity_available), 0);
    return { ...b, revenue, staffCount, stockUnits };
  });

  return NextResponse.json({ branches });
}

export async function POST(req: Request) {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "branches:create");
  if (permErr) return permErr;

  const supabase = await createServerSupabaseClient();
  const body = await req.json();
  const { data, error } = await supabase
    .from("branches")
    .insert({
      name: sanitizeText(body.name),
      code: sanitizeText(body.code).toUpperCase(),
      phone: sanitizeText(body.phone),
      city: sanitizeText(body.city),
      state: sanitizeText(body.state),
      state_code: body.state_code || context.business.state_code,
      address: sanitizeText(body.address),
      gstin: body.gstin ? sanitizeText(body.gstin).toUpperCase() : context.business.gstin,
      is_headquarters: false,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ branch: data }, { status: 201 });
}

export async function PATCH(req: Request) {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "branches:create");
  if (permErr) return permErr;

  const body = await req.json();
  if (!body.id) return NextResponse.json({ error: "Branch ID required" }, { status: 400 });

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("branches")
    .update({
      name: body.name ? sanitizeText(body.name) : undefined,
      phone: body.phone !== undefined ? sanitizeText(body.phone) : undefined,
      address: body.address !== undefined ? sanitizeText(body.address) : undefined,
      city: body.city !== undefined ? sanitizeText(body.city) : undefined,
      gstin: body.gstin !== undefined ? sanitizeText(body.gstin).toUpperCase() : undefined,
      is_active: body.is_active !== undefined ? Boolean(body.is_active) : undefined,
      updated_at: new Date().toISOString(),
    })
    .eq("id", body.id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ branch: data });
}
