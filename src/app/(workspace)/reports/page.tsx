"use client";

import React, { useEffect, useState, useCallback } from "react";
import { BarChart3, FileSpreadsheet, FileDown, FileText } from "lucide-react";
import { useWorkspace } from "@/components/layout/app-shell";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { exportRowsToCSV, exportRowsToExcel, exportReportToPDF } from "@/lib/export/reports";

const REPORT_TYPES = [
  { value: "daily_sales", label: "Daily Sales Report" },
  { value: "monthly_revenue", label: "Monthly Revenue Report" },
  { value: "yearly_revenue", label: "Yearly Revenue Report" },
  { value: "gst", label: "GST Tax Summary (CGST/SGST/IGST)" },
  { value: "service_revenue", label: "Service-wise Revenue" },
  { value: "tyre_sales", label: "Tyre & Product Sales" },
  { value: "inventory", label: "Inventory Valuation Report" },
  { value: "purchases", label: "Purchase Order Report" },
  { value: "expenses", label: "Expense Report" },
  { value: "profit_loss", label: "Profit & Loss Statement" },
  { value: "customer_retention", label: "Customer Retention & Visits" },
  { value: "outstanding", label: "Outstanding Payments Report" },
  { value: "employee_performance", label: "Employee Performance Report" },
  { value: "branch_comparison", label: "Multi-Branch Comparison" },
];

export default function ReportsPage() {
  const { selectedBranchId, session } = useWorkspace();
  const [reportType, setReportType] = useState("daily_sales");
  const [fromDate, setFromDate] = useState(
    new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10)
  );
  const [toDate, setToDate] = useState(new Date().toISOString().slice(0, 10));
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(false);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ type: reportType, from: fromDate, to: toDate });
      if (selectedBranchId) qs.set("branchId", selectedBranchId);
      const res = await fetch(`/api/reports?${qs.toString()}`);
      if (res.ok) setRows((await res.json()).rows || []);
    } finally {
      setLoading(false);
    }
  }, [reportType, fromDate, toDate, selectedBranchId]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
  const activeLabel = REPORT_TYPES.find((r) => r.value === reportType)?.label || reportType;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Reports & Business Analytics</h1>
          <p className="text-xs text-muted-foreground">
            Export GST, Sales, P&L, Inventory, Employee & Branch Comparison reports in CSV, Excel, or PDF
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={rows.length === 0}
            onClick={() => exportRowsToCSV(`torquegrid-${reportType}`, rows)}
          >
            <FileText className="h-4 w-4" /> Export CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={rows.length === 0}
            onClick={() => exportRowsToExcel(`torquegrid-${reportType}`, activeLabel, rows)}
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-500" /> Export Excel
          </Button>
          <Button
            size="sm"
            disabled={rows.length === 0}
            onClick={() =>
              exportReportToPDF({
                filename: `torquegrid-${reportType}`,
                title: `${session?.business.business_name || "TorqueGrid"} — ${activeLabel}`,
                subtitle: `Period: ${fromDate} to ${toDate}`,
                columns,
                rows: rows.map((r) => columns.map((c) => String(r[c] ?? ""))),
              })
            }
          >
            <FileDown className="h-4 w-4" /> Export PDF
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-4">
          <div className="flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-primary" /> {activeLabel}
              </CardTitle>
              <CardDescription>{rows.length} record(s) matched</CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Select value={reportType} onValueChange={setReportType}>
                <SelectTrigger className="w-[260px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {REPORT_TYPES.map((r) => (
                    <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input type="date" className="w-[150px]" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
              <Input type="date" className="w-[150px]" value={toDate} onChange={(e) => setToDate(e.target.value)} />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                {columns.map((col) => (
                  <TableHead key={col}>{col}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={Math.max(columns.length, 1)} className="text-center py-8 text-muted-foreground">
                    Generating report...
                  </TableCell>
                </TableRow>
              ) : rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={Math.max(columns.length, 1)} className="text-center py-8 text-muted-foreground">
                    No records found for this date range.
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((r, idx) => (
                  <TableRow key={idx}>
                    {columns.map((col) => (
                      <TableCell key={col} className="text-xs font-mono">
                        {String(r[col] ?? "-")}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
