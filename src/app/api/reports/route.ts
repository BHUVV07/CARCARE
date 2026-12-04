import { NextResponse } from "next/server";
import { getSessionContext, requirePermission } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const reportType = searchParams.get("type") || "daily_sales";
  const branchId = searchParams.get("branchId");
  const fromDate =
    searchParams.get("from") ||
    new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10);
  const toDate = searchParams.get("to") || new Date().toISOString().slice(0, 10);

  const { context, errorResponse } = await getSessionContext(branchId);
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "reports:read");
  if (permErr) return permErr;

  const supabase = await createServerSupabaseClient();
  const filterBranch = branchId && branchId !== "all" ? branchId : null;

  const [invRes, itemsRes, expRes, poRes, custRes, prodRes, empRes, brRes] = await Promise.all([
    (() => {
      let q = supabase
        .from("invoices")
        .select("*, customers(full_name, mobile), branches(name, code)")
        .eq("status", "finalized")
        .gte("invoice_date", fromDate)
        .lte("invoice_date", toDate)
        .order("invoice_date", { ascending: false });
      if (filterBranch) q = q.eq("branch_id", filterBranch);
      return q;
    })(),
    supabase
      .from("invoice_items")
      .select("*, invoices!inner(invoice_date, branch_id, status)")
      .eq("invoices.status", "finalized")
      .gte("invoices.invoice_date", fromDate)
      .lte("invoices.invoice_date", toDate),
    (() => {
      let q = supabase
        .from("expenses")
        .select("*")
        .gte("expense_date", fromDate)
        .lte("expense_date", toDate);
      if (filterBranch) q = q.eq("branch_id", filterBranch);
      return q;
    })(),
    supabase
      .from("purchase_orders")
      .select("*, suppliers(name)")
      .gte("order_date", fromDate)
      .lte("order_date", toDate),
    supabase
      .from("customers")
      .select("id, full_name, mobile, visit_count, outstanding_balance, loyalty_points, last_visit_at")
      .order("visit_count", { ascending: false }),
    supabase
      .from("products")
      .select("id, name, sku, category, purchase_price, selling_price, reorder_level, inventory(quantity_available, branch_id)"),
    supabase.from("employees").select("id, full_name, role_code, designation"),
    supabase.from("branches").select("id, name, code"),
  ]);

  const invoices = invRes.data || [];
  const items = itemsRes.data || [];
  const expenses = expRes.data || [];
  const pos = poRes.data || [];
  const customers = custRes.data || [];
  const products = prodRes.data || [];
  const employees = empRes.data || [];
  const branches = brRes.data || [];

  let rows: Array<Record<string, unknown>> = [];

  switch (reportType) {
    case "gst":
      rows = invoices
        .filter((i) => i.invoice_type === "gst_tax_invoice")
        .map((i) => ({
          "Invoice No": i.invoice_number,
          Date: i.invoice_date,
          Customer: i.customers?.full_name || "-",
          "Customer GSTIN": i.customer_gstin || "B2C",
          "Taxable (₹)": Number(i.taxable_value),
          "CGST (₹)": Number(i.cgst_total),
          "SGST (₹)": Number(i.sgst_total),
          "IGST (₹)": Number(i.igst_total),
          "Grand Total (₹)": Number(i.grand_total),
        }));
      break;

    case "service_revenue": {
      const map = new Map<string, { qty: number; revenue: number }>();
      for (const it of items.filter((x) => x.item_type === "service")) {
        const prev = map.get(it.description) || { qty: 0, revenue: 0 };
        prev.qty += Number(it.quantity);
        prev.revenue += Number(it.line_total);
        map.set(it.description, prev);
      }
      rows = Array.from(map.entries()).map(([Service, v]) => ({
        Service,
        "Count Billed": v.qty,
        "Total Revenue (₹)": Math.round(v.revenue * 100) / 100,
      }));
      break;
    }

    case "tyre_sales":
      rows = items
        .filter((x) => x.item_type === "product")
        .map((x) => ({
          "Product / Tyre": x.description,
          HSN: x.hsn_sac_code,
          Qty: Number(x.quantity),
          "Taxable (₹)": Number(x.taxable_amount),
          "Total (₹)": Number(x.line_total),
        }));
      break;

    case "inventory":
      rows = products.map((p) => {
        const qty = ((p.inventory as Array<{ quantity_available: number }>) || []).reduce(
          (s, r) => s + r.quantity_available,
          0
        );
        return {
          SKU: p.sku,
          Product: p.name,
          Category: p.category,
          "Available Qty": qty,
          "Reorder Level": p.reorder_level,
          "Cost Value (₹)": qty * Number(p.purchase_price),
          "Retail Value (₹)": qty * Number(p.selling_price),
        };
      });
      break;

    case "purchases":
      rows = pos.map((p) => ({
        "PO Number": p.po_number,
        Date: p.order_date,
        Supplier: p.suppliers?.name || "-",
        Status: p.status,
        "GST (₹)": Number(p.gst_amount),
        "Total (₹)": Number(p.total_amount),
      }));
      break;

    case "expenses":
      rows = expenses.map((e) => ({
        Date: e.expense_date,
        Category: e.category,
        Title: e.title,
        Vendor: e.vendor_name || "-",
        Method: e.payment_method,
        "Amount (₹)": Number(e.amount),
      }));
      break;

    case "profit_loss": {
      const totalRev = invoices
        .filter((i) => i.invoice_type !== "credit_note")
        .reduce((s, i) => s + Number(i.grand_total), 0);
      const totalExp = expenses.reduce((s, e) => s + Number(e.amount), 0);
      rows = [
        { Line: "Gross Billed Revenue", "Amount (₹)": totalRev },
        { Line: "Total Operating Expenses", "Amount (₹)": totalExp },
        { Line: "Net Operating Profit / Loss", "Amount (₹)": totalRev - totalExp },
      ];
      break;
    }

    case "customer_retention":
      rows = customers.map((c) => ({
        Customer: c.full_name,
        Mobile: c.mobile,
        Visits: c.visit_count,
        "Loyalty Points": c.loyalty_points,
        "Last Visit": c.last_visit_at ? c.last_visit_at.slice(0, 10) : "-",
      }));
      break;

    case "outstanding":
      rows = customers
        .filter((c) => Number(c.outstanding_balance) > 0)
        .map((c) => ({
          Customer: c.full_name,
          Mobile: c.mobile,
          "Outstanding Balance (₹)": Number(c.outstanding_balance),
        }));
      break;

    case "employee_performance": {
      const { data: jobs } = await supabase
        .from("job_cards")
        .select("assigned_technician_id, status, estimated_total");
      rows = employees.map((emp) => {
        const empJobs = (jobs || []).filter((j) => j.assigned_technician_id === emp.id);
        const completed = empJobs.filter((j) => ["completed", "delivered"].includes(j.status));
        return {
          Employee: emp.full_name,
          Role: emp.role_code,
          "Jobs Assigned": empJobs.length,
          "Jobs Completed": completed.length,
          "Estimated Job Value (₹)": completed.reduce((s, j) => s + Number(j.estimated_total), 0),
        };
      });
      break;
    }

    case "branch_comparison":
      rows = branches.map((b) => {
        const bInv = invoices.filter((i) => i.branch_id === b.id && i.invoice_type !== "credit_note");
        const bExp = expenses.filter((e) => e.branch_id === b.id);
        const rev = bInv.reduce((s, i) => s + Number(i.grand_total), 0);
        const exp = bExp.reduce((s, e) => s + Number(e.amount), 0);
        return {
          Branch: `${b.name} (${b.code})`,
          "Invoices Count": bInv.length,
          "Revenue (₹)": rev,
          "Expenses (₹)": exp,
          "Net (₹)": rev - exp,
        };
      });
      break;

    case "monthly_revenue":
    case "yearly_revenue": {
      const grp = new Map<string, { count: number; total: number }>();
      for (const inv of invoices.filter((i) => i.invoice_type !== "credit_note")) {
        const key = reportType === "yearly_revenue" ? inv.invoice_date.slice(0, 4) : inv.invoice_date.slice(0, 7);
        const prev = grp.get(key) || { count: 0, total: 0 };
        prev.count += 1;
        prev.total += Number(inv.grand_total);
        grp.set(key, prev);
      }
      rows = Array.from(grp.entries()).map(([Period, v]) => ({
        Period,
        Invoices: v.count,
        "Revenue (₹)": v.total,
      }));
      break;
    }

    case "daily_sales":
    default:
      rows = invoices.map((i) => ({
        "Invoice No": i.invoice_number,
        Date: i.invoice_date,
        Type: i.invoice_type,
        Customer: i.customers?.full_name || "-",
        "Total (₹)": Number(i.grand_total),
        "Paid (₹)": Number(i.amount_paid),
        "Due (₹)": Number(i.balance_due),
        Status: i.payment_status,
      }));
      break;
  }

  return NextResponse.json({ reportType, fromDate, toDate, rows });
}
