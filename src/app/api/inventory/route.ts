import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext, requirePermission } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { sanitizeText } from "@/lib/security/sanitize";

const productSchema = z.object({
  category: z.enum([
    "car_tyres",
    "alloy_wheels",
    "spare_parts",
    "car_accessories",
    "lubricants",
    "cleaning_materials",
    "car_care_products",
    "workshop_consumables",
  ]),
  name: z.string().min(2).max(150).transform(sanitizeText),
  sku: z.string().min(2).max(50).transform((s) => sanitizeText(s).toUpperCase()),
  barcode: z.string().max(64).optional().transform((v) => sanitizeText(v)),
  hsn_code: z.string().max(16).default("40111010"),
  unit: z.string().max(16).default("PCS"),
  purchase_price: z.coerce.number().min(0),
  selling_price: z.coerce.number().min(0),
  gst_rate: z.coerce.number().min(0).max(28).default(28),
  reorder_level: z.coerce.number().int().min(0).default(4),
  warranty_months: z.coerce.number().int().min(0).default(0),
  warranty_terms: z.string().max(300).optional().transform((v) => sanitizeText(v)),
  supplier_id: z.string().uuid().optional().nullable(),
  initial_qty: z.coerce.number().int().min(0).default(0),
  bin_location: z.string().max(40).optional().transform((v) => sanitizeText(v)),
  is_tyre: z.boolean().default(false),
  tyre: z
    .object({
      brand: z.string().min(1),
      model: z.string().min(1),
      width: z.coerce.number().int().min(100),
      aspect_ratio: z.coerce.number().int().min(20),
      rim_diameter: z.coerce.number().int().min(10),
      tyre_type: z
        .enum(["tubeless", "tube_type", "run_flat", "all_terrain", "mud_terrain"])
        .default("tubeless"),
      load_index: z.string().optional(),
      speed_rating: z.string().optional(),
      manufacturing_date: z.string().optional(),
      batch_number: z.string().optional(),
    })
    .optional(),
});

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const branchId = searchParams.get("branchId");
  const barcode = searchParams.get("barcode")?.trim();
  const category = searchParams.get("category");

  const { context, errorResponse } = await getSessionContext(branchId);
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "inventory:read");
  if (permErr) return permErr;

  const supabase = await createServerSupabaseClient();

  let prodQuery = supabase
    .from("products")
    .select(
      `*,
      tyres(*),
      suppliers(id, name),
      inventory(id, branch_id, quantity_available, quantity_damaged, bin_location, last_verified_at)`
    )
    .order("created_at", { ascending: false });

  if (barcode) {
    prodQuery = prodQuery.or(`barcode.eq.${barcode},sku.eq.${barcode.toUpperCase()}`);
  }
  if (category && category !== "all") {
    prodQuery = prodQuery.eq("category", category);
  }

  const [prodRes, moveRes, transferRes] = await Promise.all([
    prodQuery.limit(250),
    supabase
      .from("stock_movements")
      .select("*, products(name, sku), branches(name, code)")
      .order("created_at", { ascending: false })
      .limit(60),
    supabase
      .from("stock_transfers")
      .select(
        `*,
        from_branch:from_branch_id(name, code),
        to_branch:to_branch_id(name, code),
        stock_transfer_items(*, products(name, sku))`
      )
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  const activeBranch = branchId && branchId !== "all" ? branchId : context.branchId;
  const products = (prodRes.data || []).map((p) => {
    const invRows =
      (p.inventory as Array<{
        branch_id: string;
        quantity_available: number;
        quantity_damaged: number;
        bin_location: string | null;
        last_verified_at: string | null;
      }>) || [];
    const branchInv =
      branchId === "all"
        ? {
            quantity_available: invRows.reduce((s, r) => s + r.quantity_available, 0),
            quantity_damaged: invRows.reduce((s, r) => s + r.quantity_damaged, 0),
            bin_location: invRows[0]?.bin_location || null,
            last_verified_at: invRows[0]?.last_verified_at || null,
          }
        : invRows.find((r) => r.branch_id === activeBranch) || {
            quantity_available: 0,
            quantity_damaged: 0,
            bin_location: null,
            last_verified_at: null,
          };

    return {
      ...p,
      available_qty: branchInv.quantity_available,
      damaged_qty: branchInv.quantity_damaged,
      bin_location: branchInv.bin_location,
      last_verified_at: branchInv.last_verified_at,
    };
  });

  const totalValuationCost = products.reduce(
    (sum, p) => sum + p.available_qty * Number(p.purchase_price || 0),
    0
  );
  const totalValuationRetail = products.reduce(
    (sum, p) => sum + p.available_qty * Number(p.selling_price || 0),
    0
  );

  return NextResponse.json({
    products,
    movements: moveRes.data || [],
    transfers: transferRes.data || [],
    valuation: {
      cost: totalValuationCost,
      retail: totalValuationRetail,
      totalUnits: products.reduce((sum, p) => sum + p.available_qty, 0),
      lowStockCount: products.filter((p) => p.available_qty <= p.reorder_level).length,
    },
  });
}

export async function POST(req: Request) {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "inventory:create");
  if (permErr) return permErr;

  const body = await req.json();

  if (body.action === "create_transfer") {
    const { from_branch_id, to_branch_id, items, notes } = body;
    if (!from_branch_id || !to_branch_id || from_branch_id === to_branch_id || !items?.length) {
      return NextResponse.json({ error: "Invalid branch transfer details" }, { status: 400 });
    }
    const admin = createAdminSupabaseClient();
    const { data: transferNum } = await admin.rpc("next_document_number", {
      p_branch_id: from_branch_id,
      p_doc_type: "transfer",
      p_prefix: "TRF",
    });

    const supabase = await createServerSupabaseClient();
    const { data: transfer, error } = await supabase
      .from("stock_transfers")
      .insert({
        from_branch_id,
        to_branch_id,
        transfer_number: transferNum,
        status: "in_transit",
        notes: sanitizeText(notes),
        created_by: context.userId,
      })
      .select()
      .single();

    if (error || !transfer) {
      return NextResponse.json({ error: error?.message || "Failed to create transfer" }, { status: 500 });
    }

    await supabase.from("stock_transfer_items").insert(
      items.map((it: { product_id: string; quantity: number }) => ({
        transfer_id: transfer.id,
        product_id: it.product_id,
        quantity: it.quantity,
      }))
    );

    return NextResponse.json({ transfer }, { status: 201 });
  }

  const parsed = productSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid product details" },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const supabase = await createServerSupabaseClient();

  const { data: product, error } = await supabase
    .from("products")
    .insert({
      supplier_id: d.supplier_id || null,
      category: d.category,
      name: d.name,
      sku: d.sku,
      barcode: d.barcode || null,
      hsn_code: d.hsn_code,
      unit: d.unit,
      purchase_price: d.purchase_price,
      selling_price: d.selling_price,
      gst_rate: d.gst_rate,
      reorder_level: d.reorder_level,
      warranty_months: d.warranty_months,
      warranty_terms: d.warranty_terms || null,
      is_tyre: d.is_tyre || d.category === "car_tyres",
    })
    .select()
    .single();

  if (error || !product) {
    return NextResponse.json({ error: error?.message || "Failed to add product" }, { status: 500 });
  }

  if ((d.is_tyre || d.category === "car_tyres") && d.tyre) {
    await supabase.from("tyres").insert({ product_id: product.id, ...d.tyre });
  }

  const branchId = body.branch_id || context.branchId;
  if (d.initial_qty > 0 && branchId) {
    const admin = createAdminSupabaseClient();
    await admin.rpc("adjust_stock_atomic", {
      p_branch_id: branchId,
      p_product_id: product.id,
      p_quantity_delta: d.initial_qty,
      p_movement_type: "purchase_in",
      p_unit_cost: d.purchase_price,
      p_notes: "Initial opening stock",
      p_performed_by: context.userId,
    });
  } else if (branchId) {
    await supabase.from("inventory").insert({
      branch_id: branchId,
      product_id: product.id,
      quantity_available: 0,
      bin_location: d.bin_location || null,
    });
  }

  return NextResponse.json({ product }, { status: 201 });
}

export async function PATCH(req: Request) {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "inventory:update");
  if (permErr) return permErr;

  const body = await req.json();
  const admin = createAdminSupabaseClient();

  if (body.action === "complete_transfer") {
    const { error } = await admin.rpc("complete_stock_transfer_atomic", {
      p_transfer_id: body.transfer_id,
      p_received_by: context.userId,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ success: true });
  }

  if (body.action === "adjust_stock") {
    const branchId = body.branch_id || context.branchId;
    const { data: newQty, error } = await admin.rpc("adjust_stock_atomic", {
      p_branch_id: branchId,
      p_product_id: body.product_id,
      p_quantity_delta: Number(body.quantity_delta),
      p_movement_type: body.movement_type || "adjustment",
      p_unit_cost: Number(body.unit_cost || 0),
      p_notes: sanitizeText(body.notes || "Manual stock adjustment"),
      p_performed_by: context.userId,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ quantity_available: newQty });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
