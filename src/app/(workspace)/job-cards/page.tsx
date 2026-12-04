"use client";

import React, { useEffect, useState, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Plus,
  Wrench,
  Printer,
  Share2,
  Check,
  ReceiptIndianRupee,
  AlertTriangle,
  Loader2,
  UserPlus,
} from "lucide-react";
import { useWorkspace } from "@/components/layout/app-shell";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { JOB_CARD_STATUSES, formatDisplayRegNumber, formatINR } from "@/lib/utils";

interface JobCardRow {
  id: string;
  job_number: string;
  branch_id: string;
  status: string;
  priority: string;
  odometer_reading: number;
  fuel_level: string;
  vehicle_condition: string | null;
  existing_damage_notes: string | null;
  damage_markers: Array<{ zone: string; severity: string; note: string }>;
  customer_complaints: string | null;
  technician_observations: string | null;
  customer_approval_status: string;
  approval_token: string;
  estimated_total: number;
  created_at: string;
  customers: { id: string; full_name: string; mobile: string } | null;
  vehicles: { id: string; registration_number: string; manufacturer: string; model: string } | null;
  employees: { id: string; full_name: string } | null;
  job_card_services: Array<{ id: string; service_name: string; quantity: number; total_amount: number }>;
  job_card_parts: Array<{ id: string; product_name: string; quantity: number; total_amount: number }>;
}

const DAMAGE_ZONES = [
  "Front Bumper",
  "Bonnet / Hood",
  "Left Fender / Doors",
  "Right Fender / Doors",
  "Rear Bumper",
  "Windshield / Glass",
  "Alloy / Wheel Rim",
];

function JobCardsPageInner() {
  const { selectedBranchId, session } = useWorkspace();
  const searchParams = useSearchParams();
  const [statusFilter, setStatusFilter] = useState("all");
  const [jobCards, setJobCards] = useState<JobCardRow[]>([]);
  const [customers, setCustomers] = useState<Array<{ id: string; full_name: string; mobile: string }>>([]);
  const [vehicles, setVehicles] = useState<Array<{ id: string; customer_id: string; registration_number: string; manufacturer: string; model: string; current_odometer: number }>>([]);
  const [services, setServices] = useState<Array<{ id: string; name: string; sac_code: string; base_price: number; gst_rate: number }>>([]);
  const [employees, setEmployees] = useState<Array<{ id: string; full_name: string; role_code: string }>>([]);
  const [loading, setLoading] = useState(true);

  const [createOpen, setCreateOpen] = useState(searchParams.get("new") === "1");
  const [activeJob, setActiveJob] = useState<JobCardRow | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Quick inline customer registration inside Job Card intake
  const [quickCustOpen, setQuickCustOpen] = useState(false);
  const [quickCust, setQuickCust] = useState({
    full_name: "",
    mobile: "",
    registration_number: "",
    manufacturer: "",
    model: "",
    current_odometer: 0,
  });

  const [form, setForm] = useState({
    customer_id: "",
    vehicle_id: "",
    odometer_reading: 0,
    fuel_level: "half",
    vehicle_condition: "Normal wear, exterior checked",
    existing_damage_notes: "",
    customer_complaints: "",
    technician_observations: "",
    priority: "normal",
    assigned_technician_id: "",
    damage_markers: [] as Array<{ zone: string; severity: "minor" | "moderate" | "major"; note: string }>,
    selectedServiceIds: [] as string[],
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (selectedBranchId) qs.set("branchId", selectedBranchId);
      if (statusFilter !== "all") qs.set("status", statusFilter);

      const [jcRes, cRes, vRes, sRes, eRes] = await Promise.all([
        fetch(`/api/job-cards?${qs.toString()}`),
        fetch("/api/customers"),
        fetch("/api/vehicles"),
        fetch("/api/services"),
        fetch("/api/employees"),
      ]);

      if (jcRes.ok) setJobCards((await jcRes.json()).jobCards || []);
      if (cRes.ok) setCustomers((await cRes.json()).customers || []);
      if (vRes.ok) setVehicles((await vRes.json()).vehicles || []);
      if (sRes.ok) setServices((await sRes.json()).services || []);
      if (eRes.ok) setEmployees((await eRes.json()).employees || []);
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId, statusFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const customerVehicles = vehicles.filter((v) => v.customer_id === form.customer_id);

  const handleQuickCustomerVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const cRes = await fetch("/api/customers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        full_name: quickCust.full_name,
        mobile: quickCust.mobile,
      }),
    });
    const cData = await cRes.json();
    if (!cRes.ok) {
      setError(cData.error || "Failed to register customer");
      return;
    }

    const vRes = await fetch("/api/vehicles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customer_id: cData.customer.id,
        registration_number: quickCust.registration_number,
        manufacturer: quickCust.manufacturer,
        model: quickCust.model,
        current_odometer: quickCust.current_odometer,
      }),
    });
    const vData = await vRes.json();
    if (!vRes.ok) {
      setError(vData.error || "Customer created, but failed to register vehicle");
      return;
    }

    await loadAll();
    setForm((prev) => ({
      ...prev,
      customer_id: cData.customer.id,
      vehicle_id: vData.vehicle.id,
      odometer_reading: quickCust.current_odometer,
    }));
    setQuickCustOpen(false);
  };

  const toggleService = (id: string) => {
    setForm((prev) => ({
      ...prev,
      selectedServiceIds: prev.selectedServiceIds.includes(id)
        ? prev.selectedServiceIds.filter((s) => s !== id)
        : [...prev.selectedServiceIds, id],
    }));
  };

  const toggleDamageZone = (zone: string) => {
    setForm((prev) => {
      const exists = prev.damage_markers.find((m) => m.zone === zone);
      if (exists) {
        return { ...prev, damage_markers: prev.damage_markers.filter((m) => m.zone !== zone) };
      }
      return {
        ...prev,
        damage_markers: [...prev.damage_markers, { zone, severity: "minor", note: "Scratch / dent noted" }],
      };
    });
  };

  const handleCreateJobCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const chosenServices = services
        .filter((s) => form.selectedServiceIds.includes(s.id))
        .map((s) => ({
          service_id: s.id,
          service_name: s.name,
          sac_code: s.sac_code,
          quantity: 1,
          unit_price: s.base_price,
          discount_amount: 0,
          gst_rate: s.gst_rate,
        }));

      const res = await fetch("/api/job-cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branch_id: selectedBranchId && selectedBranchId !== "all" ? selectedBranchId : undefined,
          customer_id: form.customer_id,
          vehicle_id: form.vehicle_id,
          odometer_reading: form.odometer_reading,
          fuel_level: form.fuel_level,
          vehicle_condition: form.vehicle_condition,
          existing_damage_notes: form.existing_damage_notes,
          damage_markers: form.damage_markers,
          customer_complaints: form.customer_complaints,
          technician_observations: form.technician_observations,
          priority: form.priority,
          assigned_technician_id: form.assigned_technician_id || null,
          services: chosenServices,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || "Failed to generate job card");
        return;
      }
      setCreateOpen(false);
      await loadAll();
    } finally {
      setSaving(false);
    }
  };

  const updateJobStatus = async (id: string, status: string) => {
    const res = await fetch("/api/job-cards", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) {
      await loadAll();
      if (activeJob?.id === id) {
        setActiveJob((prev) => (prev ? { ...prev, status } : null));
      }
    }
  };

  const copyApprovalUrl = (token: string, id: string) => {
    navigator.clipboard.writeText(`${window.location.origin}/approve/${token}`);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Workshop Job Cards</h1>
          <p className="text-xs text-muted-foreground">
            Vehicle check-in, scratch/damage logging, technician bay tracking, printable cards & customer approvals
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" /> New Job Card Intake
        </Button>
      </div>

      {/* Status Filter Pills */}
      <div className="no-print flex flex-wrap gap-2">
        <Button
          size="sm"
          variant={statusFilter === "all" ? "default" : "outline"}
          onClick={() => setStatusFilter("all")}
        >
          All ({jobCards.length})
        </Button>
        {JOB_CARD_STATUSES.map((st) => (
          <Button
            key={st.value}
            size="sm"
            variant={statusFilter === st.value ? "default" : "outline"}
            onClick={() => setStatusFilter(st.value)}
            className="text-xs"
          >
            {st.label}
          </Button>
        ))}
      </div>

      {/* Job Cards Grid */}
      {loading ? (
        <Card className="p-8 text-center text-sm text-muted-foreground">Loading workshop bay jobs...</Card>
      ) : jobCards.length === 0 ? (
        <Card className="p-10 text-center text-sm text-muted-foreground">
          No job cards matching filter. Click &ldquo;New Job Card Intake&rdquo; when a vehicle enters the workshop.
        </Card>
      ) : (
        <div className="no-print grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {jobCards.map((jc) => {
            const statusMeta = JOB_CARD_STATUSES.find((s) => s.value === jc.status);
            return (
              <Card key={jc.id} className="flex flex-col justify-between hover:border-primary/40 transition-colors">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs text-muted-foreground">{jc.job_number}</span>
                      <CardTitle className="text-base mt-0.5 font-mono">
                        {jc.vehicles ? formatDisplayRegNumber(jc.vehicles.registration_number) : "-"}
                      </CardTitle>
                      <CardDescription>
                        {jc.vehicles?.manufacturer} {jc.vehicles?.model} •{" "}
                        {jc.odometer_reading.toLocaleString("en-IN")} km
                      </CardDescription>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className={`text-[10px] px-2 py-0.5 rounded-full border ${statusMeta?.color || ""}`}>
                        {statusMeta?.label || jc.status}
                      </span>
                      {jc.priority !== "normal" && (
                        <Badge variant="destructive" className="text-[10px] uppercase">
                          {jc.priority}
                        </Badge>
                      )}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Customer:</span>
                      <span className="font-medium">
                        {jc.customers?.full_name} ({jc.customers?.mobile})
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Technician:</span>
                      <span>{jc.employees?.full_name || "Unassigned"}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Approval:</span>
                      <Badge
                        variant={
                          jc.customer_approval_status === "approved"
                            ? "success"
                            : jc.customer_approval_status === "rejected"
                            ? "destructive"
                            : "warning"
                        }
                        className="text-[10px]"
                      >
                        {jc.customer_approval_status}
                      </Badge>
                    </div>
                    <div className="flex justify-between pt-1 border-t">
                      <span className="text-muted-foreground">Estimate:</span>
                      <span className="font-mono font-bold text-primary">{formatINR(jc.estimated_total)}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1">
                    {(jc.job_card_services || []).slice(0, 3).map((s) => (
                      <Badge key={s.id} variant="secondary" className="text-[10px]">
                        {s.service_name}
                      </Badge>
                    ))}
                  </div>

                  <div className="space-y-2 pt-2 border-t">
                    <Select value={jc.status} onValueChange={(val) => updateJobStatus(jc.id, val)}>
                      <SelectTrigger className="h-8 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {JOB_CARD_STATUSES.map((st) => (
                          <SelectItem key={st.value} value={st.value}>
                            {st.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    <div className="flex items-center justify-between gap-1.5">
                      <Button variant="outline" size="sm" className="flex-1 text-xs" onClick={() => setActiveJob(jc)}>
                        <Printer className="h-3.5 w-3.5" /> Print / View
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-xs"
                        onClick={() => copyApprovalUrl(jc.approval_token, jc.id)}
                        title="Copy Customer Digital Approval Link"
                      >
                        {copiedId === jc.id ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Share2 className="h-3.5 w-3.5" />}
                      </Button>
                      <Link href={`/billing?jobCardId=${jc.id}`}>
                        <Button size="sm" className="text-xs">
                          <ReceiptIndianRupee className="h-3.5 w-3.5" /> Bill
                        </Button>
                      </Link>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Create Job Card Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Wrench className="h-5 w-5 text-primary" /> Workshop Vehicle Intake — New Job Card
            </DialogTitle>
            <DialogDescription>
              Select customer & vehicle, record odometer & existing scratches, select services, and assign technician.
            </DialogDescription>
          </DialogHeader>

          {error && <p className="text-xs text-destructive bg-destructive/10 p-2 rounded">{error}</p>}

          {quickCustOpen ? (
            <form onSubmit={handleQuickCustomerVehicle} className="space-y-3 border rounded-lg p-4 bg-muted/20">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold">Quick Register Customer & Vehicle</h4>
                <Button type="button" variant="ghost" size="sm" onClick={() => setQuickCustOpen(false)}>
                  Back
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  required
                  placeholder="Customer Full Name"
                  value={quickCust.full_name}
                  onChange={(e) => setQuickCust({ ...quickCust, full_name: e.target.value })}
                />
                <Input
                  required
                  placeholder="10-digit Mobile"
                  value={quickCust.mobile}
                  onChange={(e) => setQuickCust({ ...quickCust, mobile: e.target.value })}
                />
                <Input
                  required
                  placeholder="Reg No (MH12AB1234)"
                  className="font-mono uppercase"
                  value={quickCust.registration_number}
                  onChange={(e) => setQuickCust({ ...quickCust, registration_number: e.target.value.toUpperCase() })}
                />
                <Input
                  required
                  placeholder="Manufacturer (e.g. Hyundai)"
                  value={quickCust.manufacturer}
                  onChange={(e) => setQuickCust({ ...quickCust, manufacturer: e.target.value })}
                />
                <Input
                  required
                  placeholder="Model (e.g. Creta)"
                  value={quickCust.model}
                  onChange={(e) => setQuickCust({ ...quickCust, model: e.target.value })}
                />
                <Input
                  type="number"
                  placeholder="Odometer (km)"
                  value={quickCust.current_odometer}
                  onChange={(e) => setQuickCust({ ...quickCust, current_odometer: Number(e.target.value) })}
                />
              </div>
              <Button type="submit" size="sm">Save & Select</Button>
            </form>
          ) : (
            <form onSubmit={handleCreateJobCard} className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="grid gap-3 sm:grid-cols-2 flex-1">
                  <div className="space-y-1.5">
                    <Label>1. Select Customer *</Label>
                    <Select
                      value={form.customer_id}
                      onValueChange={(v) => setForm({ ...form, customer_id: v, vehicle_id: "" })}
                    >
                      <SelectTrigger><SelectValue placeholder="Choose customer..." /></SelectTrigger>
                      <SelectContent>
                        {customers.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.full_name} ({c.mobile})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>2. Select Vehicle *</Label>
                    <Select
                      value={form.vehicle_id}
                      onValueChange={(v) => {
                        const veh = vehicles.find((item) => item.id === v);
                        setForm({
                          ...form,
                          vehicle_id: v,
                          odometer_reading: veh?.current_odometer || form.odometer_reading,
                        });
                      }}
                    >
                      <SelectTrigger><SelectValue placeholder="Choose vehicle..." /></SelectTrigger>
                      <SelectContent>
                        {customerVehicles.map((v) => (
                          <SelectItem key={v.id} value={v.id}>
                            {formatDisplayRegNumber(v.registration_number)} — {v.manufacturer} {v.model}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-5"
                  onClick={() => setQuickCustOpen(true)}
                >
                  <UserPlus className="h-4 w-4" /> New
                </Button>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div className="space-y-1.5">
                  <Label>3. Odometer (km) *</Label>
                  <Input
                    type="number"
                    required
                    value={form.odometer_reading}
                    onChange={(e) => setForm({ ...form, odometer_reading: Number(e.target.value) })}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Fuel Level</Label>
                  <Select value={form.fuel_level} onValueChange={(v) => setForm({ ...form, fuel_level: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="reserve">Reserve</SelectItem>
                      <SelectItem value="quarter">1/4 Tank</SelectItem>
                      <SelectItem value="half">1/2 Tank</SelectItem>
                      <SelectItem value="three_quarter">3/4 Tank</SelectItem>
                      <SelectItem value="full">Full Tank</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Priority</Label>
                  <Select value={form.priority} onValueChange={(v) => setForm({ ...form, priority: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="normal">Normal</SelectItem>
                      <SelectItem value="urgent">Urgent</SelectItem>
                      <SelectItem value="vip">VIP</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Assign Technician</Label>
                  <Select
                    value={form.assigned_technician_id}
                    onValueChange={(v) => setForm({ ...form, assigned_technician_id: v })}
                  >
                    <SelectTrigger><SelectValue placeholder="Assign..." /></SelectTrigger>
                    <SelectContent>
                      {employees.map((emp) => (
                        <SelectItem key={emp.id} value={emp.id}>
                          {emp.full_name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label className="flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                  Existing Scratches / Body Damage Inspection Zones
                </Label>
                <div className="flex flex-wrap gap-1.5">
                  {DAMAGE_ZONES.map((zone) => {
                    const active = form.damage_markers.some((m) => m.zone === zone);
                    return (
                      <button
                        type="button"
                        key={zone}
                        onClick={() => toggleDamageZone(zone)}
                        className={`text-xs px-2.5 py-1 rounded-md border transition-colors ${
                          active
                            ? "bg-amber-500/20 border-amber-500 text-amber-500 font-medium"
                            : "bg-muted/30 border-border text-muted-foreground"
                        }`}
                      >
                        {zone}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Vehicle Condition & Damage Notes</Label>
                  <Textarea
                    value={form.existing_damage_notes}
                    onChange={(e) => setForm({ ...form, existing_damage_notes: e.target.value })}
                    placeholder="Record existing dents, missing wheel caps, valuables..."
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Customer Complaints / Technician Observations</Label>
                  <Textarea
                    value={form.customer_complaints}
                    onChange={(e) => setForm({ ...form, customer_complaints: e.target.value })}
                    placeholder="Steering pulling left, vibration at 80 km/h..."
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>Select Requested Services</Label>
                <div className="grid gap-2 sm:grid-cols-2 max-h-44 overflow-y-auto border rounded-lg p-2.5">
                  {services.map((srv) => {
                    const checked = form.selectedServiceIds.includes(srv.id);
                    return (
                      <button
                        type="button"
                        key={srv.id}
                        onClick={() => toggleService(srv.id)}
                        className={`flex items-center justify-between text-left text-xs p-2 rounded border transition-colors ${
                          checked ? "border-primary bg-primary/10 text-foreground" : "border-border/60"
                        }`}
                      >
                        <span className="font-medium truncate pr-2">{srv.name}</span>
                        <span className="font-mono shrink-0">{formatINR(srv.base_price)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={saving || !form.customer_id || !form.vehicle_id}>
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Generate Job Card
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Printable Job Card Modal */}
      <Dialog open={Boolean(activeJob)} onOpenChange={(o) => !o && setActiveJob(null)}>
        <DialogContent className="max-w-3xl print-surface">
          {activeJob && (
            <div className="space-y-4">
              <div className="flex items-start justify-between border-b pb-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-primary">
                    {session?.business.business_name || "TorqueGrid Workshop"} — JOB CARD
                  </p>
                  <h2 className="text-xl font-bold font-mono mt-1">{activeJob.job_number}</h2>
                  <p className="text-xs text-muted-foreground">
                    Created: {new Date(activeJob.created_at).toLocaleString("en-IN")}
                  </p>
                </div>
                <div className="no-print flex gap-2">
                  <Button size="sm" variant="outline" onClick={() => window.print()}>
                    <Printer className="h-4 w-4" /> Print Job Card
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs border rounded-lg p-3">
                <div>
                  <p className="text-muted-foreground">Customer</p>
                  <p className="font-semibold text-sm">{activeJob.customers?.full_name}</p>
                  <p className="font-mono">{activeJob.customers?.mobile}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Vehicle & Odometer</p>
                  <p className="font-semibold font-mono text-sm">
                    {activeJob.vehicles ? formatDisplayRegNumber(activeJob.vehicles.registration_number) : "-"}
                  </p>
                  <p>
                    {activeJob.vehicles?.manufacturer} {activeJob.vehicles?.model} •{" "}
                    {activeJob.odometer_reading.toLocaleString("en-IN")} km
                  </p>
                </div>
              </div>

              <div className="text-xs space-y-2">
                <p><strong>Complaints:</strong> {activeJob.customer_complaints || "None recorded"}</p>
                <p><strong>Damage / Scratches:</strong>{" "}
                  {activeJob.damage_markers?.map((m) => m.zone).join(", ") || activeJob.existing_damage_notes || "No prior damage noted"}
                </p>
              </div>

              <div className="border rounded-lg overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-muted">
                    <tr>
                      <th className="p-2 text-left">Service / Item</th>
                      <th className="p-2 text-right">Qty</th>
                      <th className="p-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(activeJob.job_card_services || []).map((s) => (
                      <tr key={s.id} className="border-t">
                        <td className="p-2">{s.service_name}</td>
                        <td className="p-2 text-right font-mono">{s.quantity}</td>
                        <td className="p-2 text-right font-mono">{formatINR(s.total_amount)}</td>
                      </tr>
                    ))}
                    {(activeJob.job_card_parts || []).map((p) => (
                      <tr key={p.id} className="border-t">
                        <td className="p-2">{p.product_name}</td>
                        <td className="p-2 text-right font-mono">{p.quantity}</td>
                        <td className="p-2 text-right font-mono">{formatINR(p.total_amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-between items-center pt-2 border-t text-sm font-bold">
                <span>Customer Approval: {activeJob.customer_approval_status.toUpperCase()}</span>
                <span className="font-mono text-primary">Estimated Total: {formatINR(activeJob.estimated_total)}</span>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function JobCardsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Loading job cards...</div>}>
      <JobCardsPageInner />
    </Suspense>
  );
}
