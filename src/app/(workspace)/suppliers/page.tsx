"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Truck, Plus, CheckCircle2, IndianRupee, Loader2 } from "lucide-react";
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
import { formatINR } from "@/lib/utils";

export default function SuppliersPage() {
  const { selectedBranchId } = useWorkspace();
  const [suppliers, setSuppliers] = useState<Array<{ id: string; name: string; contact_person: string | null; phone: string; gstin: string | null; city: string | null; outstanding_balance: number }>>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<Array<{ id: string; po_number: string; order_date: string; status: string; total_amount: number; supplier_invoice_no: string | null; suppliers: { name: string } | null }>>([]);
  const [supplierPayments, setSupplierPayments] = useState<Array<{ id: string; amount: number; payment_method: string; payment_date: string; reference_no: string | null; suppliers: { name: string } | null }>>([]);
  const [products, setProducts] = useState<Array<{ id: string; name: string; purchase_price: number; gst_rate: number }>>([]);

  const [supModal, setSupModal] = useState(false);
  const [poModal, setPoModal] = useState(false);
  const [payModal, setPayModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const [supForm, setSupForm] = useState({
    name: "",
    contact_person: "",
    phone: "",
    gstin: "",
    city: "",
  });

  const [poForm, setPoForm] = useState({
    supplier_id: "",
    product_id: "",
    ordered_qty: 4,
    unit_cost: 6000,
    gst_rate: 28,
    notes: "",
  });

  const [payForm, setPayForm] = useState({
    supplier_id: "",
    amount: 0,
    payment_method: "bank_transfer",
    reference_no: "",
  });

  const loadAll = useCallback(async () => {
    const [sRes, iRes] = await Promise.all([
      fetch("/api/suppliers"),
      fetch("/api/inventory"),
    ]);
    if (sRes.ok) {
      const d = await sRes.json();
      setSuppliers(d.suppliers || []);
      setPurchaseOrders(d.purchaseOrders || []);
      setSupplierPayments(d.supplierPayments || []);
    }
    if (iRes.ok) {
      setProducts((await iRes.json()).products || []);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/suppliers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(supForm),
      });
      if (res.ok) {
        setSupModal(false);
        await loadAll();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCreatePO = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/suppliers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_po",
          branch_id: selectedBranchId && selectedBranchId !== "all" ? selectedBranchId : undefined,
          supplier_id: poForm.supplier_id,
          notes: poForm.notes,
          items: [
            {
              product_id: poForm.product_id,
              ordered_qty: poForm.ordered_qty,
              unit_cost: poForm.unit_cost,
              gst_rate: poForm.gst_rate,
            },
          ],
        }),
      });
      if (res.ok) {
        setPoModal(false);
        await loadAll();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleReceivePO = async (poId: string) => {
    const invNo = prompt("Enter Supplier Purchase Invoice Number:") || "";
    const res = await fetch("/api/suppliers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "receive_po",
        purchase_order_id: poId,
        supplier_invoice_no: invNo,
      }),
    });
    if (res.ok) loadAll();
  };

  const handlePaySupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/suppliers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "pay_supplier", ...payForm }),
      });
      if (res.ok) {
        setPayModal(false);
        await loadAll();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Suppliers & Purchase Orders</h1>
          <p className="text-xs text-muted-foreground">
            Manage distributors, create purchase orders, receive goods into stock & track payable balances
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setPayModal(true)}>
            <IndianRupee className="h-4 w-4" /> Pay Supplier
          </Button>
          <Button variant="outline" onClick={() => setPoModal(true)}>
            <Plus className="h-4 w-4" /> Create PO
          </Button>
          <Button onClick={() => setSupModal(true)}>
            <Truck className="h-4 w-4" /> Add Supplier
          </Button>
        </div>
      </div>

      <Tabs defaultValue="pos">
        <TabsList>
          <TabsTrigger value="pos">Purchase Orders ({purchaseOrders.length})</TabsTrigger>
          <TabsTrigger value="suppliers">Suppliers ({suppliers.length})</TabsTrigger>
          <TabsTrigger value="payments">Supplier Payments ({supplierPayments.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="pos">
          <Card>
            <CardContent className="pt-5">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>PO Number</TableHead>
                    <TableHead>Supplier</TableHead>
                    <TableHead>Order Date</TableHead>
                    <TableHead>Total Amount</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {purchaseOrders.map((po) => (
                    <TableRow key={po.id}>
                      <TableCell className="font-mono font-semibold">{po.po_number}</TableCell>
                      <TableCell>{po.suppliers?.name}</TableCell>
                      <TableCell className="text-xs">{po.order_date}</TableCell>
                      <TableCell className="font-mono">{formatINR(po.total_amount)}</TableCell>
                      <TableCell>
                        <Badge variant={po.status === "received" ? "success" : "warning"}>
                          {po.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        {po.status !== "received" && (
                          <Button size="sm" variant="outline" onClick={() => handleReceivePO(po.id)}>
                            <CheckCircle2 className="h-3.5 w-3.5" /> Receive Stock (GRN)
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                  {purchaseOrders.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                        No purchase orders yet.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="suppliers">
          <Card>
            <CardContent className="pt-5">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Supplier Name</TableHead>
                    <TableHead>Contact</TableHead>
                    <TableHead>GSTIN</TableHead>
                    <TableHead>City</TableHead>
                    <TableHead>Outstanding Payable</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {suppliers.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="font-medium">{s.name}</TableCell>
                      <TableCell className="text-xs">
                        {s.contact_person || "-"} • <span className="font-mono">{s.phone}</span>
                      </TableCell>
                      <TableCell className="font-mono text-xs">{s.gstin || "Unregistered"}</TableCell>
                      <TableCell>{s.city || "-"}</TableCell>
                      <TableCell className="font-mono font-semibold text-amber-500">
                        {formatINR(s.outstanding_balance)}
                      </TableCell>
                    </TableRow>
                  ))}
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
                    <TableHead>Date</TableHead>
                    <TableHead>Supplier</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead>Reference</TableHead>
                    <TableHead>Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {supplierPayments.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="text-xs">{p.payment_date}</TableCell>
                      <TableCell>{p.suppliers?.name}</TableCell>
                      <TableCell className="uppercase text-xs">{p.payment_method}</TableCell>
                      <TableCell className="font-mono text-xs">{p.reference_no || "-"}</TableCell>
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
      </Tabs>

      {/* Add Supplier Dialog */}
      <Dialog open={supModal} onOpenChange={setSupModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Register Supplier</DialogTitle>
            <DialogDescription>Add a tyre, lubricant, or spare parts distributor.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateSupplier} className="space-y-3">
            <Input required placeholder="Supplier / Distributor Name" value={supForm.name} onChange={(e) => setSupForm({ ...supForm, name: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <Input placeholder="Contact Person" value={supForm.contact_person} onChange={(e) => setSupForm({ ...supForm, contact_person: e.target.value })} />
              <Input required placeholder="10-digit Mobile" value={supForm.phone} onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })} />
              <Input placeholder="GSTIN (Optional)" className="font-mono uppercase" value={supForm.gstin} onChange={(e) => setSupForm({ ...supForm, gstin: e.target.value.toUpperCase() })} />
              <Input placeholder="City" value={supForm.city} onChange={(e) => setSupForm({ ...supForm, city: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setSupModal(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>Save Supplier</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create PO Dialog */}
      <Dialog open={poModal} onOpenChange={setPoModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Purchase Order</DialogTitle>
            <DialogDescription>Order tyres or parts; receiving the GRN updates branch stock atomically.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreatePO} className="space-y-3">
            <div className="space-y-1.5">
              <Label>Supplier *</Label>
              <Select value={poForm.supplier_id} onValueChange={(v) => setPoForm({ ...poForm, supplier_id: v })}>
                <SelectTrigger><SelectValue placeholder="Choose supplier..." /></SelectTrigger>
                <SelectContent>
                  {suppliers.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Product *</Label>
              <Select
                value={poForm.product_id}
                onValueChange={(v) => {
                  const prod = products.find((p) => p.id === v);
                  setPoForm({
                    ...poForm,
                    product_id: v,
                    unit_cost: prod?.purchase_price || poForm.unit_cost,
                    gst_rate: prod?.gst_rate || poForm.gst_rate,
                  });
                }}
              >
                <SelectTrigger><SelectValue placeholder="Choose product..." /></SelectTrigger>
                <SelectContent>
                  {products.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <Label>Quantity</Label>
                <Input type="number" min={1} value={poForm.ordered_qty} onChange={(e) => setPoForm({ ...poForm, ordered_qty: Number(e.target.value) })} />
              </div>
              <div>
                <Label>Unit Cost (₹)</Label>
                <Input type="number" value={poForm.unit_cost} onChange={(e) => setPoForm({ ...poForm, unit_cost: Number(e.target.value) })} />
              </div>
              <div>
                <Label>GST %</Label>
                <Input type="number" value={poForm.gst_rate} onChange={(e) => setPoForm({ ...poForm, gst_rate: Number(e.target.value) })} />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setPoModal(false)}>Cancel</Button>
              <Button type="submit" disabled={saving || !poForm.supplier_id || !poForm.product_id}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />} Create Purchase Order
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Pay Supplier Dialog */}
      <Dialog open={payModal} onOpenChange={setPayModal}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Supplier Payment</DialogTitle>
          </DialogHeader>
          <form onSubmit={handlePaySupplier} className="space-y-3">
            <Select value={payForm.supplier_id} onValueChange={(v) => setPayForm({ ...payForm, supplier_id: v })}>
              <SelectTrigger><SelectValue placeholder="Choose supplier..." /></SelectTrigger>
              <SelectContent>
                {suppliers.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name} (Due: {formatINR(s.outstanding_balance)})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Input type="number" required placeholder="Amount (₹)" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: Number(e.target.value) })} />
            <Input placeholder="NEFT / RTGS / UPI Ref No" value={payForm.reference_no} onChange={(e) => setPayForm({ ...payForm, reference_no: e.target.value })} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setPayModal(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>Record Payment</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
