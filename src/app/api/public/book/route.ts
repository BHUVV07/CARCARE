import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { indianMobileSchema, sanitizeText, vehicleRegSchema } from "@/lib/security/sanitize";
import { dispatchCustomerNotification, renderNotificationTemplate } from "@/lib/notifications/dispatcher";

const publicBookingSchema = z.object({
  branch_id: z.string().uuid(),
  customer_name: z.string().min(2).max(120).transform(sanitizeText),
  customer_phone: indianMobileSchema,
  vehicle_reg_no: vehicleRegSchema,
  vehicle_model: z.string().max(100).optional().transform((v) => sanitizeText(v)),
  requested_services: z.array(z.string()).min(1),
  appointment_date: z.string(),
  time_slot: z.string(),
  notes: z.string().max(300).optional().transform((v) => sanitizeText(v)),
});

export async function GET() {
  const admin = createAdminSupabaseClient();

  const [bizRes, branchesRes, servicesRes] = await Promise.all([
    admin.from("business_profile").select("business_name, tagline, phone, city, state").eq("id", 1).single(),
    admin.from("branches").select("id, name, address, city, phone").eq("is_active", true),
    admin.from("services").select("id, name, base_price, estimated_duration_mins").eq("is_active", true).order("name"),
  ]);

  return NextResponse.json({
    business: bizRes.data,
    branches: branchesRes.data || [],
    services: servicesRes.data || [],
  });
}

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for") || "local";
  if (!checkRateLimit(`public-book:${ip}`, 12, 60_000).allowed) {
    return NextResponse.json({ error: "Too many booking requests. Please try again later." }, { status: 429 });
  }

  const admin = createAdminSupabaseClient();
  const { data: business } = await admin
    .from("business_profile")
    .select("business_name")
    .eq("id", 1)
    .single();

  const body = await req.json();
  const parsed = publicBookingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid booking details" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const { data: bookingCode } = await admin.rpc("next_document_number", {
    p_branch_id: d.branch_id,
    p_doc_type: "appointment",
    p_prefix: "APT",
  });

  const { data: apt, error } = await admin
    .from("appointments")
    .insert({
      branch_id: d.branch_id,
      booking_code: bookingCode,
      customer_name: d.customer_name,
      customer_phone: d.customer_phone,
      vehicle_reg_no: d.vehicle_reg_no,
      vehicle_model: d.vehicle_model || null,
      requested_services: d.requested_services,
      appointment_date: d.appointment_date,
      time_slot: d.time_slot,
      status: "pending",
      source: "public_booking",
      notes: d.notes || null,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const { data: tpl } = await admin
    .from("notification_templates")
    .select("body_template")
    .eq("event_type", "appointment_confirmation")
    .eq("channel", "whatsapp")
    .eq("is_active", true)
    .maybeSingle();

  if (tpl) {
    await dispatchCustomerNotification({
      branchId: d.branch_id,
      eventType: "appointment_confirmation",
      channel: "whatsapp",
      recipient: d.customer_phone,
      messageBody: renderNotificationTemplate(tpl.body_template, {
        customer_name: d.customer_name,
        booking_code: bookingCode,
        vehicle_reg: d.vehicle_reg_no,
        date: d.appointment_date,
        time_slot: d.time_slot,
        workshop_name: business?.business_name || "Workshop",
      }),
    });
  }

  return NextResponse.json({ appointment: apt }, { status: 201 });
}
