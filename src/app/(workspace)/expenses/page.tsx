"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Wallet, Plus, Trash2, Loader2 } from "lucide-react";
import { useWorkspace } from "@/components/layout/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EXPENSE_CATEGORIES, formatINR } from "@/lib/utils";

interface ExpenseRow {
  id: string;
  category: string;
  title: string;
  vendor_name: string | null;
  amount: number;
  gst_amount: number;
  payment_method: string;
  expense_date: string;
  reference_no: string | null;
}

export default function ExpensesPage() {
  const { selectedBranchId } = useWorkspace();
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [summary, setSummary] = useState({ month: "", monthRevenue: 0, monthExpenses: 0, netProfit: 0 });
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    category: "electricity",
    title: "",
    vendor_name: "",
    amount: 0,
    gst_amount: 0,
    payment_method: "upi",
    expense_date: new Date().toISOString().slice(0, 10),
    reference_no: "",
  });

  const loadExpenses = useCallback(async () => {
    const qs = selectedBranchId ? `?branchId=${selectedBranchId}` : "";
    const res = await fetch(`/api/expenses${qs}`);
    if (res.ok) {
      const d = await res.json();
      setExpenses(d.expenses || []);
      setSummary(d.summary || { month: "", monthRevenue: 0, monthExpenses: 0, netProfit: 0 });
    }
  }, [selectedBranchId]);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branch_id: selectedBranchId && selectedBranchId !== "all" ? selectedBranchId : undefined,
          ...form,
        }),
      });
      if (res.ok) {
        setModalOpen(false);
        await loadExpenses();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this expense record?")) return;
    const res = await fetch(`/api/expenses?id=${id}`, { method: "DELETE" });
    if (res.ok) loadExpenses();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Expenses & Monthly Profit & Loss</h1>
          <p className="text-xs text-muted-foreground">
            Track shop rent, electricity, salaries, equipment calibration, and monthly revenue vs expense P&L
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" /> Record Expense
        </Button>
      </div>

      {/* Revenue vs Expense Summary */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Month Revenue ({summary.month})</p>
          <p className="text-2xl font-bold font-mono text-emerald-500 mt-1">
            {formatINR(summary.monthRevenue)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Month Expenses ({summary.month})</p>
          <p className="text-2xl font-bold font-mono text-amber-500 mt-1">
            {formatINR(summary.monthExpenses)}
          </p>
        </Card>
        <Card className="p-4 border-l-4 border-l-primary">
          <p className="text-xs text-muted-foreground">Net Operating Profit / Loss</p>
          <p className={`text-2xl font-bold font-mono mt-1 ${summary.netProfit >= 0 ? "text-emerald-500" : "text-red-500"}`}>
            {formatINR(summary.netProfit)}
          </p>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Wallet className="h-4 w-4 text-primary" /> Expense Ledger ({expenses.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Description & Vendor</TableHead>
                <TableHead>Method</TableHead>
                <TableHead>Amount</TableHead>
                <TableHead className="text-right">Delete</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {expenses.map((ex) => (
                <TableRow key={ex.id}>
                  <TableCell className="text-xs font-mono">{ex.expense_date}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="capitalize">
                      {ex.category.replace(/_/g, " ")}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="font-medium text-sm">{ex.title}</div>
                    <div className="text-xs text-muted-foreground">{ex.vendor_name || "-"}</div>
                  </TableCell>
                  <TableCell className="uppercase text-xs">{ex.payment_method}</TableCell>
                  <TableCell className="font-mono font-semibold">{formatINR(ex.amount)}</TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="icon" onClick={() => handleDelete(ex.id)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {expenses.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                    No expenses recorded yet.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Workshop Expense</DialogTitle>
            <DialogDescription>Log rent, utilities, maintenance, salaries, or miscellaneous bills.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Category *</Label>
                <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {EXPENSE_CATEGORIES.map((c) => (
                      <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Date *</Label>
                <Input type="date" required value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Expense Title *</Label>
                <Input required placeholder="Workshop Monthly Rent" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Vendor / Payee</Label>
                <Input value={form.vendor_name} onChange={(e) => setForm({ ...form, vendor_name: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Amount (₹) *</Label>
                <Input type="number" required min={1} value={form.amount} onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })} />
              </div>
              <div className="space-y-1.5">
                <Label>Payment Method</Label>
                <Select value={form.payment_method} onValueChange={(v) => setForm({ ...form, payment_method: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cash">Cash</SelectItem>
                    <SelectItem value="upi">UPI</SelectItem>
                    <SelectItem value="card">Card</SelectItem>
                    <SelectItem value="bank_transfer">Bank Transfer</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Bill / Reference No.</Label>
                <Input value={form.reference_no} onChange={(e) => setForm({ ...form, reference_no: e.target.value })} />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save Expense
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
