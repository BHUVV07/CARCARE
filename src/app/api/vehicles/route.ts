import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext, requirePermission } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { sanitizeText, vehicleRegSchema } from "@/lib/security/sanitize";

const vehicleSchema = z.object({
  customer_id: z.string().uuid(),
  registration_number: vehicleRegSchema,
  manufacturer: z.string().min(1).max(60).transform(sanitizeText),
  model: z.string().min(1).max(60).transform(sanitizeText),
  variant: z.string().max(60).optional().transform((v) => sanitizeText(v)),
  fuel_type: z.enum(["petrol", "diesel", "cng", "electric", "hybrid"]).default("petrol"),
  manufacturing_year: z.coerce.number().int().min(1970).max(2030).optional(),
  vehicle_category: z
    .enum(["hatchback", "sedan", "suv", "muv", "luxury", "commercial", "two_wheeler"])
    .default("hatchback"),
  current_odometer: z.coerce.number().int().min(0).default(0),
  tyre_spec_front: z.string().max(40).optional().transform((v) => sanitizeText(v)),
  tyre_spec_rear: z.string().max(40).optional().transform((v) => sanitizeText(v)),
  vin: z.string().max(30).optional().transform((v) => sanitizeText(v).toUpperCase()),
  color: z.string().max(40).optional().transform((v) => sanitizeText(v)),
});

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() || "";
  const vehicleId = searchParams.get("id");
  const customerId = searchParams.get("customerId");

  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "vehicles:read");
  if (permErr) return permErr;

  const supabase = await createServerSupabaseClient();

  if (vehicleId) {
    const [vehRes, historyRes, odoRes, invRes, inspRes, alignRes, tyreRes, ownerRes] =
      await Promise.all([
        supabase
          .from("vehicles")
          .select("*, customers(id, full_name, mobile, email)")
          .eq("id", vehicleId)
          .single(),
        supabase
          .from("vehicle_service_history")
          .select("*")
          .eq("vehicle_id", vehicleId)
          .order("service_date", { ascending: false }),
        supabase
          .from("vehicle_odometer_logs")
          .select("*")
          .eq("vehicle_id", vehicleId)
          .order("recorded_at", { ascending: false }),
        supabase
          .from("invoices")
          .select("id, invoice_number, invoice_type, invoice_date, grand_total, payment_status")
          .eq("vehicle_id", vehicleId)
          .order("invoice_date", { ascending: false }),
        supabase
          .from("vehicle_inspections")
          .select("*")
          .eq("vehicle_id", vehicleId)
          .order("created_at", { ascending: false }),
        supabase
          .from("alignment_records")
          .select("*")
          .eq("vehicle_id", vehicleId)
          .order("created_at", { ascending: false }),
        supabase
          .from("tyre_replacement_records")
          .select("*")
          .eq("vehicle_id", vehicleId)
          .order("fitted_at", { ascending: false }),
        supabase
          .from("vehicle_ownership_history")
          .select("*, prev:previous_customer_id(full_name, mobile), next:new_customer_id(full_name, mobile)")
          .eq("vehicle_id", vehicleId)
          .order("transferred_at", { ascending: false }),
      ]);

    if (vehRes.error || !vehRes.data) {
      return NextResponse.json({ error: "Vehicle not found" }, { status: 404 });
    }

    return NextResponse.json({
      vehicle: vehRes.data,
      serviceHistory: historyRes.data || [],
      odometerLogs: odoRes.data || [],
      invoices: invRes.data || [],
      inspections: inspRes.data || [],
      alignmentRecords: alignRes.data || [],
      tyreReplacements: tyreRes.data || [],
      ownershipHistory: ownerRes.data || [],
    });
  }

  let query = supabase
    .from("vehicles")
    .select("*, customers!inner(id, full_name, mobile)")
    .order("created_at", { ascending: false });

  if (customerId) query = query.eq("customer_id", customerId);

  if (q) {
    const cleanReg = q.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const { data: matchingCusts } = await supabase
      .from("customers")
      .select("id")
      .ilike("mobile", `%${q}%`);
    const custIds = (matchingCusts || []).map((c) => c.id);
    if (custIds.length > 0) {
      query = query.or(
        `registration_number.ilike.%${cleanReg || q}%,model.ilike.%${q}%,customer_id.in.(${custIds.join(",")})`
      );
    } else {
      query = query.or(`registration_number.ilike.%${cleanReg || q}%,model.ilike.%${q}%`);
    }
  }

  const { data, error } = await query.limit(200);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ vehicles: data || [] });
}

export async function POST(req: Request) {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "vehicles:create");
  if (permErr) return permErr;

  const body = await req.json();
  const parsed = vehicleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid vehicle data" }, { status: 400 });
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("vehicles")
    .insert(parsed.data)
    .select("*, customers(id, full_name, mobile)")
    .single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json(
        { error: "A vehicle with this registration number is already registered." },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  if (parsed.data.current_odometer > 0) {
    await supabase.from("vehicle_odometer_logs").insert({
      vehicle_id: data.id,
      odometer_reading: parsed.data.current_odometer,
      source: "manual",
    });
  }

  return NextResponse.json({ vehicle: data }, { status: 201 });
}

export async function PATCH(req: Request) {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "vehicles:update");
  if (permErr) return permErr;

  const body = await req.json();
  const { id, transfer_to_customer_id, transfer_notes, ...rest } = body;
  if (!id) return NextResponse.json({ error: "Vehicle ID required" }, { status: 400 });

  const supabase = await createServerSupabaseClient();

  if (transfer_to_customer_id) {
    const { data: existing } = await supabase
      .from("vehicles")
      .select("customer_id, current_odometer")
      .eq("id", id)
      .single();
    if (!existing) return NextResponse.json({ error: "Vehicle not found" }, { status: 404 });

    await supabase.from("vehicle_ownership_history").insert({
      vehicle_id: id,
      previous_customer_id: existing.customer_id,
      new_customer_id: transfer_to_customer_id,
      odometer_at_transfer: existing.current_odometer,
      notes: sanitizeText(transfer_notes || "Ownership transferred"),
    });

    const { data: updated, error } = await supabase
      .from("vehicles")
      .update({ customer_id: transfer_to_customer_id, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ vehicle: updated });
  }

  const parsed = vehicleSchema.partial().safeParse(rest);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid update" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("vehicles")
    .update({ ...parsed.data, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ vehicle: data });
}
