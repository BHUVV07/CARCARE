import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { gstinSchema, indianMobileSchema, sanitizeText } from "@/lib/security/sanitize";

const setupOwnerSchema = z.object({
  businessName: z.string().min(2).max(120).transform(sanitizeText),
  workshopType: z.enum([
    "wheel_alignment",
    "tyre_dealership",
    "car_wash",
    "detailing_studio",
    "multi_brand_workshop",
  ]),
  ownerName: z.string().min(2).max(100).transform(sanitizeText),
  email: z.string().email().toLowerCase(),
  password: z.string().min(8).max(72),
  phone: indianMobileSchema,
  city: z.string().min(2).max(60).transform(sanitizeText),
  state: z.string().min(2).max(60).transform(sanitizeText),
  stateCode: z.string().length(2),
  gstin: gstinSchema.optional().default(""),
  isGstRegistered: z.boolean().default(false),
  loadDemoData: z.boolean().default(false),
});

export async function GET() {
  try {
    const admin = createAdminSupabaseClient();
    const [{ count }, { data: business }] = await Promise.all([
      admin.from("users").select("id", { count: "exact", head: true }),
      admin.from("business_profile").select("business_name, tagline, city").eq("id", 1).maybeSingle(),
    ]);
    return NextResponse.json({
      configured: true,
      initialized: (count || 0) > 0,
      business: business || null,
    });
  } catch {
    return NextResponse.json({ configured: false, initialized: false, business: null });
  }
}

export async function POST(req: Request) {
  try {
    const admin = createAdminSupabaseClient();

    // Ensure single-business setup can only run when no users exist yet
    const { count } = await admin.from("users").select("id", { count: "exact", head: true });
    if ((count || 0) > 0) {
      return NextResponse.json(
        { error: "This workshop application is already initialized. Please sign in or ask the Business Owner to create your staff account." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = setupOwnerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid business setup details" },
        { status: 400 }
      );
    }

    const data = parsed.data;

    const { data: authCreated, error: authErr } = await admin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true,
      user_metadata: { full_name: data.ownerName },
    });

    if (authErr || !authCreated.user) {
      return NextResponse.json(
        { error: authErr?.message || "Failed to create owner account" },
        { status: 400 }
      );
    }

    const userId = authCreated.user.id;

    // 1. Update central singleton business_profile
    await admin.from("business_profile").upsert({
      id: 1,
      business_name: data.businessName,
      workshop_type: data.workshopType,
      owner_name: data.ownerName,
      email: data.email,
      phone: data.phone,
      gstin: data.gstin || null,
      is_gst_registered: data.isGstRegistered || Boolean(data.gstin),
      state_code: data.stateCode,
      city: data.city,
      state: data.state,
      updated_at: new Date().toISOString(),
    });

    // 2. Create Headquarters Branch
    const { data: branch, error: brErr } = await admin
      .from("branches")
      .insert({
        name: `${data.city} Main Workshop`,
        code: "HQ",
        phone: data.phone,
        email: data.email,
        city: data.city,
        state: data.state,
        state_code: data.stateCode,
        gstin: data.gstin || null,
        is_headquarters: true,
      })
      .select()
      .single();

    if (brErr || !branch) {
      await admin.auth.admin.deleteUser(userId);
      return NextResponse.json({ error: "Failed to create HQ branch" }, { status: 500 });
    }

    // 3. Create Business Owner User & Employee Record
    await admin.from("users").insert({
      id: userId,
      branch_id: branch.id,
      role_code: "business_owner",
      full_name: data.ownerName,
      email: data.email,
      phone: data.phone,
    });

    await admin.from("employees").insert({
      branch_id: branch.id,
      user_id: userId,
      employee_code: "EMP-001",
      full_name: data.ownerName,
      phone: data.phone,
      email: data.email,
      role_code: "business_owner",
      designation: "Managing Director / Business Owner",
    });

    // 4. Seed Default 14 Services, Templates & Reminder Rules
    await admin.rpc("seed_default_workshop_services");

    // 5. Optional Demo Data
    if (data.loadDemoData) {
      await admin.rpc("seed_demo_workshop_records", {
        p_branch_id: branch.id,
        p_user_id: userId,
      });
    }

    await admin.from("audit_logs").insert({
      branch_id: branch.id,
      actor_user_id: userId,
      actor_email: data.email,
      action: "business.initialized",
      resource_type: "business_profile",
      resource_id: "1",
      new_data: { business_name: data.businessName, city: data.city },
    });

    return NextResponse.json({ success: true, branchId: branch.id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Initialization failed" },
      { status: 500 }
    );
  }
}
