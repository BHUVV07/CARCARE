import { NextResponse } from "next/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { checkRateLimit } from "@/lib/security/rate-limit";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const ip = req.headers.get("x-forwarded-for") || "local";
  if (!checkRateLimit(`align-report:${ip}`, 30, 60_000).allowed) {
    return NextResponse.json({ error: "Rate limit exceeded" }, { status: 429 });
  }

  const admin = createAdminSupabaseClient();
  const [{ data, error }, { data: business }] = await Promise.all([
    admin
      .from("alignment_records")
      .select(
        `*,
        customers(full_name, mobile),
        vehicles(registration_number, manufacturer, model, variant, tyre_spec_front),
        employees:technician_id(full_name)`
      )
      .eq("share_token", token)
      .single(),
    admin.from("business_profile").select("business_name, city, phone, address").eq("id", 1).single(),
  ]);

  if (error || !data) {
    return NextResponse.json({ error: "Alignment report not found" }, { status: 404 });
  }

  return NextResponse.json({ record: { ...data, business } });
}
