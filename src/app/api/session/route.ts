import { NextResponse } from "next/server";
import { getSessionContext } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const branchId = searchParams.get("branchId");
  const { context, errorResponse } = await getSessionContext(branchId);
  if (errorResponse || !context) return errorResponse!;

  const supabase = await createServerSupabaseClient();
  const { data: branches } = await supabase
    .from("branches")
    .select("id, name, code, city, state_code, is_headquarters, is_active")
    .eq("is_active", true)
    .order("is_headquarters", { ascending: false });

  return NextResponse.json({
    context,
    branches: branches || [],
  });
}
