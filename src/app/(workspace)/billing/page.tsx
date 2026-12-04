"use client";

import React, { useEffect, useState, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import {
  ReceiptIndianRupee,
  Plus,
  Printer,
  FileDown,
  MessageCircle,
  Ban,
  IndianRupee,
  Calculator,
  Loader2,
  Trash2,
} from "lucide-react";
import { useWorkspace } from "@/components/layout/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { INDIAN_STATE_CODES, formatINR, formatDisplayRegNumber } from "@/lib/utils";
import { computeIndianInvoiceTotals, buildUpiPaymentUri, type InvoiceLineInput } from "@/lib/billing/gst";
import { generateInvoicePDF } from "@/lib/export/reports";

interface InvoiceRow {
  id: string;
  invoice_number: string;
  invoice_type: "gst_tax_invoice" | "non_gst_receipt" | "credit_note" | "debit_note";
  invoice_date: string;
  business_gstin: string | null;
  customer_gstin: string | null;
  is_interstate: boolean;
  taxable_value: number;
  cgst_total: number;
  sgst_total: number;
  igst_total: number;
  round_off: number;
  grand_total: number;
  amount_paid: number;
  balance_due: number;
  payment_status: string;
  status: string;
  customers: { id: string; full_name: string; mobile: string; gstin: string | null; address: string | null } | null;
  vehicles: { id: string; registration_number: string; manufacturer: string; model: string } | null;
  invoice_items: Array<{
    description: string;
    hsn_sac_code: string;
    quantity: number;
    unit_price: number;
    discount_amount: number;
    gst_rate: number;
    cgst_amount: number;
    sgst_amount: number;
    igst_amount: number;
    line_total: number;
  }>;
}

function BillingPageInner() {
  const { selectedBranchId, session } = useWorkspace();
  const searchParams = useSearchParams();
  const prefillJobId = searchParams.get("jobCardId");

  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [payments, setPayments] = useState<Array<{ id: string; payment_number: string; amount: number; payment_method: string; payment_date: string; is_advance: boolean; customers: { full_name: string } | null; invoices: { invoice_number: string } | null }>>([]);
  const [cashClosings, setCashClosings] = useState<Array<{ id: string; closing_date: string; opening_cash: number; cash_sales: number; upi_sales: number; card_sales: number; cash_expenses: number; actual_closing_cash: number; variance: number }>>([]);
  const [customers, setCustomers] = useState<Array<{ id: string; full_name: string; mobile: string; gstin: string | null }>>([]);
  const [vehicles, setVehicles] = useState<Array<{ id: string; customer_id: string; registration_number: string; manufacturer: string; model: string }>>([]);
  const [services, setServices] = useState<Array<{ id: string; name: string; sac_code: string; base_price: number; gst_rate: number }>>([]);
  const [products, setProducts] = useState<Array<{ id: string; name: string; hsn_code: string; selling_price: number; gst_rate: number; available_qty: number }>>([]);

  const [createOpen, setCreateOpen] = useState(Boolean(prefillJobId));
  const [payOpen, setPayOpen] = useState<InvoiceRow | null>(null);
  const [printOpen, setPrintOpen] = useState<InvoiceRow | null>(null);
  const [thermalMode, setThermalMode] = useState(false);
  const [closingOpen, setClosingOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [invForm, setInvForm] = useState({
    invoice_type: "gst_tax_invoice" as "gst_tax_invoice" | "non_gst_receipt" | "credit_note" | "debit_note",
    customer_id: "",
    vehicle_id: "",
    job_card_id: prefillJobId || "",
    place_of_supply_state: session?.business.state_code || "27",
    customer_gstin: "",
    non_gst_compliance_reason: "",
    notes: "",
    collect_now: true,
    payment_method: "upi" as "cash" | "upi" | "card" | "bank_transfer",
    upi_reference: "",
  });

  const [lines, setLines] = useState<InvoiceLineInput[]>([
    {
      item_type: "service",
      description: "Wheel Alignment (3D Computerised)",
      hsn_sac_code: "998729",
      quantity: 1,
      unit_price: 700,
      discount_amount: 0,
      gst_rate: 18,
    },
  ]);

  const [payForm, setPayForm] = useState({ amount: 0, payment_method: "upi", upi_reference: "" });
  const [closingForm, setClosingForm] = useState({ opening_cash: 2000, actual_closing_cash: 2000, notes: "" });

  const loadAll = useCallback(async () => {
    const qs = selectedBranchId ? `?branchId=${selectedBranchId}` : "";
    const [bRes, cRes, vRes, sRes, iRes] = await Promise.all([
      fetch(`/api/billing${qs}`),
      fetch("/api/customers"),
      fetch("/api/vehicles"),
      fetch("/api/services"),
      fetch(`/api/inventory${qs}`),
    ]);
    if (bRes.ok) {
      const d = await bRes.json();
      setInvoices(d.invoices || []);
      setPayments(d.payments || []);
      setCashClosings(d.cashClosings || []);
    }
    if (cRes.ok) setCustomers((await cRes.json()).customers || []);
    if (vRes.ok) setVehicles((await vRes.json()).vehicles || []);
    if (sRes.ok) setServices((await sRes.json()).services || []);
    if (iRes.ok) setProducts((await iRes.json()).products || []);
  }, [selectedBranchId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Prefill from Job Card if navigated from /job-cards
  useEffect(() => {
    if (!prefillJobId) return;
    fetch(`/api/job-cards?id=${prefillJobId}`)
      .then((r) => r.json())
      .then((d) => {
        const jc = d.jobCards?.[0];
        if (!jc) return;
        setInvForm((prev) => ({
          ...prev,
          customer_id: jc.customer_id,
          vehicle_id: jc.vehicle_id,
          job_card_id: jc.id,
          invoice_type: session?.business.is_gst_registered ? "gst_tax_invoice" : "non_gst_receipt",
        }));
        const jcLines: InvoiceLineInput[] = [
          ...(jc.job_card_services || []).map((s: { service_id: string; service_name: string; sac_code: string; quantity: number; unit_price: number; discount_amount: number; gst_rate: number }) => ({
            item_type: "service" as const,
            service_id: s.service_id,
            description: s.service_name,
            hsn_sac_code: s.sac_code || "998729",
            quantity: s.quantity,
            unit_price: s.unit_price,
            discount_amount: s.discount_amount || 0,
            gst_rate: s.gst_rate || 18,
          })),
          ...(jc.job_card_parts || []).map((p: { product_id: string; product_name: string; hsn_code: string; quantity: number; unit_price: number; discount_amount: number; gst_rate: number }) => ({
            item_type: "product" as const,
            product_id: p.product_id,
            description: p.product_name,
            hsn_sac_code: p.hsn_code || "40111010",
            quantity: p.quantity,
            unit_price: p.unit_price,
            discount_amount: p.discount_amount || 0,
            gst_rate: p.gst_rate || 28,
          })),
        ];
        if (jcLines.length > 0) setLines(jcLines);
        setCreateOpen(true);
      });
  }, [prefillJobId, session?.business.is_gst_registered]);

  const previewTotals = computeIndianInvoiceTotals({
    invoiceType: invForm.invoice_type,
    workshopStateCode: session?.business.state_code || "27",
    placeOfSupplyStateCode: invForm.place_of_supply_state,
    items: lines,
  });

  const addServiceLine = (serviceId: string) => {
    const s = services.find((item) => item.id === serviceId);
    if (!s) return;
    setLines((prev) => [
      ...prev,
      {
        item_type: "service",
        service_id: s.id,
        description: s.name,
        hsn_sac_code: s.sac_code,
        quantity: 1,
        unit_price: Number(s.base_price),
        discount_amount: 0,
        gst_rate: Number(s.gst_rate),
      },
    ]);
  };

  const addProductLine = (productId: string) => {
    const p = products.find((item) => item.id === productId);
    if (!p) return;
    setLines((prev) => [
      ...prev,
      {
        item_type: "product",
        product_id: p.id,
        description: p.name,
        hsn_sac_code: p.hsn_code,
        quantity: 1,
        unit_price: Number(p.selling_price),
        discount_amount: 0,
        gst_rate: Number(p.gst_rate),
      },
    ]);
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const idempotencyKey = `inv_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const res = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branch_id: selectedBranchId && selectedBranchId !== "all" ? selectedBranchId : undefined,
          ...invForm,
          vehicle_id: invForm.vehicle_id || null,
          job_card_id: invForm.job_card_id || null,
          idempotency_key: idempotencyKey,
          items: lines,
          initial_payment: invForm.collect_now
            ? {
                amount: previewTotals.grand_total,
                payment_method: invForm.payment_method,
                upi_reference: invForm.upi_reference,
              }
            : undefined,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || "Failed to issue invoice");
        return;
      }
      setCreateOpen(false);
      await loadAll();
    } finally {
      setSaving(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payOpen) return;
    setSaving(true);
    try {
      const res = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "record_payment",
          branch_id: selectedBranchId && selectedBranchId !== "all" ? selectedBranchId : undefined,
          customer_id: payOpen.customers?.id,
          invoice_id: payOpen.id,
          amount: payForm.amount,
          payment_method: payForm.payment_method,
          upi_reference: payForm.upi_reference,
          idempotency_key: `pay_${payOpen.id}_${Date.now()}`,
        }),
      });
      if (res.ok) {
        setPayOpen(null);
        await loadAll();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCancelInvoice = async (inv: InvoiceRow) => {
    const reason = prompt(`Enter cancellation reason for ${inv.invoice_number} (audit trail):`);
    if (!reason) return;
    const res = await fetch("/api/billing", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "cancel_invoice",
        invoice_id: inv.id,
        cancellation_reason: reason,
      }),
    });
    if (res.ok) loadAll();
    else alert((await res.json()).error || "Cancellation failed");
  };

  const handleDownloadPDF = (inv: InvoiceRow) => {
    generateInvoicePDF({
      workshopName: session?.business.business_name || "Workshop",
      workshopAddress: [session?.business.address, session?.business.city, session?.business.state].filter(Boolean).join(", "),
      workshopPhone: session?.business.phone,
      businessGstin: inv.business_gstin,
      invoiceNumber: inv.invoice_number,
      invoiceType: inv.invoice_type,
      invoiceDate: inv.invoice_date,
      customerName: inv.customers?.full_name || "Customer",
      customerPhone: inv.customers?.mobile || "",
      customerGstin: inv.customer_gstin,
      vehicleInfo: inv.vehicles
        ? `${formatDisplayRegNumber(inv.vehicles.registration_number)} (${inv.vehicles.manufacturer} ${inv.vehicles.model})`
        : undefined,
      items: inv.invoice_items || [],
      taxableValue: Number(inv.taxable_value),
      cgstTotal: Number(inv.cgst_total),
      sgstTotal: Number(inv.sgst_total),
      igstTotal: Number(inv.igst_total),
      roundOff: Number(inv.round_off),
      grandTotal: Number(inv.grand_total),
      amountPaid: Number(inv.amount_paid),
      balanceDue: Number(inv.balance_due),
    });
  };

  const handleWhatsAppShare = (inv: InvoiceRow) => {
    const phone = inv.customers?.mobile?.replace(/\D/g, "") || "";
    const msg = encodeURIComponent(
      `Namaste ${inv.customers?.full_name || ""},\nThank you for servicing at ${
        session?.business.business_name
      }.\nInvoice: ${inv.invoice_number}\nTotal: ${formatINR(inv.grand_total)}\nBalance Due: ${formatINR(
        inv.balance_due
      )}`
    );
    window.open(`https://wa.me/91${phone}?text=${msg}`, "_blank");
  };

  const handleCashClosing = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "daily_cash_closing",
          branch_id: selectedBranchId && selectedBranchId !== "all" ? selectedBranchId : undefined,
          ...closingForm,
        }),
      });
      if (res.ok) {
        setClosingOpen(false);
        await loadAll();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">GST Tax Invoices & Payments</h1>
          <p className="text-xs text-muted-foreground">
            CGST/SGST/IGST billing, compliance-guarded Non-GST receipts, Credit/Debit notes, A4/Thermal PDF & Cash Closing
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setClosingOpen(true)}>
            <Calculator className="h-4 w-4" /> Daily Cash Closing
          </Button>
          <Button
            onClick={() => {
              setError("");
              setCreateOpen(true);
            }}
          >
            <Plus className="h-4 w-4" /> New Invoice / Receipt
          </Button>
        </div>
      </div>

      <Tabs defaultValue="invoices" className="no-print">
        <TabsList>
          <TabsTrigger value="invoices">Invoices & Notes ({invoices.length})</TabsTrigger>
          <TabsTrigger value="payments">Payment Ledger ({payments.length})</TabsTrigger>
          <TabsTrigger value="closings">Daily Cash Closings ({cashClosings.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="invoices">
          <Card>
            <CardContent className="pt-5">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Invoice No.</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Customer & Vehicle</TableHead>
                    <TableHead>GST Breakdown</TableHead>
                    <TableHead>Grand Total</TableHead>
                    <TableHead>Due</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {invoices.map((inv) => (
                    <TableRow key={inv.id}>
                      <TableCell>
                        <div className="font-mono font-semibold text-xs">{inv.invoice_number}</div>
                        <div className="text-[11px] text-muted-foreground">{inv.invoice_date}</div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[10px] uppercase">
                          {inv.invoice_type.replace(/_/g, " ")}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="font-medium text-xs">{inv.customers?.full_name}</div>
                        <div className="text-[11px] font-mono text-muted-foreground">
                          {inv.vehicles ? formatDisplayRegNumber(inv.vehicles.registration_number) : inv.customers?.mobile}
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-[11px]">
                        {inv.invoice_type === "non_gst_receipt"
                          ? "Non-GST"
                          : inv.is_interstate
                          ? `IGST: ${formatINR(inv.igst_total)}`
                          : `CGST: ${formatINR(inv.cgst_total)} | SGST: ${formatINR(inv.sgst_total)}`}
                      </TableCell>
                      <TableCell className="font-mono font-bold">{formatINR(inv.grand_total)}</TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            inv.payment_status === "paid"
                              ? "success"
                              : inv.payment_status === "cancelled"
                              ? "destructive"
                              : "warning"
                          }
                        >
                          {inv.balance_due > 0 ? formatINR(inv.balance_due) : inv.payment_status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right space-x-1">
                        {inv.balance_due > 0 && inv.status === "finalized" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setPayOpen(inv);
                              setPayForm({ amount: inv.balance_due, payment_method: "upi", upi_reference: "" });
                            }}
                          >
                            <IndianRupee className="h-3.5 w-3.5" /> Pay
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            setThermalMode(false);
                            setPrintOpen(inv);
                          }}
                          title="Print A4 / Thermal"
                        >
                          <Printer className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => handleDownloadPDF(inv)} title="Download PDF">
                          <FileDown className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => handleWhatsAppShare(inv)} title="Share via WhatsApp">
                          <MessageCircle className="h-4 w-4 text-emerald-500" />
                        </Button>
                        {inv.status === "finalized" && (
                          <Button variant="ghost" size="icon" onClick={() => handleCancelInvoice(inv)} title="Cancel Invoice">
                            <Ban className="h-4 w-4 text-destructive" />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                  {invoices.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                        No invoices generated yet.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="payments">
          <Card>
            <CardContent className="pt-5">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Payment No.</TableHead>
                    <TableHead>Customer</TableHead>
                    <TableHead>Invoice</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead>Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payments.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-mono text-xs">{p.payment_number}</TableCell>
                      <TableCell>{p.customers?.full_name}</TableCell>
                      <TableCell className="font-mono text-xs">
                        {p.invoices?.invoice_number || (p.is_advance ? "Advance" : "-")}
                      </TableCell>
                      <TableCell className="uppercase text-xs">{p.payment_method}</TableCell>
                      <TableCell className="font-mono font-semibold text-emerald-500">
                        {formatINR(p.amount)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="closings">
          <Card>
            <CardContent className="pt-5">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Cash Sales</TableHead>
                    <TableHead>UPI Sales</TableHead>
                    <TableHead>Card Sales</TableHead>
                    <TableHead>Cash Expenses</TableHead>
                    <TableHead>Actual Closing</TableHead>
                    <TableHead>Variance</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {cashClosings.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell className="font-mono text-xs">{c.closing_date}</TableCell>
                      <TableCell className="font-mono">{formatINR(c.cash_sales)}</TableCell>
                      <TableCell className="font-mono">{formatINR(c.upi_sales)}</TableCell>
                      <TableCell className="font-mono">{formatINR(c.card_sales)}</TableCell>
                      <TableCell className="font-mono text-amber-500">{formatINR(c.cash_expenses)}</TableCell>
                      <TableCell className="font-mono font-semibold">{formatINR(c.actual_closing_cash)}</TableCell>
                      <TableCell className={`font-mono ${c.variance === 0 ? "text-emerald-500" : "text-red-500"}`}>
                        {formatINR(c.variance)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Create Invoice Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ReceiptIndianRupee className="h-5 w-5 text-primary" /> Create GST Invoice / Non-GST Receipt
            </DialogTitle>
            <DialogDescription>
              Automatically deducts inventory products, splits CGST/SGST/IGST, and updates permanent vehicle history.
            </DialogDescription>
          </DialogHeader>
          {error && <p className="text-xs text-destructive bg-destructive/10 p-2.5 rounded">{error}</p>}

          <form onSubmit={handleCreateInvoice} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Document Type</Label>
                <Select
                  value={invForm.invoice_type}
                  onValueChange={(v) =>
                    setInvForm({ ...invForm, invoice_type: v as typeof invForm.invoice_type })
                  }
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="gst_tax_invoice">GST Tax Invoice</SelectItem>
                    <SelectItem value="non_gst_receipt">Non-GST Receipt</SelectItem>
                    <SelectItem value="credit_note">Credit Note</SelectItem>
                    <SelectItem value="debit_note">Debit Note</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Customer *</Label>
                <Select
                  value={invForm.customer_id}
                  onValueChange={(v) => {
                    const cust = customers.find((c) => c.id === v);
                    setInvForm({
                      ...invForm,
                      customer_id: v,
                      customer_gstin: cust?.gstin || "",
                      vehicle_id: "",
                    });
                  }}
                >
                  <SelectTrigger><SelectValue placeholder="Choose customer..." /></SelectTrigger>
                  <SelectContent>
                    {customers.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.full_name} ({c.mobile})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Vehicle (Optional)</Label>
                <Select
                  value={invForm.vehicle_id}
                  onValueChange={(v) => setInvForm({ ...invForm, vehicle_id: v })}
                >
                  <SelectTrigger><SelectValue placeholder="Select vehicle..." /></SelectTrigger>
                  <SelectContent>
                    {vehicles
                      .filter((v) => !invForm.customer_id || v.customer_id === invForm.customer_id)
                      .map((v) => (
                        <SelectItem key={v.id} value={v.id}>
                          {formatDisplayRegNumber(v.registration_number)} — {v.model}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Place of Supply (State)</Label>
                <Select
                  value={invForm.place_of_supply_state}
                  onValueChange={(v) => setInvForm({ ...invForm, place_of_supply_state: v })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {INDIAN_STATE_CODES.map((s) => (
                      <SelectItem key={s.code} value={s.code}>{s.code} — {s.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Customer GSTIN (B2B)</Label>
                <Input
                  value={invForm.customer_gstin}
                  onChange={(e) => setInvForm({ ...invForm, customer_gstin: e.target.value.toUpperCase() })}
                  className="font-mono uppercase"
                />
              </div>
              {invForm.invoice_type === "non_gst_receipt" && (
                <div className="space-y-1.5">
                  <Label>Non-GST Compliance Reason</Label>
                  <Input
                    value={invForm.non_gst_compliance_reason}
                    onChange={(e) => setInvForm({ ...invForm, non_gst_compliance_reason: e.target.value })}
                    placeholder="Unregistered / Pure advance"
                  />
                </div>
              )}
            </div>

            {/* Quick Add Line Selectors */}
            <div className="grid gap-3 sm:grid-cols-2">
              <Select onValueChange={addServiceLine}>
                <SelectTrigger><SelectValue placeholder="+ Add Service from Catalogue..." /></SelectTrigger>
                <SelectContent>
                  {services.map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.name} ({formatINR(s.base_price)})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select onValueChange={addProductLine}>
                <SelectTrigger><SelectValue placeholder="+ Add Tyre / Part from Inventory..." /></SelectTrigger>
                <SelectContent>
                  {products.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name} (Stock: {p.available_qty} • {formatINR(p.selling_price)})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Line Items Table */}
            <div className="border rounded-lg overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-muted">
                  <tr>
                    <th className="p-2 text-left">Description</th>
                    <th className="p-2">HSN/SAC</th>
                    <th className="p-2">Qty</th>
                    <th className="p-2">Rate</th>
                    <th className="p-2">Disc.</th>
                    <th className="p-2">GST%</th>
                    <th className="p-2 text-right">Line Total</th>
                    <th className="p-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((ln, idx) => {
                    const comp = previewTotals.items[idx];
                    return (
                      <tr key={idx} className="border-t">
                        <td className="p-1.5">
                          <Input
                            className="h-7 text-xs"
                            value={ln.description}
                            onChange={(e) => {
                              const next = [...lines];
                              next[idx].description = e.target.value;
                              setLines(next);
                            }}
                          />
                        </td>
                        <td className="p-1.5">
                          <Input
                            className="h-7 w-20 font-mono text-xs"
                            value={ln.hsn_sac_code}
                            onChange={(e) => {
                              const next = [...lines];
                              next[idx].hsn_sac_code = e.target.value;
                              setLines(next);
                            }}
                          />
                        </td>
                        <td className="p-1.5">
                          <Input
                            type="number"
                            className="h-7 w-14 font-mono text-xs"
                            value={ln.quantity}
                            onChange={(e) => {
                              const next = [...lines];
                              next[idx].quantity = Number(e.target.value);
                              setLines(next);
                            }}
                          />
                        </td>
                        <td className="p-1.5">
                          <Input
                            type="number"
                            className="h-7 w-20 font-mono text-xs"
                            value={ln.unit_price}
                            onChange={(e) => {
                              const next = [...lines];
                              next[idx].unit_price = Number(e.target.value);
                              setLines(next);
                            }}
                          />
                        </td>
                        <td className="p-1.5">
                          <Input
                            type="number"
                            className="h-7 w-16 font-mono text-xs"
                            value={ln.discount_amount}
                            onChange={(e) => {
                              const next = [...lines];
                              next[idx].discount_amount = Number(e.target.value);
                              setLines(next);
                            }}
                          />
                        </td>
                        <td className="p-1.5">
                          <Input
                            type="number"
                            className="h-7 w-14 font-mono text-xs"
                            value={ln.gst_rate}
                            onChange={(e) => {
                              const next = [...lines];
                              next[idx].gst_rate = Number(e.target.value);
                              setLines(next);
                            }}
                          />
                        </td>
                        <td className="p-2 text-right font-mono font-semibold">
                          {formatINR(comp?.line_total || 0)}
                        </td>
                        <td className="p-1.5">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7"
                            onClick={() => setLines(lines.filter((_, i) => i !== idx))}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-destructive" />
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 items-end border rounded-lg p-3 bg-muted/20">
              <div className="space-y-2">
                <label className="flex items-center gap-2 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={invForm.collect_now}
                    onChange={(e) => setInvForm({ ...invForm, collect_now: e.target.checked })}
                  />
                  Collect Full Payment Immediately
                </label>
                {invForm.collect_now && (
                  <div className="grid grid-cols-2 gap-2">
                    <Select
                      value={invForm.payment_method}
                      onValueChange={(v) =>
                        setInvForm({ ...invForm, payment_method: v as typeof invForm.payment_method })
                      }
                    >
                      <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="upi">UPI</SelectItem>
                        <SelectItem value="cash">Cash</SelectItem>
                        <SelectItem value="card">Card</SelectItem>
                        <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                      </SelectContent>
                    </Select>
                    <Input
                      className="h-8 text-xs font-mono"
                      placeholder="UPI / Card Ref"
                      value={invForm.upi_reference}
                      onChange={(e) => setInvForm({ ...invForm, upi_reference: e.target.value })}
                    />
                  </div>
                )}
              </div>

              <div className="text-right space-y-1 text-xs">
                <div>Taxable Value: <span className="font-mono">{formatINR(previewTotals.taxable_value)}</span></div>
                {previewTotals.is_interstate ? (
                  <div>IGST: <span className="font-mono">{formatINR(previewTotals.igst_total)}</span></div>
                ) : (
                  <div>
                    CGST: <span className="font-mono">{formatINR(previewTotals.cgst_total)}</span> •
                    SGST: <span className="font-mono">{formatINR(previewTotals.sgst_total)}</span>
                  </div>
                )}
                <div className="text-base font-bold text-primary pt-1">
                  Grand Total: <span className="font-mono">{formatINR(previewTotals.grand_total)}</span>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving || !invForm.customer_id || lines.length === 0}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Finalize & Issue Document
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Collect Partial / Balance Payment Modal */}
      <Dialog open={Boolean(payOpen)} onOpenChange={(o) => !o && setPayOpen(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Payment — {payOpen?.invoice_number}</DialogTitle>
            <DialogDescription>Balance Due: {formatINR(payOpen?.balance_due || 0)}</DialogDescription>
          </DialogHeader>
          {payOpen && (
            <form onSubmit={handleRecordPayment} className="space-y-3">
              {session?.business.upi_id && (
                <div className="rounded-lg border p-3 text-xs bg-muted/20">
                  <p className="font-semibold">UPI Deep Link Ready</p>
                  <p className="font-mono text-[11px] break-all text-muted-foreground mt-1">
                    {buildUpiPaymentUri({
                      upiId: session.business.upi_id,
                      payeeName: session.business.upi_name || session.business.business_name,
                      amount: payForm.amount,
                      transactionRef: payOpen.invoice_number,
                    })}
                  </p>
                </div>
              )}
              <Input
                type="number"
                required
                value={payForm.amount}
                onChange={(e) => setPayForm({ ...payForm, amount: Number(e.target.value) })}
              />
              <Select
                value={payForm.payment_method}
                onValueChange={(v) => setPayForm({ ...payForm, payment_method: v })}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="upi">UPI</SelectItem>
                  <SelectItem value="cash">Cash</SelectItem>
                  <SelectItem value="card">Card</SelectItem>
                  <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                </SelectContent>
              </Select>
              <Input
                placeholder="UPI Ref / Transaction ID"
                value={payForm.upi_reference}
                onChange={(e) => setPayForm({ ...payForm, upi_reference: e.target.value })}
              />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setPayOpen(null)}>Cancel</Button>
                <Button type="submit" disabled={saving}>Record Payment</Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Print A4 / 80mm Thermal Invoice Modal */}
      <Dialog open={Boolean(printOpen)} onOpenChange={(o) => !o && setPrintOpen(null)}>
        <DialogContent className={thermalMode ? "max-w-[340px] print-surface" : "max-w-3xl print-surface"}>
          {printOpen && (
            <div className="space-y-4 text-xs">
              <div className="no-print flex items-center justify-between border-b pb-2">
                <div className="flex gap-2">
                  <Button size="sm" variant={!thermalMode ? "default" : "outline"} onClick={() => setThermalMode(false)}>
                    A4 Tax Format
                  </Button>
                  <Button size="sm" variant={thermalMode ? "default" : "outline"} onClick={() => setThermalMode(true)}>
                    80mm Thermal
                  </Button>
                </div>
                <Button size="sm" onClick={() => window.print()}>
                  <Printer className="h-3.5 w-3.5" /> Print
                </Button>
              </div>

              <div className="text-center border-b pb-2">
                <p className="font-bold text-sm">{session?.business.business_name}</p>
                {session?.business.address && <p className="text-[10px] text-muted-foreground">{session.business.address}, {session.business.city}</p>}
                {printOpen.business_gstin && <p className="font-mono">GSTIN: {printOpen.business_gstin}</p>}
                <p className="font-semibold uppercase mt-1">{printOpen.invoice_type.replace(/_/g, " ")}</p>
                <p className="font-mono">{printOpen.invoice_number} • {printOpen.invoice_date}</p>
              </div>

              <div>
                <p><strong>Billed To:</strong> {printOpen.customers?.full_name} ({printOpen.customers?.mobile})</p>
                {printOpen.vehicles && (
                  <p><strong>Vehicle:</strong> {formatDisplayRegNumber(printOpen.vehicles.registration_number)}</p>
                )}
              </div>

              <table className="w-full border-t border-b">
                <thead>
                  <tr className="border-b">
                    <th className="py-1 text-left">Item</th>
                    <th className="py-1 text-right">Qty</th>
                    <th className="py-1 text-right">Amt</th>
                  </tr>
                </thead>
                <tbody>
                  {printOpen.invoice_items.map((it, i) => (
                    <tr key={i} className="border-b border-dashed">
                      <td className="py-1">
                        {it.description}
                        <span className="block text-[10px] text-muted-foreground">
                          HSN/SAC: {it.hsn_sac_code} • GST {it.gst_rate}%
                        </span>
                      </td>
                      <td className="py-1 text-right font-mono">{it.quantity}</td>
                      <td className="py-1 text-right font-mono">{formatINR(it.line_total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="text-right space-y-0.5">
                <p>Taxable: {formatINR(printOpen.taxable_value)}</p>
                {printOpen.is_interstate ? (
                  <p>IGST: {formatINR(printOpen.igst_total)}</p>
                ) : (
                  <p>CGST: {formatINR(printOpen.cgst_total)} | SGST: {formatINR(printOpen.sgst_total)}</p>
                )}
                <p className="text-sm font-bold pt-1">Grand Total: {formatINR(printOpen.grand_total)}</p>
                <p>Paid: {formatINR(printOpen.amount_paid)} | Due: {formatINR(printOpen.balance_due)}</p>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Daily Cash Closing Modal */}
      <Dialog open={closingOpen} onOpenChange={setClosingOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Daily Cash Counter Closing</DialogTitle>
            <DialogDescription>Reconcile today&apos;s cash drawer against cash sales & cash expenses.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCashClosing} className="space-y-3">
            <div className="space-y-1.5">
              <Label>Opening Cash Balance (₹)</Label>
              <Input
                type="number"
                value={closingForm.opening_cash}
                onChange={(e) => setClosingForm({ ...closingForm, opening_cash: Number(e.target.value) })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Physical Cash Counted at Closing (₹)</Label>
              <Input
                type="number"
                value={closingForm.actual_closing_cash}
                onChange={(e) => setClosingForm({ ...closingForm, actual_closing_cash: Number(e.target.value) })}
              />
            </div>
            <Input
              placeholder="Closing remarks"
              value={closingForm.notes}
              onChange={(e) => setClosingForm({ ...closingForm, notes: e.target.value })}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setClosingOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>Close Cash Register</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function BillingPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading billing...</div>}>
      <BillingPageInner />
    </Suspense>
  );
}
