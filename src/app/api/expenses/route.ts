import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionContext, requirePermission } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { sanitizeText } from "@/lib/security/sanitize";

const expenseSchema = z.object({
  branch_id: z.string().uuid().optional(),
  category: z.enum([
    "shop_rent",
    "electricity",
    "employee_salaries",
    "equipment_maintenance",
    "cleaning_expenses",
    "transportation",
    "marketing_expenses",
    "miscellaneous",
  ]),
  title: z.string().min(2).max(150).transform(sanitizeText),
  vendor_name: z.string().max(120).optional().transform((v) => sanitizeText(v)),
  amount: z.coerce.number().positive(),
  gst_amount: z.coerce.number().min(0).default(0),
  payment_method: z.enum(["cash", "upi", "card", "bank_transfer"]).default("cash"),
  expense_date: z.string(),
  reference_no: z.string().max(80).optional().transform((v) => sanitizeText(v)),
  notes: z.string().max(400).optional().transform((v) => sanitizeText(v)),
});

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const branchId = searchParams.get("branchId");
  const month = searchParams.get("month") || new Date().toISOString().slice(0, 7);

  const { context, errorResponse } = await getSessionContext(branchId);
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "expenses:read");
  if (permErr) return permErr;

  const supabase = await createServerSupabaseClient();
  const monthStart = `${month}-01`;

  let expQuery = supabase
    .from("expenses")
    .select("*")
    .order("expense_date", { ascending: false });

  let invQuery = supabase
    .from("invoices")
    .select("grand_total, taxable_value, cgst_total, sgst_total, igst_total")
    .eq("status", "finalized")
    .neq("invoice_type", "credit_note")
    .gte("invoice_date", monthStart);

  if (branchId && branchId !== "all") {
    expQuery = expQuery.eq("branch_id", branchId);
    invQuery = invQuery.eq("branch_id", branchId);
  }

  const [expRes, invRes] = await Promise.all([expQuery.limit(200), invQuery]);

  const allExpenses = expRes.data || [];
  const monthExpenses = allExpenses.filter((e) => e.expense_date.startsWith(month));
  const totalMonthExpense = monthExpenses.reduce((s, e) => s + Number(e.amount), 0);
  const totalMonthRevenue = (invRes.data || []).reduce((s, i) => s + Number(i.grand_total), 0);

  return NextResponse.json({
    expenses: allExpenses,
    summary: {
      month,
      monthRevenue: totalMonthRevenue,
      monthExpenses: totalMonthExpense,
      netProfit: totalMonthRevenue - totalMonthExpense,
    },
  });
}

export async function POST(req: Request) {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "expenses:create");
  if (permErr) return permErr;

  const body = await req.json();
  const parsed = expenseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || "Invalid expense" }, { status: 400 });
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase
    .from("expenses")
    .insert({
      branch_id: parsed.data.branch_id || context.branchId,
      ...parsed.data,
      recorded_by: context.userId,
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ expense: data }, { status: 201 });
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Expense ID required" }, { status: 400 });

  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "expenses:delete");
  if (permErr) return permErr;

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.from("expenses").delete().eq("id", id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}
