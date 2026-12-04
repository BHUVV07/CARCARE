import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext, requirePermission } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { sanitizeText } from "@/lib/security/sanitize";

const serviceSchema = z.object({
  category_id: z.string().uuid().optional().nullable(),
  name: z.string().min(2).max(120).transform(sanitizeText),
  code: z.string().min(2).max(30).transform((s) => sanitizeText(s).toUpperCase()),
  sac_code: z.string().max(12).default("998729"),
  description: z.string().max(400).optional().transform((v) => sanitizeText(v)),
  base_price: z.coerce.number().min(0),
  gst_rate: z.coerce.number().min(0).max(28).default(18),
  estimated_duration_mins: z.coerce.number().int().min(5).default(45),
  is_package: z.boolean().default(false),
  default_discount_pct: z.coerce.number().min(0).max(100).default(0),
  is_active: z.boolean().default(true),
});

export async function GET() {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "services:read");
  if (permErr) return permErr;

  const supabase = await createServerSupabaseClient();
  const [servicesRes, categoriesRes, invoiceItemsRes] = await Promise.all([
    supabase.from("services").select("*, service_categories(id, name, slug)").order("name"),
    supabase.from("service_categories").select("*").order("sort_order"),
    supabase.from("invoice_items").select("service_id, quantity, line_total").eq("item_type", "service"),
  ]);

  const revenueByService = new Map<string, { count: number; revenue: number }>();
  for (const row of invoiceItemsRes.data || []) {
    if (!row.service_id) continue;
    const prev = revenueByService.get(row.service_id) || { count: 0, revenue: 0 };
    prev.count += Number(row.quantity || 1);
    prev.revenue += Number(row.line_total || 0);
    revenueByService.set(row.service_id, prev);
  }

  const services = (servicesRes.data || []).map((s) => ({
    ...s,
    revenue_stats: revenueByService.get(s.id) || { count: 0, revenue: 0 },
  }));

  return NextResponse.json({
    services,
    categories: categoriesRes.data || [],
  });
}

export async function POST(req: Request) {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "services:create");
  if (permErr) return permErr;

  const body = await req.json();
  const parsed = serviceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid service" }, { status: 400 });
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("services")
    .insert(parsed.data)
    .select("*, service_categories(id, name, slug)")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ service: data }, { status: 201 });
}

export async function PATCH(req: Request) {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "services:update");
  if (permErr) return permErr;

  const body = await req.json();
  const { id, ...rest } = body;
  if (!id) return NextResponse.json({ error: "Service ID required" }, { status: 400 });

  const parsed = serviceSchema.partial().safeParse(rest);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid update" }, { status: 400 });
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("services")
    .update({ ...parsed.data, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("*, service_categories(id, name, slug)")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ service: data });
}
