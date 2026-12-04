import { NextResponse } from "next/server";
import { getSessionContext, requirePermission } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { dispatchCustomerNotification, renderNotificationTemplate } from "@/lib/notifications/dispatcher";
import { sanitizeText } from "@/lib/security/sanitize";

export async function GET() {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "reminders:read");
  if (permErr) return permErr;

  const supabase = await createServerSupabaseClient();
  const [rulesRes, remindersRes] = await Promise.all([
    supabase.from("maintenance_reminder_rules").select("*").order("created_at"),
    supabase
      .from("maintenance_reminders")
      .select(
        `*,
        customers(id, full_name, mobile),
        vehicles(id, registration_number, manufacturer, model, current_odometer),
        maintenance_reminder_rules(name, message_template)`
      )
      .order("created_at", { ascending: false })
      .limit(150),
  ]);

  return NextResponse.json({
    rules: rulesRes.data || [],
    reminders: remindersRes.data || [],
  });
}

export async function POST(req: Request) {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "reminders:create");
  if (permErr) return permErr;

  const body = await req.json();
  const supabase = await createServerSupabaseClient();
  const admin = createAdminSupabaseClient();

  if (body.action === "evaluate_odometer") {
    const { vehicle_id, current_odometer } = body;
    if (!vehicle_id || current_odometer === undefined) {
      return NextResponse.json({ error: "Vehicle ID and current odometer required" }, { status: 400 });
    }

    await supabase
      .from("vehicles")
      .update({ current_odometer: Number(current_odometer), updated_at: new Date().toISOString() })
      .eq("id", vehicle_id);

    await supabase.from("vehicle_odometer_logs").insert({
      vehicle_id,
      odometer_reading: Number(current_odometer),
      source: "customer_submission",
    });

    const { data: triggeredCount, error } = await admin.rpc("evaluate_vehicle_reminders", {
      p_branch_id: context.branchId,
      p_vehicle_id: vehicle_id,
      p_current_odometer: Number(current_odometer),
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ triggeredCount });
  }

  if (body.action === "send_reminder_alert") {
    const { reminder_id } = body;
    const { data: rem } = await supabase
      .from("maintenance_reminders")
      .select(
        "*, customers(id, full_name, mobile), vehicles(id, registration_number), maintenance_reminder_rules(message_template)"
      )
      .eq("id", reminder_id)
      .single();

    if (!rem) return NextResponse.json({ error: "Reminder not found" }, { status: 404 });
    const cust = Array.isArray(rem.customers) ? rem.customers[0] : rem.customers;
    const veh = Array.isArray(rem.vehicles) ? rem.vehicles[0] : rem.vehicles;
    const rule = Array.isArray(rem.maintenance_reminder_rules)
      ? rem.maintenance_reminder_rules[0]
      : rem.maintenance_reminder_rules;

    const msg = renderNotificationTemplate(
      rule?.message_template ||
        "Hello {{customer_name}}, your vehicle {{vehicle_reg}} is due for routine inspection at {{workshop_name}}.",
      {
        customer_name: cust?.full_name,
        vehicle_reg: veh?.registration_number,
        due_odometer: rem.due_odometer,
        workshop_name: context.business.business_name,
      }
    );

    await dispatchCustomerNotification({
      branchId: rem.branch_id,
      customerId: cust?.id,
      vehicleId: veh?.id,
      eventType: rem.service_type === "wheel_alignment" ? "alignment_reminder" : "tyre_inspection_reminder",
      channel: "whatsapp",
      recipient: cust?.mobile || "",
      messageBody: msg,
    });

    await supabase
      .from("maintenance_reminders")
      .update({ status: "notified", notified_at: new Date().toISOString() })
      .eq("id", reminder_id);

    return NextResponse.json({ success: true });
  }

  const { data: rule, error } = await supabase
    .from("maintenance_reminder_rules")
    .insert({
      name: sanitizeText(body.name),
      service_type: body.service_type,
      interval_km: body.interval_km ? Number(body.interval_km) : null,
      interval_days: body.interval_days ? Number(body.interval_days) : null,
      vehicle_category: body.vehicle_category || "all",
      message_template: sanitizeText(body.message_template),
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ rule }, { status: 201 });
}

export async function PATCH(req: Request) {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "reminders:update");
  if (permErr) return permErr;

  const { id, status } = await req.json();
  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("maintenance_reminders")
    .update({ status })
    .eq("id", id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ reminder: data });
}
