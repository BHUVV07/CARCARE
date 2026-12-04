"use client";

import React, { useEffect, useState, useCallback, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Search, Plus, Car, Share2, ArrowLeftRight, Eye, Check, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDisplayRegNumber, formatINR } from "@/lib/utils";

interface VehicleRow {
  id: string;
  customer_id: string;
  registration_number: string;
  manufacturer: string;
  model: string;
  variant: string | null;
  fuel_type: string;
  manufacturing_year: number | null;
  vehicle_category: string;
  current_odometer: number;
  tyre_spec_front: string | null;
  tyre_spec_rear: string | null;
  vin: string | null;
  share_token: string;
  customers: { id: string; full_name: string; mobile: string } | null;
}

function VehiclesPageInner() {
  const searchParams = useSearchParams();
  const [q, setQ] = useState(searchParams.get("q") || "");
  const [vehicles, setVehicles] = useState<VehicleRow[]>([]);
  const [customers, setCustomers] = useState<Array<{ id: string; full_name: string; mobile: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [form, setForm] = useState({
    customer_id: "",
    registration_number: "",
    manufacturer: "",
    model: "",
    variant: "",
    fuel_type: "petrol",
    manufacturing_year: 2023,
    vehicle_category: "suv",
    current_odometer: 0,
    tyre_spec_front: "215/60 R17",
    tyre_spec_rear: "215/60 R17",
    vin: "",
  });

  const [detailOpen, setDetailOpen] = useState(false);
  const [detail, setDetail] = useState<{
    vehicle: VehicleRow;
    serviceHistory: Array<{ id: string; service_date: string; odometer_reading: number; services_summary: Array<{ description: string }>; total_amount: number }>;
    odometerLogs: Array<{ id: string; odometer_reading: number; source: string; recorded_at: string }>;
    invoices: Array<{ id: string; invoice_number: string; invoice_date: string; grand_total: number; payment_status: string }>;
    alignmentRecords: Array<{ id: string; created_at: string; odometer_reading: number; alignment_status: string; technician_observations: string | null }>;
    tyreReplacements: Array<{ id: string; fitted_at: string; position: string; new_tyre_brand: string; new_tyre_size: string; dot_batch: string | null; odometer_at_fitment: number }>;
    ownershipHistory: Array<{ id: string; transferred_at: string; prev: { full_name: string } | null; next: { full_name: string } | null }>;
  } | null>(null);

  const [transferCustomerId, setTransferCustomerId] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [vRes, cRes] = await Promise.all([
        fetch(`/api/vehicles?q=${encodeURIComponent(q)}`),
        fetch("/api/customers"),
      ]);
      if (vRes.ok) {
        const d = await vRes.json();
        setVehicles(d.vehicles || []);
      }
      if (cRes.ok) {
        const d = await cRes.json();
        setCustomers(d.customers || []);
      }
    } finally {
      setLoading(false);
    }
  }, [q]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/vehicles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || "Failed to register vehicle");
        return;
      }
      setModalOpen(false);
      await loadData();
    } finally {
      setSaving(false);
    }
  };

  const openProfile = async (id: string) => {
    const res = await fetch(`/api/vehicles?id=${id}`);
    if (res.ok) {
      setDetail(await res.json());
      setDetailOpen(true);
    }
  };

  const handleOwnershipTransfer = async () => {
    if (!detail || !transferCustomerId) return;
    const res = await fetch("/api/vehicles", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: detail.vehicle.id,
        transfer_to_customer_id: transferCustomerId,
      }),
    });
    if (res.ok) {
      await openProfile(detail.vehicle.id);
      await loadData();
      setTransferCustomerId("");
    }
  };

  const copyShareUrl = (token: string, id: string) => {
    const url = `${window.location.origin}/history/${token}`;
    navigator.clipboard.writeText(url);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Vehicles & Digital Service History</h1>
          <p className="text-xs text-muted-foreground">
            Search by registration number or mobile, track odometer history, tyre specs, and ownership transfers
          </p>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" /> Add Vehicle
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="relative max-w-md w-full">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search registration (MH12TR4821), model, or customer mobile..."
              className="pl-8"
            />
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Reg. Number</TableHead>
                <TableHead>Vehicle</TableHead>
                <TableHead>Owner</TableHead>
                <TableHead>Fuel & Category</TableHead>
                <TableHead>Odometer</TableHead>
                <TableHead>Tyre Spec</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                    Loading vehicles...
                  </TableCell>
                </TableRow>
              ) : vehicles.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                    No vehicles registered yet.
                  </TableCell>
                </TableRow>
              ) : (
                vehicles.map((v) => (
                  <TableRow key={v.id}>
                    <TableCell>
                      <span className="font-mono font-bold px-2 py-1 rounded bg-muted border text-xs">
                        {formatDisplayRegNumber(v.registration_number)}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">
                        {v.manufacturer} {v.model}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {v.variant || "-"} {v.manufacturing_year ? `• ${v.manufacturing_year}` : ""}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm font-medium">{v.customers?.full_name}</div>
                      <div className="text-xs font-mono text-muted-foreground">{v.customers?.mobile}</div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="capitalize mr-1">
                        {v.fuel_type}
                      </Badge>
                      <Badge variant="secondary" className="capitalize">
                        {v.vehicle_category.replace("_", " ")}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono">
                      {v.current_odometer.toLocaleString("en-IN")} km
                    </TableCell>
                    <TableCell className="font-mono text-xs">{v.tyre_spec_front || "-"}</TableCell>
                    <TableCell className="text-right space-x-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => copyShareUrl(v.share_token, v.id)}
                        title="Copy Shareable Digital History Link"
                      >
                        {copiedId === v.id ? (
                          <Check className="h-4 w-4 text-emerald-500" />
                        ) : (
                          <Share2 className="h-4 w-4" />
                        )}
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => openProfile(v.id)} title="Vehicle Service Record">
                        <Eye className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Add Vehicle Dialog */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Register Vehicle</DialogTitle>
            <DialogDescription>Link a vehicle to an existing customer profile.</DialogDescription>
          </DialogHeader>
          {error && <p className="text-xs text-destructive bg-destructive/10 p-2 rounded">{error}</p>}
          <form onSubmit={handleSave} className="space-y-3">
            <div className="space-y-1.5">
              <Label>Customer *</Label>
              <Select value={form.customer_id} onValueChange={(v) => setForm({ ...form, customer_id: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="Select customer..." />
                </SelectTrigger>
                <SelectContent>
                  {customers.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.full_name} ({c.mobile})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Registration Number *</Label>
                <Input
                  required
                  value={form.registration_number}
                  onChange={(e) => setForm({ ...form, registration_number: e.target.value.toUpperCase() })}
                  placeholder="MH12AB1234"
                  className="font-mono uppercase"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Manufacturer *</Label>
                <Input
                  required
                  value={form.manufacturer}
                  onChange={(e) => setForm({ ...form, manufacturer: e.target.value })}
                  placeholder="Maruti Suzuki / Hyundai / Tata"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Model *</Label>
                <Input
                  required
                  value={form.model}
                  onChange={(e) => setForm({ ...form, model: e.target.value })}
                  placeholder="Creta / Swift / Nexon"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Variant</Label>
                <Input
                  value={form.variant}
                  onChange={(e) => setForm({ ...form, variant: e.target.value })}
                  placeholder="SX(O)"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Fuel Type</Label>
                <Select value={form.fuel_type} onValueChange={(v) => setForm({ ...form, fuel_type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="petrol">Petrol</SelectItem>
                    <SelectItem value="diesel">Diesel</SelectItem>
                    <SelectItem value="cng">CNG</SelectItem>
                    <SelectItem value="electric">Electric</SelectItem>
                    <SelectItem value="hybrid">Hybrid</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Vehicle Category</Label>
                <Select value={form.vehicle_category} onValueChange={(v) => setForm({ ...form, vehicle_category: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="hatchback">Hatchback</SelectItem>
                    <SelectItem value="sedan">Sedan</SelectItem>
                    <SelectItem value="suv">SUV</SelectItem>
                    <SelectItem value="muv">MUV</SelectItem>
                    <SelectItem value="luxury">Luxury</SelectItem>
                    <SelectItem value="commercial">Commercial</SelectItem>
                    <SelectItem value="two_wheeler">Two Wheeler</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Manufacturing Year</Label>
                <Input
                  type="number"
                  value={form.manufacturing_year}
                  onChange={(e) => setForm({ ...form, manufacturing_year: Number(e.target.value) })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Current Odometer (km)</Label>
                <Input
                  type="number"
                  value={form.current_odometer}
                  onChange={(e) => setForm({ ...form, current_odometer: Number(e.target.value) })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Tyre Specification (Front)</Label>
                <Input
                  value={form.tyre_spec_front}
                  onChange={(e) => setForm({ ...form, tyre_spec_front: e.target.value })}
                  placeholder="215/60 R17"
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label>VIN / Chassis (Optional)</Label>
                <Input
                  value={form.vin}
                  onChange={(e) => setForm({ ...form, vin: e.target.value.toUpperCase() })}
                  className="font-mono uppercase"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving || !form.customer_id}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Vehicle
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Permanent Vehicle Service Record Dialog */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-4xl">
          {detail && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Car className="h-5 w-5 text-primary" />
                  <span className="font-mono">{formatDisplayRegNumber(detail.vehicle.registration_number)}</span>
                  <span>— {detail.vehicle.manufacturer} {detail.vehicle.model}</span>
                </DialogTitle>
                <DialogDescription>
                  Owner: {detail.vehicle.customers?.full_name} ({detail.vehicle.customers?.mobile}) •
                  Odometer: {detail.vehicle.current_odometer.toLocaleString("en-IN")} km •
                  Tyre Spec: {detail.vehicle.tyre_spec_front || "N/A"}
                </DialogDescription>
              </DialogHeader>

              <Tabs defaultValue="history">
                <TabsList className="grid grid-cols-5 w-full">
                  <TabsTrigger value="history">Service History</TabsTrigger>
                  <TabsTrigger value="alignment">Alignment ({detail.alignmentRecords.length})</TabsTrigger>
                  <TabsTrigger value="tyres">Tyres ({detail.tyreReplacements.length})</TabsTrigger>
                  <TabsTrigger value="odometer">Odometer ({detail.odometerLogs.length})</TabsTrigger>
                  <TabsTrigger value="ownership">Ownership</TabsTrigger>
                </TabsList>

                <TabsContent value="history" className="space-y-2">
                  {detail.serviceHistory.map((h) => (
                    <div key={h.id} className="border rounded-lg p-3 text-xs space-y-1">
                      <div className="flex justify-between font-semibold">
                        <span>{h.service_date} • {h.odometer_reading.toLocaleString("en-IN")} km</span>
                        <span className="font-mono text-primary">{formatINR(h.total_amount)}</span>
                      </div>
                      <p className="text-muted-foreground">
                        {(h.services_summary || []).map((s) => s.description).join(", ") || "Service visit"}
                      </p>
                    </div>
                  ))}
                  {detail.serviceHistory.length === 0 && (
                    <p className="text-xs text-muted-foreground py-6 text-center">No completed service records yet.</p>
                  )}
                </TabsContent>

                <TabsContent value="alignment" className="space-y-2">
                  {detail.alignmentRecords.map((a) => (
                    <div key={a.id} className="border rounded-lg p-3 text-xs flex justify-between items-center">
                      <div>
                        <p className="font-semibold">
                          {a.created_at.slice(0, 10)} • {a.odometer_reading.toLocaleString("en-IN")} km
                        </p>
                        <p className="text-muted-foreground">{a.technician_observations || "Alignment completed"}</p>
                      </div>
                      <Badge variant="outline">{a.alignment_status.replace(/_/g, " ")}</Badge>
                    </div>
                  ))}
                  {detail.alignmentRecords.length === 0 && (
                    <p className="text-xs text-muted-foreground py-6 text-center">No alignment records yet.</p>
                  )}
                </TabsContent>

                <TabsContent value="tyres" className="space-y-2">
                  {detail.tyreReplacements.map((t) => (
                    <div key={t.id} className="border rounded-lg p-3 text-xs flex justify-between">
                      <div>
                        <p className="font-semibold">{t.new_tyre_brand} ({t.new_tyre_size})</p>
                        <p className="text-muted-foreground">
                          Position: {t.position.replace("_", " ")} • Fitted on {t.fitted_at} at {t.odometer_at_fitment} km
                        </p>
                      </div>
                      <Badge variant="secondary">DOT: {t.dot_batch || "N/A"}</Badge>
                    </div>
                  ))}
                  {detail.tyreReplacements.length === 0 && (
                    <p className="text-xs text-muted-foreground py-6 text-center">No tyre replacements recorded.</p>
                  )}
                </TabsContent>

                <TabsContent value="odometer" className="space-y-2">
                  {detail.odometerLogs.map((o) => (
                    <div key={o.id} className="flex justify-between border rounded-lg p-2.5 text-xs">
                      <span className="font-mono font-semibold">{o.odometer_reading.toLocaleString("en-IN")} km</span>
                      <span className="text-muted-foreground capitalize">
                        {o.source.replace("_", " ")} • {o.recorded_at.slice(0, 10)}
                      </span>
                    </div>
                  ))}
                </TabsContent>

                <TabsContent value="ownership" className="space-y-3">
                  <div className="border rounded-lg p-3 space-y-2">
                    <Label className="flex items-center gap-1.5">
                      <ArrowLeftRight className="h-3.5 w-3.5 text-primary" /> Transfer Vehicle Ownership
                    </Label>
                    <div className="flex gap-2">
                      <Select value={transferCustomerId} onValueChange={setTransferCustomerId}>
                        <SelectTrigger className="flex-1">
                          <SelectValue placeholder="Select new owner..." />
                        </SelectTrigger>
                        <SelectContent>
                          {customers.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.full_name} ({c.mobile})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button onClick={handleOwnershipTransfer} disabled={!transferCustomerId}>
                        Transfer
                      </Button>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {detail.ownershipHistory.map((oh) => (
                      <div key={oh.id} className="border rounded p-2.5 text-xs flex justify-between">
                        <span>
                          {oh.prev?.full_name || "Initial"} → <strong>{oh.next?.full_name}</strong>
                        </span>
                        <span className="text-muted-foreground">{oh.transferred_at.slice(0, 10)}</span>
                      </div>
                    ))}
                  </div>
                </TabsContent>
              </Tabs>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function VehiclesPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading vehicles...</div>}>
      <VehiclesPageInner />
    </Suspense>
  );
}
