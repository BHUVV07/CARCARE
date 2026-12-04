"use client";

import React, { useEffect, useState, useCallback } from "react";
import {
  Package,
  Plus,
  Barcode,
  AlertTriangle,
  ArrowRightLeft,
  SlidersHorizontal,
  Loader2,
} from "lucide-react";
import { useWorkspace } from "@/components/layout/app-shell";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { INVENTORY_CATEGORIES, formatINR, formatINRCompact } from "@/lib/utils";

interface ProductRow {
  id: string;
  category: string;
  name: string;
  sku: string;
  barcode: string | null;
  hsn_code: string;
  purchase_price: number;
  selling_price: number;
  gst_rate: number;
  reorder_level: number;
  warranty_months: number;
  is_tyre: boolean;
  available_qty: number;
  damaged_qty: number;
  tyres: { brand: string; width: number; aspect_ratio: number; rim_diameter: number; batch_number: string | null } | null;
}

export default function InventoryPage() {
  const { selectedBranchId, branches } = useWorkspace();
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [movements, setMovements] = useState<Array<{ id: string; movement_type: string; quantity_change: number; quantity_after: number; notes: string | null; created_at: string; products: { name: string; sku: string } | null }>>([]);
  const [transfers, setTransfers] = useState<Array<{ id: string; transfer_number: string; status: string; from_branch: { name: string } | null; to_branch: { name: string } | null }>>([]);
  const [valuation, setValuation] = useState({ cost: 0, retail: 0, totalUnits: 0, lowStockCount: 0 });
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [barcodeQuery, setBarcodeQuery] = useState("");
  const [loading, setLoading] = useState(true);

  const [addOpen, setAddOpen] = useState(false);
  const [adjustTarget, setAdjustTarget] = useState<ProductRow | null>(null);
  const [transferOpen, setTransferOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [prodForm, setProdForm] = useState({
    category: "car_tyres",
    name: "",
    sku: "",
    barcode: "",
    hsn_code: "40111010",
    purchase_price: 5500,
    selling_price: 7200,
    gst_rate: 28,
    reorder_level: 4,
    warranty_months: 60,
    initial_qty: 8,
    brand: "MRF",
    model: "Wanderer",
    width: 215,
    aspect_ratio: 60,
    rim_diameter: 17,
    tyre_type: "tubeless",
    manufacturing_date: "4226",
    batch_number: "",
  });

  const [adjustForm, setAdjustForm] = useState({
    quantity_delta: 0,
    movement_type: "adjustment",
    notes: "",
  });

  const [transferForm, setTransferForm] = useState({
    from_branch_id: "",
    to_branch_id: "",
    product_id: "",
    quantity: 2,
    notes: "",
  });

  const loadInventory = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (selectedBranchId) qs.set("branchId", selectedBranchId);
      if (categoryFilter !== "all") qs.set("category", categoryFilter);
      if (barcodeQuery) qs.set("barcode", barcodeQuery);

      const res = await fetch(`/api/inventory?${qs.toString()}`);
      if (res.ok) {
        const d = await res.json();
        setProducts(d.products || []);
        setMovements(d.movements || []);
        setTransfers(d.transfers || []);
        setValuation(d.valuation || { cost: 0, retail: 0, totalUnits: 0, lowStockCount: 0 });
      }
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId, categoryFilter, barcodeQuery]);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const isTyre = prodForm.category === "car_tyres";
      const res = await fetch("/api/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branch_id: selectedBranchId && selectedBranchId !== "all" ? selectedBranchId : undefined,
          category: prodForm.category,
          name: prodForm.name,
          sku: prodForm.sku,
          barcode: prodForm.barcode,
          hsn_code: prodForm.hsn_code,
          purchase_price: prodForm.purchase_price,
          selling_price: prodForm.selling_price,
          gst_rate: prodForm.gst_rate,
          reorder_level: prodForm.reorder_level,
          warranty_months: prodForm.warranty_months,
          initial_qty: prodForm.initial_qty,
          is_tyre: isTyre,
          tyre: isTyre
            ? {
                brand: prodForm.brand,
                model: prodForm.model,
                width: prodForm.width,
                aspect_ratio: prodForm.aspect_ratio,
                rim_diameter: prodForm.rim_diameter,
                tyre_type: prodForm.tyre_type,
                manufacturing_date: prodForm.manufacturing_date,
                batch_number: prodForm.batch_number,
              }
            : undefined,
        }),
      });
      if (res.ok) {
        setAddOpen(false);
        await loadInventory();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAdjustStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    setSaving(true);
    try {
      const res = await fetch("/api/inventory", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "adjust_stock",
          branch_id: selectedBranchId && selectedBranchId !== "all" ? selectedBranchId : undefined,
          product_id: adjustTarget.id,
          ...adjustForm,
        }),
      });
      if (res.ok) {
        setAdjustTarget(null);
        await loadInventory();
      } else {
        const d = await res.json();
        alert(d.error || "Failed to adjust stock");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCreateTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_transfer",
          from_branch_id: transferForm.from_branch_id,
          to_branch_id: transferForm.to_branch_id,
          notes: transferForm.notes,
          items: [{ product_id: transferForm.product_id, quantity: transferForm.quantity }],
        }),
      });
      if (res.ok) {
        setTransferOpen(false);
        await loadInventory();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCompleteTransfer = async (transferId: string) => {
    const res = await fetch("/api/inventory", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "complete_transfer", transfer_id: transferId }),
    });
    if (res.ok) loadInventory();
    else alert((await res.json()).error || "Transfer failed");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Inventory & Tyre Stock Control</h1>
          <p className="text-xs text-muted-foreground">
            Barcode lookup, tyre batch/DOT tracking, automatic billing deduction, branch transfers & stock valuation
          </p>
        </div>
        <div className="flex gap-2">
          {branches.length > 1 && (
            <Button variant="outline" onClick={() => setTransferOpen(true)}>
              <ArrowRightLeft className="h-4 w-4" /> Branch Transfer
            </Button>
          )}
          <Button onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" /> Add Product / Tyre
          </Button>
        </div>
      </div>

      {/* Valuation Strip */}
      <div className="grid gap-4 sm:grid-cols-4">
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Total Stock Units</p>
          <p className="text-2xl font-bold font-mono mt-1">{valuation.totalUnits}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Valuation (Purchase Cost)</p>
          <p className="text-2xl font-bold font-mono mt-1">{formatINRCompact(valuation.cost)}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Valuation (Retail Value)</p>
          <p className="text-2xl font-bold font-mono text-emerald-500 mt-1">
            {formatINRCompact(valuation.retail)}
          </p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Low-Stock SKUs</p>
          <p className="text-2xl font-bold font-mono text-amber-500 mt-1">{valuation.lowStockCount}</p>
        </Card>
      </div>

      <Tabs defaultValue="catalog">
        <TabsList>
          <TabsTrigger value="catalog">Stock & Tyres ({products.length})</TabsTrigger>
          <TabsTrigger value="movements">Stock Movement Ledger ({movements.length})</TabsTrigger>
          <TabsTrigger value="transfers">Branch Transfers ({transfers.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="catalog" className="space-y-4">
          <Card>
            <CardHeader className="pb-3 flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
              <div className="relative max-w-sm w-full">
                <Barcode className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={barcodeQuery}
                  onChange={(e) => setBarcodeQuery(e.target.value)}
                  placeholder="Scan barcode or enter SKU..."
                  className="pl-8 font-mono"
                />
              </div>
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="w-[210px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  {INVENTORY_CATEGORIES.map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product / Tyre</TableHead>
                    <TableHead>Category & HSN</TableHead>
                    <TableHead>Purchase</TableHead>
                    <TableHead>Selling (GST)</TableHead>
                    <TableHead>Available</TableHead>
                    <TableHead className="text-right">Adjust / Audit</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                        Loading inventory...
                      </TableCell>
                    </TableRow>
                  ) : (
                    products.map((p) => {
                      const low = p.available_qty <= p.reorder_level;
                      return (
                        <TableRow key={p.id}>
                          <TableCell>
                            <div className="font-medium">{p.name}</div>
                            <div className="text-[11px] font-mono text-muted-foreground">
                              SKU: {p.sku} {p.barcode ? `• EAN: ${p.barcode}` : ""}
                              {p.tyres?.batch_number ? ` • Batch: ${p.tyres.batch_number}` : ""}
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className="capitalize">
                              {p.category.replace(/_/g, " ")}
                            </Badge>
                            <div className="text-[11px] font-mono text-muted-foreground mt-0.5">
                              HSN {p.hsn_code} • {p.gst_rate}% GST
                            </div>
                          </TableCell>
                          <TableCell className="font-mono text-xs">{formatINR(p.purchase_price)}</TableCell>
                          <TableCell className="font-mono font-semibold">{formatINR(p.selling_price)}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1.5">
                              <Badge variant={low ? "warning" : "success"} className="font-mono">
                                {p.available_qty}
                              </Badge>
                              {low && <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />}
                              {p.damaged_qty > 0 && (
                                <span className="text-[10px] text-red-400">({p.damaged_qty} dmg)</span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setAdjustTarget(p);
                                setAdjustForm({ quantity_delta: 0, movement_type: "adjustment", notes: "" });
                              }}
                            >
                              <SlidersHorizontal className="h-3.5 w-3.5" /> Adjust
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="movements">
          <Card>
            <CardContent className="pt-5">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Time</TableHead>
                    <TableHead>Product</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Delta</TableHead>
                    <TableHead>After</TableHead>
                    <TableHead>Notes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {movements.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell className="text-xs">{new Date(m.created_at).toLocaleString("en-IN")}</TableCell>
                      <TableCell className="text-xs font-medium">{m.products?.name}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-[10px] uppercase">
                          {m.movement_type.replace(/_/g, " ")}
                        </Badge>
                      </TableCell>
                      <TableCell className={`font-mono font-semibold ${m.quantity_change >= 0 ? "text-emerald-500" : "text-red-500"}`}>
                        {m.quantity_change > 0 ? `+${m.quantity_change}` : m.quantity_change}
                      </TableCell>
                      <TableCell className="font-mono">{m.quantity_after}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{m.notes || "-"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="transfers">
          <Card>
            <CardContent className="pt-5 space-y-2">
              {transfers.map((tr) => (
                <div key={tr.id} className="flex items-center justify-between border rounded-lg p-3 text-sm">
                  <div>
                    <span className="font-mono font-semibold">{tr.transfer_number}</span>
                    <p className="text-xs text-muted-foreground">
                      {tr.from_branch?.name} → {tr.to_branch?.name}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">{tr.status}</Badge>
                    {tr.status !== "received" && (
                      <Button size="sm" onClick={() => handleCompleteTransfer(tr.id)}>
                        Confirm Receipt
                      </Button>
                    )}
                  </div>
                </div>
              ))}
              {transfers.length === 0 && (
                <p className="text-xs text-muted-foreground text-center py-6">No inter-branch stock transfers yet.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Add Product / Tyre Modal */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Package className="h-5 w-5 text-primary" /> Add Product or Tyre SKU
            </DialogTitle>
            <DialogDescription>Configure HSN/GST, reorder level, barcode, and tyre batch metadata.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddProduct} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Category *</Label>
                <Select value={prodForm.category} onValueChange={(v) => setProdForm({ ...prodForm, category: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {INVENTORY_CATEGORIES.map((c) => (
                      <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Product Name *</Label>
                <Input
                  required
                  value={prodForm.name}
                  onChange={(e) => setProdForm({ ...prodForm, name: e.target.value })}
                  placeholder="MRF Wanderer 215/60 R17"
                />
              </div>
              <div className="space-y-1.5">
                <Label>SKU *</Label>
                <Input
                  required
                  value={prodForm.sku}
                  onChange={(e) => setProdForm({ ...prodForm, sku: e.target.value.toUpperCase() })}
                  className="font-mono uppercase"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Barcode (Scan or Enter)</Label>
                <Input
                  value={prodForm.barcode}
                  onChange={(e) => setProdForm({ ...prodForm, barcode: e.target.value })}
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Purchase Price (₹)</Label>
                <Input
                  type="number"
                  value={prodForm.purchase_price}
                  onChange={(e) => setProdForm({ ...prodForm, purchase_price: Number(e.target.value) })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Selling Price (₹ excl. GST)</Label>
                <Input
                  type="number"
                  value={prodForm.selling_price}
                  onChange={(e) => setProdForm({ ...prodForm, selling_price: Number(e.target.value) })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>HSN Code & GST %</Label>
                <div className="flex gap-2">
                  <Input value={prodForm.hsn_code} onChange={(e) => setProdForm({ ...prodForm, hsn_code: e.target.value })} />
                  <Input type="number" className="w-24" value={prodForm.gst_rate} onChange={(e) => setProdForm({ ...prodForm, gst_rate: Number(e.target.value) })} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Initial Qty / Reorder Level</Label>
                <div className="flex gap-2">
                  <Input type="number" value={prodForm.initial_qty} onChange={(e) => setProdForm({ ...prodForm, initial_qty: Number(e.target.value) })} />
                  <Input type="number" value={prodForm.reorder_level} onChange={(e) => setProdForm({ ...prodForm, reorder_level: Number(e.target.value) })} />
                </div>
              </div>
            </div>

            {prodForm.category === "car_tyres" && (
              <div className="border rounded-lg p-3 space-y-2 bg-muted/20">
                <p className="text-xs font-semibold">Tyre Specifications & Batch</p>
                <div className="grid gap-2 sm:grid-cols-3">
                  <Input placeholder="Brand (MRF)" value={prodForm.brand} onChange={(e) => setProdForm({ ...prodForm, brand: e.target.value })} />
                  <Input placeholder="Model" value={prodForm.model} onChange={(e) => setProdForm({ ...prodForm, model: e.target.value })} />
                  <Input placeholder="Batch / DOT" value={prodForm.batch_number} onChange={(e) => setProdForm({ ...prodForm, batch_number: e.target.value })} />
                  <Input type="number" placeholder="Width (215)" value={prodForm.width} onChange={(e) => setProdForm({ ...prodForm, width: Number(e.target.value) })} />
                  <Input type="number" placeholder="Aspect (60)" value={prodForm.aspect_ratio} onChange={(e) => setProdForm({ ...prodForm, aspect_ratio: Number(e.target.value) })} />
                  <Input type="number" placeholder="Rim (17)" value={prodForm.rim_diameter} onChange={(e) => setProdForm({ ...prodForm, rim_diameter: Number(e.target.value) })} />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save Product
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Stock Adjustment / Damage / Physical Verification Modal */}
      <Dialog open={Boolean(adjustTarget)} onOpenChange={(o) => !o && setAdjustTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Adjust / Audit Stock — {adjustTarget?.name}</DialogTitle>
            <DialogDescription>Current available quantity: {adjustTarget?.available_qty}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAdjustStock} className="space-y-3">
            <div className="space-y-1.5">
              <Label>Movement Type</Label>
              <Select
                value={adjustForm.movement_type}
                onValueChange={(v) => setAdjustForm({ ...adjustForm, movement_type: v })}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="adjustment">Manual Stock Adjustment</SelectItem>
                  <SelectItem value="physical_audit">Physical Stock Verification</SelectItem>
                  <SelectItem value="damage">Damaged / Scrap Stock (-)</SelectItem>
                  <SelectItem value="sales_return">Customer Sales Return (+)</SelectItem>
                  <SelectItem value="purchase_return">Purchase Return to Supplier (-)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Quantity Delta (e.g. +5 or -2)</Label>
              <Input
                type="number"
                required
                value={adjustForm.quantity_delta}
                onChange={(e) => setAdjustForm({ ...adjustForm, quantity_delta: Number(e.target.value) })}
              />
            </div>
            <div className="space-y-1.5">
              <Label>Audit / Reason Notes</Label>
              <Input
                value={adjustForm.notes}
                onChange={(e) => setAdjustForm({ ...adjustForm, notes: e.target.value })}
                placeholder="Monthly shelf audit"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setAdjustTarget(null)}>Cancel</Button>
              <Button type="submit" disabled={saving}>Apply Adjustment</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Inter-Branch Stock Transfer Modal */}
      <Dialog open={transferOpen} onOpenChange={setTransferOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Inter-Branch Stock Transfer</DialogTitle>
            <DialogDescription>Move tyres or parts atomically between workshop branches.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateTransfer} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>From Branch</Label>
                <Select value={transferForm.from_branch_id} onValueChange={(v) => setTransferForm({ ...transferForm, from_branch_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Source" /></SelectTrigger>
                  <SelectContent>
                    {branches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>To Branch</Label>
                <Select value={transferForm.to_branch_id} onValueChange={(v) => setTransferForm({ ...transferForm, to_branch_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Destination" /></SelectTrigger>
                  <SelectContent>
                    {branches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Product</Label>
              <Select value={transferForm.product_id} onValueChange={(v) => setTransferForm({ ...transferForm, product_id: v })}>
                <SelectTrigger><SelectValue placeholder="Select product..." /></SelectTrigger>
                <SelectContent>
                  {products.map((p) => <SelectItem key={p.id} value={p.id}>{p.name} ({p.available_qty})</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Quantity</Label>
              <Input type="number" min={1} value={transferForm.quantity} onChange={(e) => setTransferForm({ ...transferForm, quantity: Number(e.target.value) })} />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setTransferOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>Create Transfer</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
