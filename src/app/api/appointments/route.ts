import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext, requirePermission } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { indianMobileSchema, sanitizeText, vehicleRegSchema } from "@/lib/security/sanitize";
import { dispatchCustomerNotification, renderNotificationTemplate } from "@/lib/notifications/dispatcher";

const appointmentSchema = z.object({
  branch_id: z.string().uuid().optional(),
  customer_id: z.string().uuid().optional().nullable(),
  vehicle_id: z.string().uuid().optional().nullable(),
  customer_name: z.string().min(2).max(120).transform(sanitizeText),
  customer_phone: indianMobileSchema,
  vehicle_reg_no: vehicleRegSchema,
  vehicle_model: z.string().max(100).optional().transform((v) => sanitizeText(v)),
  requested_services: z.array(z.string()).default([]),
  appointment_date: z.string(),
  time_slot: z.string(),
  assigned_technician_id: z.string().uuid().optional().nullable(),
  notes: z.string().max(400).optional().transform((v) => sanitizeText(v)),
});

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const branchId = searchParams.get("branchId");
  const date = searchParams.get("date");

  const { context, errorResponse } = await getSessionContext(branchId);
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "appointments:read");
  if (permErr) return permErr;

  const supabase = await createServerSupabaseClient();
  let query = supabase
    .from("appointments")
    .select("*, employees:assigned_technician_id(id, full_name)")
    .order("appointment_date", { ascending: true })
    .order("time_slot", { ascending: true });

  if (branchId && branchId !== "all") query = query.eq("branch_id", branchId);
  if (date) query = query.eq("appointment_date", date);

  const { data, error } = await query.limit(200);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ appointments: data || [] });
}

export async function POST(req: Request) {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "appointments:create");
  if (permErr) return permErr;

  const body = await req.json();
  const parsed = appointmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid appointment details" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const branchId = d.branch_id || context.branchId;
  const admin = createAdminSupabaseClient();
  const { data: bookingCode } = await admin.rpc("next_document_number", {
    p_branch_id: branchId,
    p_doc_type: "appointment",
    p_prefix: "APT",
  });

  const supabase = await createServerSupabaseClient();
  const { data: apt, error } = await supabase
    .from("appointments")
    .insert({
      branch_id: branchId,
      booking_code: bookingCode,
      customer_id: d.customer_id || null,
      vehicle_id: d.vehicle_id || null,
      customer_name: d.customer_name,
      customer_phone: d.customer_phone,
      vehicle_reg_no: d.vehicle_reg_no,
      vehicle_model: d.vehicle_model || null,
      requested_services: d.requested_services,
      appointment_date: d.appointment_date,
      time_slot: d.time_slot,
      assigned_technician_id: d.assigned_technician_id || null,
      status: "confirmed",
      notes: d.notes || null,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const { data: tpl } = await supabase
    .from("notification_templates")
    .select("body_template")
    .eq("event_type", "appointment_confirmation")
    .eq("channel", "whatsapp")
    .eq("is_active", true)
    .maybeSingle();

  if (tpl) {
    await dispatchCustomerNotification({
      branchId,
      customerId: d.customer_id || null,
      vehicleId: d.vehicle_id || null,
      eventType: "appointment_confirmation",
      channel: "whatsapp",
      recipient: d.customer_phone,
      messageBody: renderNotificationTemplate(tpl.body_template, {
        customer_name: d.customer_name,
        booking_code: bookingCode,
        vehicle_reg: d.vehicle_reg_no,
        date: d.appointment_date,
        time_slot: d.time_slot,
        workshop_name: context.business.business_name,
      }),
    });
  }

  return NextResponse.json({ appointment: apt }, { status: 201 });
}

export async function PATCH(req: Request) {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "appointments:update");
  if (permErr) return permErr;

  const body = await req.json();
  const { id, status, appointment_date, time_slot, assigned_technician_id } = body;
  if (!id) return NextResponse.json({ error: "Appointment ID required" }, { status: 400 });

  const supabase = await createServerSupabaseClient();
  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (status) updates.status = status;
  if (appointment_date) updates.appointment_date = appointment_date;
  if (time_slot) updates.time_slot = time_slot;
  if (assigned_technician_id !== undefined) updates.assigned_technician_id = assigned_technician_id || null;

  const { data, error } = await supabase
    .from("appointments")
    .update(updates)
    .eq("id", id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ appointment: data });
}
