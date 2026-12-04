import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext, requirePermission } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { sanitizeText } from "@/lib/security/sanitize";
import { dispatchCustomerNotification, renderNotificationTemplate } from "@/lib/notifications/dispatcher";

const createJobCardSchema = z.object({
  branch_id: z.string().uuid().optional(),
  customer_id: z.string().uuid(),
  vehicle_id: z.string().uuid(),
  odometer_reading: z.coerce.number().int().min(0),
  fuel_level: z.string().default("half"),
  vehicle_condition: z.string().max(400).optional().transform((v) => sanitizeText(v)),
  existing_damage_notes: z.string().max(600).optional().transform((v) => sanitizeText(v)),
  damage_markers: z
    .array(
      z.object({
        zone: z.string(),
        severity: z.enum(["minor", "moderate", "major"]),
        note: z.string(),
      })
    )
    .default([]),
  customer_complaints: z.string().max(600).optional().transform((v) => sanitizeText(v)),
  technician_observations: z.string().max(600).optional().transform((v) => sanitizeText(v)),
  priority: z.enum(["normal", "urgent", "vip"]).default("normal"),
  assigned_technician_id: z.string().uuid().optional().nullable(),
  estimated_delivery_at: z.string().optional().nullable(),
  services: z
    .array(
      z.object({
        service_id: z.string().uuid().optional().nullable(),
        service_name: z.string().min(1),
        sac_code: z.string().default("998729"),
        technician_id: z.string().uuid().optional().nullable(),
        quantity: z.coerce.number().int().min(1).default(1),
        unit_price: z.coerce.number().min(0),
        discount_amount: z.coerce.number().min(0).default(0),
        gst_rate: z.coerce.number().min(0).max(28).default(18),
      })
    )
    .default([]),
  parts: z
    .array(
      z.object({
        product_id: z.string().uuid(),
        product_name: z.string().min(1),
        hsn_code: z.string().default("40111010"),
        quantity: z.coerce.number().int().min(1),
        unit_price: z.coerce.number().min(0),
        discount_amount: z.coerce.number().min(0).default(0),
        gst_rate: z.coerce.number().min(0).max(28).default(28),
      })
    )
    .default([]),
});

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const branchId = searchParams.get("branchId");
  const status = searchParams.get("status");
  const id = searchParams.get("id");

  const { context, errorResponse } = await getSessionContext(branchId);
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "job_cards:read");
  if (permErr) return permErr;

  const supabase = await createServerSupabaseClient();
  let query = supabase
    .from("job_cards")
    .select(
      `*,
      customers(id, full_name, mobile, email, gstin),
      vehicles(id, registration_number, manufacturer, model, variant, fuel_type, current_odometer, tyre_spec_front),
      employees:assigned_technician_id(id, full_name, designation),
      job_card_services(*),
      job_card_parts(*)`
    )
    .order("created_at", { ascending: false });

  if (id) {
    query = query.eq("id", id);
  } else {
    if (branchId && branchId !== "all") query = query.eq("branch_id", branchId);
    if (status && status !== "all") query = query.eq("status", status);
  }

  const { data, error } = await query.limit(150);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ jobCards: data || [] });
}

export async function POST(req: Request) {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "job_cards:create");
  if (permErr) return permErr;

  const body = await req.json();
  const parsed = createJobCardSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid job card" }, { status: 400 });
  }

  const data = parsed.data;
  const branchId = data.branch_id || context.branchId;
  const admin = createAdminSupabaseClient();

  const { data: jobNumber, error: numErr } = await admin.rpc("next_document_number", {
    p_branch_id: branchId,
    p_doc_type: "job_card",
    p_prefix: "JC",
  });
  if (numErr) return NextResponse.json({ error: numErr.message }, { status: 500 });

  const srvTotal = data.services.reduce((acc, s) => {
    const net = Math.max(s.quantity * s.unit_price - s.discount_amount, 0);
    return acc + net * (1 + s.gst_rate / 100);
  }, 0);
  const partsTotal = data.parts.reduce((acc, p) => {
    const net = Math.max(p.quantity * p.unit_price - p.discount_amount, 0);
    return acc + net * (1 + p.gst_rate / 100);
  }, 0);
  const estimatedTotal = Math.round(srvTotal + partsTotal);

  const supabase = await createServerSupabaseClient();
  const { data: jobCard, error: jcErr } = await supabase
    .from("job_cards")
    .insert({
      branch_id: branchId,
      job_number: jobNumber,
      customer_id: data.customer_id,
      vehicle_id: data.vehicle_id,
      odometer_reading: data.odometer_reading,
      fuel_level: data.fuel_level,
      vehicle_condition: data.vehicle_condition,
      existing_damage_notes: data.existing_damage_notes,
      damage_markers: data.damage_markers,
      customer_complaints: data.customer_complaints,
      technician_observations: data.technician_observations,
      priority: data.priority,
      assigned_technician_id: data.assigned_technician_id || null,
      estimated_delivery_at: data.estimated_delivery_at || null,
      estimated_total: estimatedTotal,
      created_by: context.userId,
    })
    .select()
    .single();

  if (jcErr || !jobCard) {
    return NextResponse.json({ error: jcErr?.message || "Failed to create job card" }, { status: 500 });
  }

  if (data.services.length > 0) {
    await supabase.from("job_card_services").insert(
      data.services.map((s) => {
        const net = Math.max(s.quantity * s.unit_price - s.discount_amount, 0);
        return {
          job_card_id: jobCard.id,
          service_id: s.service_id || null,
          service_name: s.service_name,
          sac_code: s.sac_code,
          technician_id: s.technician_id || data.assigned_technician_id || null,
          quantity: s.quantity,
          unit_price: s.unit_price,
          discount_amount: s.discount_amount,
          gst_rate: s.gst_rate,
          total_amount: Math.round(net * (1 + s.gst_rate / 100) * 100) / 100,
        };
      })
    );
  }

  if (data.parts.length > 0) {
    await supabase.from("job_card_parts").insert(
      data.parts.map((p) => {
        const net = Math.max(p.quantity * p.unit_price - p.discount_amount, 0);
        return {
          job_card_id: jobCard.id,
          product_id: p.product_id,
          product_name: p.product_name,
          hsn_code: p.hsn_code,
          quantity: p.quantity,
          unit_price: p.unit_price,
          discount_amount: p.discount_amount,
          gst_rate: p.gst_rate,
          total_amount: Math.round(net * (1 + p.gst_rate / 100) * 100) / 100,
        };
      })
    );
  }

  await supabase
    .from("vehicles")
    .update({ current_odometer: data.odometer_reading, updated_at: new Date().toISOString() })
    .eq("id", data.vehicle_id);

  await supabase.from("vehicle_odometer_logs").insert({
    vehicle_id: data.vehicle_id,
    job_card_id: jobCard.id,
    odometer_reading: data.odometer_reading,
    source: "job_card",
  });

  await admin.rpc("evaluate_vehicle_reminders", {
    p_branch_id: branchId,
    p_vehicle_id: data.vehicle_id,
    p_current_odometer: data.odometer_reading,
  });

  const [{ data: customer }, { data: vehicle }, { data: tpl }] = await Promise.all([
    supabase.from("customers").select("full_name, mobile").eq("id", data.customer_id).single(),
    supabase.from("vehicles").select("registration_number").eq("id", data.vehicle_id).single(),
    supabase
      .from("notification_templates")
      .select("body_template")
      .eq("event_type", "job_card_created")
      .eq("channel", "whatsapp")
      .eq("is_active", true)
      .maybeSingle(),
  ]);

  if (customer && tpl) {
    await dispatchCustomerNotification({
      branchId,
      customerId: data.customer_id,
      vehicleId: data.vehicle_id,
      eventType: "job_card_created",
      channel: "whatsapp",
      recipient: customer.mobile,
      messageBody: renderNotificationTemplate(tpl.body_template, {
        customer_name: customer.full_name,
        job_number: jobNumber,
        vehicle_reg: vehicle?.registration_number || "",
        odometer: data.odometer_reading,
        workshop_name: context.business.business_name,
      }),
    });
  }

  return NextResponse.json({ jobCard }, { status: 201 });
}

export async function PATCH(req: Request) {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "job_cards:update");
  if (permErr) return permErr;

  const body = await req.json();
  const { id, status, technician_observations, assigned_technician_id, customer_approval_status } = body;
  if (!id) return NextResponse.json({ error: "Job card ID required" }, { status: 400 });

  const supabase = await createServerSupabaseClient();
  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (status) updates.status = status;
  if (technician_observations !== undefined) updates.technician_observations = sanitizeText(technician_observations);
  if (assigned_technician_id !== undefined) updates.assigned_technician_id = assigned_technician_id || null;
  if (customer_approval_status) {
    updates.customer_approval_status = customer_approval_status;
    updates.customer_approved_at = new Date().toISOString();
  }
  if (status === "delivered") {
    updates.actual_delivery_at = new Date().toISOString();
  }

  const { data: updated, error } = await supabase
    .from("job_cards")
    .update(updates)
    .eq("id", id)
    .select("*, customers(id, full_name, mobile), vehicles(id, registration_number)")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (status === "completed" && updated?.customers) {
    const cust = Array.isArray(updated.customers) ? updated.customers[0] : updated.customers;
    const veh = Array.isArray(updated.vehicles) ? updated.vehicles[0] : updated.vehicles;
    const { data: tpl } = await supabase
      .from("notification_templates")
      .select("body_template")
      .eq("event_type", "service_completed")
      .eq("channel", "whatsapp")
      .eq("is_active", true)
      .maybeSingle();

    if (cust && tpl) {
      await dispatchCustomerNotification({
        branchId: updated.branch_id,
        customerId: cust.id,
        vehicleId: veh?.id || null,
        eventType: "service_completed",
        channel: "whatsapp",
        recipient: cust.mobile,
        messageBody: renderNotificationTemplate(tpl.body_template, {
          customer_name: cust.full_name,
          job_number: updated.job_number,
          vehicle_reg: veh?.registration_number || "",
          workshop_name: context.business.business_name,
        }),
      });
    }
  }

  return NextResponse.json({ jobCard: updated });
}
