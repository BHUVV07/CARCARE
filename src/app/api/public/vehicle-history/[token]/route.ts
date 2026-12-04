import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { checkRateLimit } from "@/lib/security/rate-limit";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const ip = req.headers.get("x-forwarded-for") || "local";
  if (!checkRateLimit(`vehicle-history:${ip}`, 30, 60_000).allowed) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  const admin = createAdminSupabaseClient();
  const [{ data: vehicle, error }, { data: business }] = await Promise.all([
    admin
      .from("vehicles")
      .select(
        `id, registration_number, manufacturer, model, variant, fuel_type,
         manufacturing_year, vehicle_category, current_odometer, tyre_spec_front, tyre_spec_rear,
         last_service_date`
      )
      .eq("share_token", token)
      .single(),
    admin.from("business_profile").select("business_name, city, phone").eq("id", 1).single(),
  ]);

  if (error || !vehicle) {
    return NextResponse.json({ error: "Vehicle history link not found" }, { status: 404 });
  }

  const [historyRes, alignRes, tyreRes, odoRes, inspRes] = await Promise.all([
    admin
      .from("vehicle_service_history")
      .select("id, service_date, odometer_reading, services_summary, parts_summary, recommendations, total_amount")
      .eq("vehicle_id", vehicle.id)
      .order("service_date", { ascending: false }),
    admin
      .from("alignment_records")
      .select("id, created_at, odometer_reading, alignment_status, before_readings, after_readings, technician_observations, recommended_followup_date")
      .eq("vehicle_id", vehicle.id)
      .order("created_at", { ascending: false }),
    admin
      .from("tyre_replacement_records")
      .select("id, fitted_at, position, new_tyre_brand, new_tyre_size, dot_batch, odometer_at_fitment, warranty_months, warranty_expiry")
      .eq("vehicle_id", vehicle.id)
      .order("fitted_at", { ascending: false }),
    admin
      .from("vehicle_odometer_logs")
      .select("odometer_reading, recorded_at, source")
      .eq("vehicle_id", vehicle.id)
      .order("recorded_at", { ascending: false })
      .limit(20),
    admin
      .from("vehicle_inspections")
      .select("created_at, odometer_reading, tyre_tread_fl_mm, tyre_tread_fr_mm, tyre_tread_rl_mm, tyre_tread_rr_mm, battery_health, brake_pad_status, recommendations")
      .eq("vehicle_id", vehicle.id)
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  return NextResponse.json({
    vehicle: { ...vehicle, business },
    serviceHistory: historyRes.data || [],
    alignmentRecords: alignRes.data || [],
    tyreReplacements: tyreRes.data || [],
    odometerLogs: odoRes.data || [],
    inspections: inspRes.data || [],
  });
}
