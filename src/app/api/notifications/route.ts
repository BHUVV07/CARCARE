import { NextResponse } from "next/server";
import { getSessionContext, requirePermission } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { dispatchCustomerNotification } from "@/lib/notifications/dispatcher";
import { sanitizeText } from "@/lib/security/sanitize";

export async function GET() {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "notifications:read");
  if (permErr) return permErr;

  const supabase = await createServerSupabaseClient();
  const [tplRes, logRes] = await Promise.all([
    supabase.from("notification_templates").select("*").order("event_type"),
    supabase
      .from("notifications")
      .select("*, customers(full_name)")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  return NextResponse.json({
    templates: tplRes.data || [],
    notifications: logRes.data || [],
  });
}

export async function POST(req: Request) {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "notifications:send");
  if (permErr) return permErr;

  const body = await req.json();
  const saved = await dispatchCustomerNotification({
    branchId: context.branchId,
    customerId: body.customer_id || null,
    vehicleId: body.vehicle_id || null,
    eventType: body.event_type || "customer_followup",
    channel: body.channel || "whatsapp",
    recipient: sanitizeText(body.recipient),
    subject: sanitizeText(body.subject),
    messageBody: sanitizeText(body.message_body),
    isPromotional: body.event_type === "promotional_offer",
  });

  return NextResponse.json({ notification: saved }, { status: 201 });
}

export async function PATCH(req: Request) {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "notifications:update");
  if (permErr) return permErr;

  const body = await req.json();
  const { id, body_template, schedule_offset_hours, is_active } = body;
  if (!id) return NextResponse.json({ error: "Template ID required" }, { status: 400 });

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("notification_templates")
    .update({
      body_template: sanitizeText(body_template),
      schedule_offset_hours: Number(schedule_offset_hours || 0),
      is_active: Boolean(is_active),
    })
    .eq("id", id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ template: data });
}
