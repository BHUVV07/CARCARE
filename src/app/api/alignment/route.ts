import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext, requirePermission } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { sanitizeText } from "@/lib/security/sanitize";

const readingsSchema = z.object({
  front_left_camber: z.coerce.number(),
  front_right_camber: z.coerce.number(),
  rear_left_camber: z.coerce.number(),
  rear_right_camber: z.coerce.number(),
  front_left_toe: z.coerce.number(),
  front_right_toe: z.coerce.number(),
  rear_left_toe: z.coerce.number(),
  rear_right_toe: z.coerce.number(),
  caster_left: z.coerce.number(),
  caster_right: z.coerce.number(),
  thrust_angle: z.coerce.number(),
});

const alignmentSchema = z.object({
  branch_id: z.string().uuid().optional(),
  vehicle_id: z.string().uuid(),
  customer_id: z.string().uuid(),
  job_card_id: z.string().uuid().optional().nullable(),
  technician_id: z.string().uuid().optional().nullable(),
  odometer_reading: z.coerce.number().int().min(0),
  machine_source: z.enum(["manual", "hunter", "john_bean", "bosch", "generic_api"]).default("manual"),
  machine_raw_payload: z.record(z.unknown()).optional().nullable(),
  before_readings: readingsSchema,
  after_readings: readingsSchema,
  manufacturer_specs: z.object({
    front_camber_min: z.coerce.number().default(-0.8),
    front_camber_max: z.coerce.number().default(0.2),
    rear_camber_min: z.coerce.number().default(-1.5),
    rear_camber_max: z.coerce.number().default(-0.3),
    front_toe_min: z.coerce.number().default(0.0),
    front_toe_max: z.coerce.number().default(0.12),
    rear_toe_min: z.coerce.number().default(0.02),
    rear_toe_max: z.coerce.number().default(0.18),
    caster_min: z.coerce.number().default(3.2),
    caster_max: z.coerce.number().default(5.2),
    thrust_max: z.coerce.number().default(0.08),
  }),
  alignment_status: z.enum(["within_spec", "adjusted_to_spec", "attention_required", "out_of_spec"]),
  technician_observations: z.string().max(600).optional().transform((v) => sanitizeText(v)),
  recommended_followup_date: z.string().optional().nullable(),
  recommended_followup_km: z.coerce.number().int().min(0).optional().nullable(),
  tyre_tread_fl_mm: z.coerce.number().min(0).max(15).optional(),
  tyre_tread_fr_mm: z.coerce.number().min(0).max(15).optional(),
  tyre_tread_rl_mm: z.coerce.number().min(0).max(15).optional(),
  tyre_tread_rr_mm: z.coerce.number().min(0).max(15).optional(),
  tyre_condition_notes: z.string().max(400).optional().transform((v) => sanitizeText(v)),
});

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const branchId = searchParams.get("branchId");
  const vehicleId = searchParams.get("vehicleId");

  const { context, errorResponse } = await getSessionContext(branchId);
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "alignment:read");
  if (permErr) return permErr;

  const supabase = await createServerSupabaseClient();
  let query = supabase
    .from("alignment_records")
    .select(
      `*,
      customers(id, full_name, mobile),
      vehicles(id, registration_number, manufacturer, model, tyre_spec_front),
      employees:technician_id(id, full_name)`
    )
    .order("created_at", { ascending: false });

  if (branchId && branchId !== "all") query = query.eq("branch_id", branchId);
  if (vehicleId) query = query.eq("vehicle_id", vehicleId);

  const { data, error } = await query.limit(150);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ records: data || [] });
}

export async function POST(req: Request) {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "alignment:create");
  if (permErr) return permErr;

  const body = await req.json();
  const parsed = alignmentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid alignment readings" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const branchId = d.branch_id || context.branchId;
  const supabase = await createServerSupabaseClient();

  const { data: record, error } = await supabase
    .from("alignment_records")
    .insert({
      branch_id: branchId,
      vehicle_id: d.vehicle_id,
      customer_id: d.customer_id,
      job_card_id: d.job_card_id || null,
      technician_id: d.technician_id || null,
      odometer_reading: d.odometer_reading,
      machine_source: d.machine_source,
      machine_raw_payload: d.machine_raw_payload || null,
      before_readings: d.before_readings,
      after_readings: d.after_readings,
      manufacturer_specs: d.manufacturer_specs,
      alignment_status: d.alignment_status,
      technician_observations: d.technician_observations,
      recommended_followup_date: d.recommended_followup_date || null,
      recommended_followup_km: d.recommended_followup_km || null,
    })
    .select(
      `*,
      customers(id, full_name, mobile),
      vehicles(id, registration_number, manufacturer, model)`
    )
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (
    d.tyre_tread_fl_mm !== undefined ||
    d.tyre_tread_fr_mm !== undefined ||
    d.tyre_tread_rl_mm !== undefined ||
    d.tyre_tread_rr_mm !== undefined
  ) {
    const minTread = Math.min(
      d.tyre_tread_fl_mm ?? 9,
      d.tyre_tread_fr_mm ?? 9,
      d.tyre_tread_rl_mm ?? 9,
      d.tyre_tread_rr_mm ?? 9
    );
    const recommendation =
      minTread <= 2.0
        ? "Recorded tyre tread depth is at or below 2.0 mm wear indicator; physical tyre replacement advised upon customer verification."
        : minTread <= 3.5
        ? "Tyre tread depth is approaching wear threshold (<=3.5 mm); monitor wear and rotate/inspect at next visit."
        : "Tyre tread depth is healthy based on recorded inspection.";

    await supabase.from("vehicle_inspections").insert({
      branch_id: branchId,
      vehicle_id: d.vehicle_id,
      job_card_id: d.job_card_id || null,
      inspector_id: d.technician_id || null,
      odometer_reading: d.odometer_reading,
      tyre_tread_fl_mm: d.tyre_tread_fl_mm ?? null,
      tyre_tread_fr_mm: d.tyre_tread_fr_mm ?? null,
      tyre_tread_rl_mm: d.tyre_tread_rl_mm ?? null,
      tyre_tread_rr_mm: d.tyre_tread_rr_mm ?? null,
      tyre_condition_notes: d.tyre_condition_notes || null,
      recommendations: recommendation,
    });
  }

  await supabase
    .from("vehicles")
    .update({ current_odometer: d.odometer_reading, updated_at: new Date().toISOString() })
    .eq("id", d.vehicle_id);

  const admin = createAdminSupabaseClient();
  await admin.rpc("evaluate_vehicle_reminders", {
    p_branch_id: branchId,
    p_vehicle_id: d.vehicle_id,
    p_current_odometer: d.odometer_reading,
  });

  return NextResponse.json({ record }, { status: 201 });
}
