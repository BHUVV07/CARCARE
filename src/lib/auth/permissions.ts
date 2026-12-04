import { createServerSupabaseClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import {
  ALL_PERMISSION_CODES,
  ROLE_PERMISSIONS,
  hasPermission,
  type RoleCode,
  type SessionContext,
} from "./rbac";

export { ALL_PERMISSION_CODES, ROLE_PERMISSIONS, hasPermission };
export type { RoleCode, SessionContext };

export async function getSessionContext(requestedBranchId?: string | null): Promise<{
  context: SessionContext | null;
  errorResponse: NextResponse | null;
}> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      context: null,
      errorResponse: NextResponse.json({ error: "Unauthorized. Please sign in." }, { status: 401 }),
    };
  }

  const [{ data: profile, error: profileError }, { data: businessProfile }] = await Promise.all([
    supabase
      .from("users")
      .select("id, email, full_name, branch_id, role_code, is_active, custom_permissions")
      .eq("id", user.id)
      .single(),
    supabase.from("business_profile").select("*").eq("id", 1).maybeSingle(),
  ]);

  if (profileError || !profile || !profile.is_active) {
    return {
      context: null,
      errorResponse: NextResponse.json(
        { error: "Staff account is disabled or missing. Contact the Business Owner." },
        { status: 403 }
      ),
    };
  }

  let activeBranchId = profile.branch_id || "";
  if (requestedBranchId && requestedBranchId !== "all") {
    const { data: branchCheck } = await supabase
      .from("branches")
      .select("id")
      .eq("id", requestedBranchId)
      .eq("is_active", true)
      .maybeSingle();
    if (branchCheck?.id) {
      activeBranchId = branchCheck.id;
    }
  }

  if (!activeBranchId) {
    const { data: hq } = await supabase
      .from("branches")
      .select("id")
      .eq("is_active", true)
      .order("is_headquarters", { ascending: false })
      .limit(1)
      .maybeSingle();
    activeBranchId = hq?.id || "";
  }

  return {
    context: {
      userId: profile.id,
      email: profile.email,
      fullName: profile.full_name,
      branchId: activeBranchId,
      roleCode: profile.role_code as RoleCode,
      customPermissions: Array.isArray(profile.custom_permissions)
        ? (profile.custom_permissions as string[])
        : [],
      business: businessProfile
        ? {
            business_name: businessProfile.business_name,
            tagline: businessProfile.tagline,
            workshop_type: businessProfile.workshop_type,
            owner_name: businessProfile.owner_name,
            email: businessProfile.email,
            phone: businessProfile.phone,
            gstin: businessProfile.gstin,
            is_gst_registered: Boolean(businessProfile.is_gst_registered),
            state_code: businessProfile.state_code || "27",
            address: businessProfile.address,
            city: businessProfile.city,
            state: businessProfile.state,
            logo_url: businessProfile.logo_url,
            upi_id: businessProfile.upi_id,
            upi_name: businessProfile.upi_name,
            accepted_payment_methods: Array.isArray(businessProfile.accepted_payment_methods)
              ? businessProfile.accepted_payment_methods
              : ["cash", "upi", "card", "bank_transfer"],
            invoice_prefix: businessProfile.invoice_prefix || "INV",
            non_gst_prefix: businessProfile.non_gst_prefix || "RCPT",
          }
        : {
            business_name: "Automotive Workshop",
            tagline: "Wheel Alignment, Tyres & Service",
            workshop_type: "multi_brand_workshop",
            owner_name: "Owner",
            email: profile.email,
            phone: "",
            gstin: null,
            is_gst_registered: false,
            state_code: "27",
            address: null,
            city: null,
            state: null,
            logo_url: null,
            upi_id: null,
            upi_name: null,
            accepted_payment_methods: ["cash", "upi", "card", "bank_transfer"],
            invoice_prefix: "INV",
            non_gst_prefix: "RCPT",
          },
    },
    errorResponse: null,
  };
}

export function requirePermission(ctx: SessionContext, permission: string): NextResponse | null {
  if (!hasPermission(ctx.roleCode, permission, ctx.customPermissions)) {
    return NextResponse.json(
      { error: `Forbidden: Missing permission '${permission}' for role '${ctx.roleCode}'.` },
      { status: 403 }
    );
  }
  return null;
}
