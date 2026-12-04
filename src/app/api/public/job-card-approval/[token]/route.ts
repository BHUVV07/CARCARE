import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { checkRateLimit } from "@/lib/security/rate-limit";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const ip = req.headers.get("x-forwarded-for") || "local";
  if (!checkRateLimit(`approval-get:${ip}`, 30, 60_000).allowed) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  const admin = createAdminSupabaseClient();
  const [{ data, error }, { data: business }] = await Promise.all([
    admin
      .from("job_cards")
      .select(
        `id, job_number, status, odometer_reading, vehicle_condition, existing_damage_notes,
         customer_complaints, estimated_total, customer_approval_status, customer_approved_at, created_at,
         customers(full_name, mobile),
         vehicles(registration_number, manufacturer, model, variant),
         job_card_services(service_name, quantity, unit_price, total_amount),
         job_card_parts(product_name, quantity, unit_price, total_amount)`
      )
      .eq("approval_token", token)
      .single(),
    admin.from("business_profile").select("business_name, phone, city").eq("id", 1).single(),
  ]);

  if (error || !data) {
    return NextResponse.json({ error: "Invalid or expired approval link" }, { status: 404 });
  }

  return NextResponse.json({ jobCard: { ...data, business } });
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const { decision } = await req.json();
  if (!["approved", "rejected"].includes(decision)) {
    return NextResponse.json({ error: "Invalid decision" }, { status: 400 });
  }

  const admin = createAdminSupabaseClient();
  const { data, error } = await admin
    .from("job_cards")
    .update({
      customer_approval_status: decision,
      customer_approved_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("approval_token", token)
    .select("id, job_number, customer_approval_status, customer_approved_at")
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "Failed to record customer approval" }, { status: 400 });
  }

  return NextResponse.json({ jobCard: data });
}
