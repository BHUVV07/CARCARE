import { NextResponse } from "next/server";
import { getSessionContext, requirePermission } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const period = searchParams.get("period") || "monthly";
  const branchId = searchParams.get("branchId");

  const { context, errorResponse } = await getSessionContext(branchId);
  if (errorResponse || !context) return errorResponse!;

  const permErr = requirePermission(context, "dashboard:read");
  if (permErr) return permErr;

  const supabase = await createServerSupabaseClient();
  const now = new Date();
  const startDate = new Date(now);
  if (period === "daily") {
    startDate.setHours(0, 0, 0, 0);
  } else if (period === "weekly") {
    startDate.setDate(now.getDate() - 7);
  } else if (period === "yearly") {
    startDate.setFullYear(now.getFullYear(), 0, 1);
  } else {
    startDate.setDate(1);
    startDate.setHours(0, 0, 0, 0);
  }

  const startIso = startDate.toISOString();
  const startDay = startIso.slice(0, 10);
  const todayStr = now.toISOString().slice(0, 10);
  const monthStartStr = `${todayStr.slice(0, 7)}-01`;
  const filterBranch = branchId && branchId !== "all" ? branchId : null;

  const { count: totalCustomers } = await supabase
    .from("customers")
    .select("id", { count: "exact", head: true });

  let jcQuery = supabase
    .from("job_cards")
    .select(
      `id, branch_id, job_number, status, priority, created_at, odometer_reading, customer_id,
       customers(full_name, mobile),
       vehicles(registration_number, manufacturer, model),
       job_card_services(service_name, status)`
    )
    .order("created_at", { ascending: false });
  if (filterBranch) jcQuery = jcQuery.eq("branch_id", filterBranch);

  let invQuery = supabase
    .from("invoices")
    .select(
      `id, branch_id, invoice_number, invoice_type, invoice_date, grand_total, amount_paid, balance_due, payment_status, status, customer_id,
       customers(full_name),
       invoice_items(item_type, description, quantity, line_total)`
    )
    .eq("status", "finalized")
    .order("created_at", { ascending: false });
  if (filterBranch) invQuery = invQuery.eq("branch_id", filterBranch);

  let expQuery = supabase
    .from("expenses")
    .select("id, branch_id, amount, expense_date, category");
  if (filterBranch) expQuery = expQuery.eq("branch_id", filterBranch);

  let stockQuery = supabase
    .from("inventory")
    .select("id, quantity_available, branch_id, products(id, name, sku, category, reorder_level, selling_price)");
  if (filterBranch) stockQuery = stockQuery.eq("branch_id", filterBranch);

  let aptQuery = supabase
    .from("appointments")
    .select("id, booking_code, customer_name, customer_phone, vehicle_reg_no, appointment_date, time_slot, status")
    .gte("appointment_date", todayStr)
    .in("status", ["pending", "confirmed", "rescheduled"])
    .order("appointment_date", { ascending: true })
    .limit(8);
  if (filterBranch) aptQuery = aptQuery.eq("branch_id", filterBranch);

  let payQuery = supabase
    .from("payments")
    .select("id, payment_number, amount, payment_method, payment_date, customers(full_name)")
    .order("payment_date", { ascending: false })
    .limit(8);
  if (filterBranch) payQuery = payQuery.eq("branch_id", filterBranch);

  let alignQuery = supabase
    .from("alignment_records")
    .select("id", { count: "exact", head: true })
    .gte("created_at", startIso);
  if (filterBranch) alignQuery = alignQuery.eq("branch_id", filterBranch);

  const [jcRes, invRes, expRes, stockRes, aptRes, payRes, alignRes, branchesRes, dueRemRes] =
    await Promise.all([
      jcQuery.limit(300),
      invQuery.limit(600),
      expQuery.limit(500),
      stockQuery,
      aptQuery,
      payQuery,
      alignQuery,
      supabase.from("branches").select("id, name, code, city").eq("is_active", true),
      supabase.from("maintenance_reminders").select("id", { count: "exact", head: true }).eq("status", "due"),
    ]);

  const allJobs = jcRes.data || [];
  const totalVehiclesServiced = allJobs.filter((j) => j.status !== "cancelled").length;
  const vehiclesServicedToday = allJobs.filter(
    (j) => j.created_at.slice(0, 10) === todayStr && j.status !== "cancelled"
  ).length;
  const todayCustomersSet = new Set(
    allJobs.filter((j) => j.created_at.slice(0, 10) === todayStr).map((j) => j.customer_id)
  );
  const totalVehicleVisits = allJobs.filter(
    (j) => j.created_at >= startIso && j.status !== "cancelled"
  ).length;
  const pendingJobs = allJobs.filter(
    (j) => !["completed", "delivered", "cancelled"].includes(j.status)
  );

  const validInvoices = (invRes.data || []).filter((i) => i.invoice_type !== "credit_note");
  const periodInvoices = validInvoices.filter((i) => i.invoice_date >= startDay);
  const dailyRevenue = validInvoices
    .filter((i) => i.invoice_date === todayStr)
    .reduce((s, i) => s + Number(i.grand_total || 0), 0);
  const monthlyRevenue = validInvoices
    .filter((i) => i.invoice_date >= monthStartStr)
    .reduce((s, i) => s + Number(i.grand_total || 0), 0);

  const totalRevenue = periodInvoices.reduce((acc, i) => acc + Number(i.grand_total || 0), 0);
  const outstandingPayments = validInvoices.reduce((acc, i) => acc + Number(i.balance_due || 0), 0);

  let alignmentsCompleted = 0;
  let balancingCompleted = 0;
  let carWashesCompleted = 0;
  let tyresSold = 0;

  for (const inv of periodInvoices) {
    const items = (inv.invoice_items as Array<{ item_type: string; description: string; quantity: number }>) || [];
    for (const item of items) {
      const desc = (item.description || "").toLowerCase();
      if (item.item_type === "service") {
        if (desc.includes("alignment")) alignmentsCompleted += Number(item.quantity || 1);
        if (desc.includes("balancing")) balancingCompleted += Number(item.quantity || 1);
        if (desc.includes("wash")) carWashesCompleted += Number(item.quantity || 1);
      } else if (item.item_type === "product") {
        if (
          desc.includes("tyre") ||
          desc.includes("mrf") ||
          desc.includes("michelin") ||
          desc.includes("apollo") ||
          desc.includes("bridgestone") ||
          desc.includes("ceat") ||
          desc.includes("yokohama")
        ) {
          tyresSold += Number(item.quantity || 1);
        }
      }
    }
  }
  alignmentsCompleted = Math.max(alignmentsCompleted, alignRes.count || 0);

  const allExpenses = expRes.data || [];
  const periodExpenses = allExpenses.filter((e) => e.expense_date >= startDay);
  const totalExpenses = periodExpenses.reduce((acc, e) => acc + Number(e.amount || 0), 0);
  const grossProfit = totalRevenue - totalExpenses;

  const lowStockProducts = (stockRes.data || [])
    .filter((row) => {
      const prod = Array.isArray(row.products) ? row.products[0] : row.products;
      return prod && row.quantity_available <= prod.reorder_level;
    })
    .map((row) => {
      const prod = Array.isArray(row.products) ? row.products[0] : row.products;
      return {
        id: prod.id,
        name: prod.name,
        sku: prod.sku,
        category: prod.category,
        available: row.quantity_available,
        reorder_level: prod.reorder_level,
      };
    });

  // Branch-wise performance summary
  const branchPerformance = (branchesRes.data || []).map((b) => {
    const bInv = periodInvoices.filter((i) => i.branch_id === b.id);
    const bExp = periodExpenses.filter((e) => e.branch_id === b.id);
    const bJobs = allJobs.filter((j) => j.branch_id === b.id && j.created_at >= startIso);
    const rev = bInv.reduce((s, i) => s + Number(i.grand_total || 0), 0);
    const exp = bExp.reduce((s, e) => s + Number(e.amount || 0), 0);
    return {
      id: b.id,
      name: b.name,
      code: b.code,
      city: b.city,
      jobsCount: bJobs.length,
      revenue: rev,
      expenses: exp,
      profit: rev - exp,
    };
  });

  const revenueTrendMap = new Map<string, { label: string; revenue: number; expenses: number }>();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
    revenueTrendMap.set(key, { label, revenue: 0, expenses: 0 });
  }
  for (const inv of validInvoices) {
    const entry = revenueTrendMap.get(inv.invoice_date);
    if (entry) entry.revenue += Number(inv.grand_total || 0);
  }
  for (const exp of allExpenses) {
    const entry = revenueTrendMap.get(exp.expense_date);
    if (entry) entry.expenses += Number(exp.amount || 0);
  }

  return NextResponse.json({
    period,
    kpis: {
      totalVehiclesServiced,
      vehiclesServicedToday,
      todayCustomers: todayCustomersSet.size,
      totalCustomers: totalCustomers || 0,
      totalVehicleVisits,
      alignmentsCompleted,
      balancingCompleted,
      carWashesCompleted,
      tyresSold,
      dailyRevenue,
      monthlyRevenue,
      totalRevenue,
      totalExpenses,
      grossProfit,
      outstandingPayments,
      lowStockCount: lowStockProducts.length,
      pendingJobsCount: pendingJobs.length,
      dueRemindersCount: dueRemRes.count || 0,
    },
    branchPerformance,
    lowStockProducts: lowStockProducts.slice(0, 8),
    upcomingAppointments: aptRes.data || [],
    pendingJobs: pendingJobs.slice(0, 8),
    recentTransactions: payRes.data || [],
    revenueTrend: Array.from(revenueTrendMap.values()),
  });
}
