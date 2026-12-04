"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Gauge, Plus, Printer, Share2, Check, Loader2 } from "lucide-react";
import { useWorkspace } from "@/components/layout/app-shell";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDisplayRegNumber } from "@/lib/utils";

interface AlignmentReadings {
  front_left_camber: number;
  front_right_camber: number;
  rear_left_camber: number;
  rear_right_camber: number;
  front_left_toe: number;
  front_right_toe: number;
  rear_left_toe: number;
  rear_right_toe: number;
  caster_left: number;
  caster_right: number;
  thrust_angle: number;
}

interface AlignmentSpecs {
  front_camber_min: number;
  front_camber_max: number;
  rear_camber_min: number;
  rear_camber_max: number;
  front_toe_min: number;
  front_toe_max: number;
  rear_toe_min: number;
  rear_toe_max: number;
  caster_min: number;
  caster_max: number;
  thrust_max: number;
}

interface AlignmentRecordRow {
  id: string;
  odometer_reading: number;
  machine_source: string;
  before_readings: AlignmentReadings;
  after_readings: AlignmentReadings;
  manufacturer_specs: AlignmentSpecs;
  alignment_status: string;
  technician_observations: string | null;
  recommended_followup_date: string | null;
  recommended_followup_km: number | null;
  share_token: string;
  created_at: string;
  customers: { id: string; full_name: string; mobile: string } | null;
  vehicles: { id: string; registration_number: string; manufacturer: string; model: string } | null;
  employees: { id: string; full_name: string } | null;
}

const DEFAULT_READINGS: AlignmentReadings = {
  front_left_camber: -0.45,
  front_right_camber: -0.38,
  rear_left_camber: -1.05,
  rear_right_camber: -1.02,
  front_left_toe: 0.05,
  front_right_toe: 0.05,
  rear_left_toe: 0.1,
  rear_right_toe: 0.1,
  caster_left: 4.15,
  caster_right: 4.18,
  thrust_angle: 0.02,
};

const DEFAULT_SPECS: AlignmentSpecs = {
  front_camber_min: -0.8,
  front_camber_max: 0.2,
  rear_camber_min: -1.5,
  rear_camber_max: -0.3,
  front_toe_min: 0.0,
  front_toe_max: 0.12,
  rear_toe_min: 0.02,
  rear_toe_max: 0.18,
  caster_min: 3.2,
  caster_max: 5.2,
  thrust_max: 0.08,
};

function isInSpec(val: number, min: number, max: number) {
  return val >= min && val <= max;
}

export default function AlignmentPage() {
  const { selectedBranchId, session } = useWorkspace();
  const [records, setRecords] = useState<AlignmentRecordRow[]>([]);
  const [vehicles, setVehicles] = useState<Array<{ id: string; customer_id: string; registration_number: string; manufacturer: string; model: string; current_odometer: number }>>([]);
  const [employees, setEmployees] = useState<Array<{ id: string; full_name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [reportView, setReportView] = useState<AlignmentRecordRow | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [vehicleId, setVehicleId] = useState("");
  const [technicianId, setTechnicianId] = useState("");
  const [odometer, setOdometer] = useState(0);
  const [machineSource, setMachineSource] = useState("manual");
  const [status, setStatus] = useState("adjusted_to_spec");
  const [observations, setObservations] = useState("");
  const [followupDate, setFollowupDate] = useState(
    new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10)
  );
  const [followupKm] = useState(5000);
  const [treadFL, setTreadFL] = useState(5.5);
  const [treadFR, setTreadFR] = useState(5.5);
  const [treadRL, setTreadRL] = useState(6.0);
  const [treadRR, setTreadRR] = useState(6.0);

  const [before, setBefore] = useState<AlignmentReadings>({
    ...DEFAULT_READINGS,
    front_right_toe: -0.24,
    front_left_toe: 0.19,
    thrust_angle: 0.11,
  });
  const [after, setAfter] = useState<AlignmentReadings>(DEFAULT_READINGS);
  const [specs] = useState<AlignmentSpecs>(DEFAULT_SPECS);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const qs = selectedBranchId ? `?branchId=${selectedBranchId}` : "";
      const [aRes, vRes, eRes] = await Promise.all([
        fetch(`/api/alignment${qs}`),
        fetch("/api/vehicles"),
        fetch("/api/employees"),
      ]);
      if (aRes.ok) setRecords((await aRes.json()).records || []);
      if (vRes.ok) setVehicles((await vRes.json()).vehicles || []);
      if (eRes.ok) setEmployees((await eRes.json()).employees || []);
    } finally {
      setLoading(false);
    }
  }, [selectedBranchId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const selectedVehicle = vehicles.find((v) => v.id === vehicleId);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVehicle) return;
    setSaving(true);
    try {
      const res = await fetch("/api/alignment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branch_id: selectedBranchId && selectedBranchId !== "all" ? selectedBranchId : undefined,
          vehicle_id: selectedVehicle.id,
          customer_id: selectedVehicle.customer_id,
          technician_id: technicianId || null,
          odometer_reading: odometer,
          machine_source: machineSource,
          before_readings: before,
          after_readings: after,
          manufacturer_specs: specs,
          alignment_status: status,
          technician_observations: observations,
          recommended_followup_date: followupDate || null,
          recommended_followup_km: odometer + followupKm,
          tyre_tread_fl_mm: treadFL,
          tyre_tread_fr_mm: treadFR,
          tyre_tread_rl_mm: treadRL,
          tyre_tread_rr_mm: treadRR,
        }),
      });
      if (res.ok) {
        setCreateOpen(false);
        await loadAll();
      }
    } finally {
      setSaving(false);
    }
  };

  const copyReportLink = (token: string, id: string) => {
    navigator.clipboard.writeText(`${window.location.origin}/alignment-report/${token}`);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const READING_FIELDS: Array<{
    key: keyof AlignmentReadings;
    label: string;
    min: number;
    max: number;
    unit: string;
  }> = [
    { key: "front_left_camber", label: "Front-Left Camber", min: specs.front_camber_min, max: specs.front_camber_max, unit: "°" },
    { key: "front_right_camber", label: "Front-Right Camber", min: specs.front_camber_min, max: specs.front_camber_max, unit: "°" },
    { key: "rear_left_camber", label: "Rear-Left Camber", min: specs.rear_camber_min, max: specs.rear_camber_max, unit: "°" },
    { key: "rear_right_camber", label: "Rear-Right Camber", min: specs.rear_camber_min, max: specs.rear_camber_max, unit: "°" },
    { key: "front_left_toe", label: "Front-Left Toe", min: specs.front_toe_min, max: specs.front_toe_max, unit: "°" },
    { key: "front_right_toe", label: "Front-Right Toe", min: specs.front_toe_min, max: specs.front_toe_max, unit: "°" },
    { key: "rear_left_toe", label: "Rear-Left Toe", min: specs.rear_toe_min, max: specs.rear_toe_max, unit: "°" },
    { key: "rear_right_toe", label: "Rear-Right Toe", min: specs.rear_toe_min, max: specs.rear_toe_max, unit: "°" },
    { key: "caster_left", label: "Caster (Left)", min: specs.caster_min, max: specs.caster_max, unit: "°" },
    { key: "caster_right", label: "Caster (Right)", min: specs.caster_min, max: specs.caster_max, unit: "°" },
    { key: "thrust_angle", label: "Thrust Angle", min: -specs.thrust_max, max: specs.thrust_max, unit: "°" },
  ];

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">3D Wheel Alignment & Inspection</h1>
          <p className="text-xs text-muted-foreground">
            Before-and-after Camber, Toe, Caster & Thrust Angle logging, OEM tolerances, tyre tread inspection & shareable reports
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" /> Record Wheel Alignment
        </Button>
      </div>

      <Card className="no-print">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Gauge className="h-4 w-4 text-primary" /> Alignment History ({records.length})
          </CardTitle>
          <CardDescription>
            Supports manual bay entry and structured adapter ingestion for Hunter / John Bean / Bosch aligners
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date & Odo</TableHead>
                <TableHead>Vehicle & Owner</TableHead>
                <TableHead>Source</TableHead>
                <TableHead>Front Toe (After)</TableHead>
                <TableHead>Thrust Angle</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Report</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                    Loading alignment records...
                  </TableCell>
                </TableRow>
              ) : records.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                    No alignment readings recorded yet.
                  </TableCell>
                </TableRow>
              ) : (
                records.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <div className="text-xs font-medium">{r.created_at.slice(0, 10)}</div>
                      <div className="text-[11px] font-mono text-muted-foreground">
                        {r.odometer_reading.toLocaleString("en-IN")} km
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="font-mono font-bold text-xs">
                        {r.vehicles ? formatDisplayRegNumber(r.vehicles.registration_number) : "-"}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {r.vehicles?.manufacturer} {r.vehicles?.model} • {r.customers?.full_name}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="uppercase text-[10px]">
                        {r.machine_source.replace("_", " ")}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      L: {r.after_readings.front_left_toe}° | R: {r.after_readings.front_right_toe}°
                    </TableCell>
                    <TableCell className="font-mono text-xs">{r.after_readings.thrust_angle}°</TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          r.alignment_status === "within_spec" || r.alignment_status === "adjusted_to_spec"
                            ? "success"
                            : "warning"
                        }
                      >
                        {r.alignment_status.replace(/_/g, " ")}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right space-x-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => copyReportLink(r.share_token, r.id)}
                        title="Share Customer Report Link"
                      >
                        {copiedId === r.id ? (
                          <Check className="h-4 w-4 text-emerald-500" />
                        ) : (
                          <Share2 className="h-4 w-4" />
                        )}
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => setReportView(r)}>
                        <Printer className="h-3.5 w-3.5" /> Report
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* New Alignment Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>Record Wheel Alignment & Tyre Inspection</DialogTitle>
            <DialogDescription>
              Enter OEM specs alongside Before & After measurements. Out-of-spec values are highlighted automatically.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Vehicle *</Label>
                <Select
                  value={vehicleId}
                  onValueChange={(v) => {
                    setVehicleId(v);
                    const veh = vehicles.find((item) => item.id === v);
                    if (veh) setOdometer(veh.current_odometer);
                  }}
                >
                  <SelectTrigger><SelectValue placeholder="Select vehicle..." /></SelectTrigger>
                  <SelectContent>
                    {vehicles.map((v) => (
                      <SelectItem key={v.id} value={v.id}>
                        {formatDisplayRegNumber(v.registration_number)} — {v.manufacturer} {v.model}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Odometer (km) *</Label>
                <Input type="number" required value={odometer} onChange={(e) => setOdometer(Number(e.target.value))} />
              </div>
              <div className="space-y-1.5">
                <Label>Technician</Label>
                <Select value={technicianId} onValueChange={setTechnicianId}>
                  <SelectTrigger><SelectValue placeholder="Assign..." /></SelectTrigger>
                  <SelectContent>
                    {employees.map((emp) => (
                      <SelectItem key={emp.id} value={emp.id}>{emp.full_name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Data Source / Machine</Label>
                <Select value={machineSource} onValueChange={setMachineSource}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="manual">Manual Bay Entry</SelectItem>
                    <SelectItem value="hunter">Hunter Hawkeye (Adapter)</SelectItem>
                    <SelectItem value="john_bean">John Bean Visualiner</SelectItem>
                    <SelectItem value="bosch">Bosch FWA</SelectItem>
                    <SelectItem value="generic_api">Generic Machine API</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Alignment Status</Label>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="within_spec">Within OEM Spec</SelectItem>
                    <SelectItem value="adjusted_to_spec">Adjusted to Spec</SelectItem>
                    <SelectItem value="attention_required">Suspension Attention Required</SelectItem>
                    <SelectItem value="out_of_spec">Out of Spec</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Follow-up Date</Label>
                <Input type="date" value={followupDate} onChange={(e) => setFollowupDate(e.target.value)} />
              </div>
            </div>

            {/* Before & After Matrix */}
            <div className="border rounded-lg overflow-hidden">
              <table className="w-full text-xs">
                <thead className="bg-muted">
                  <tr>
                    <th className="p-2 text-left">Parameter</th>
                    <th className="p-2 text-left">OEM Range</th>
                    <th className="p-2 text-left">Before</th>
                    <th className="p-2 text-left">After</th>
                  </tr>
                </thead>
                <tbody>
                  {READING_FIELDS.map((f) => {
                    const bVal = before[f.key];
                    const aVal = after[f.key];
                    const bOk = isInSpec(bVal, f.min, f.max);
                    const aOk = isInSpec(aVal, f.min, f.max);
                    return (
                      <tr key={f.key} className="border-t">
                        <td className="p-2 font-medium">{f.label}</td>
                        <td className="p-2 font-mono text-muted-foreground">
                          {f.min}° to {f.max}°
                        </td>
                        <td className="p-1.5">
                          <Input
                            type="number"
                            step="0.01"
                            value={bVal}
                            onChange={(e) => setBefore({ ...before, [f.key]: Number(e.target.value) })}
                            className={`h-7 font-mono text-xs w-24 ${
                              bOk ? "border-emerald-500/40" : "border-red-500 text-red-400"
                            }`}
                          />
                        </td>
                        <td className="p-1.5">
                          <Input
                            type="number"
                            step="0.01"
                            value={aVal}
                            onChange={(e) => setAfter({ ...after, [f.key]: Number(e.target.value) })}
                            className={`h-7 font-mono text-xs w-24 ${
                              aOk ? "border-emerald-500 text-emerald-500" : "border-amber-500 text-amber-500"
                            }`}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Tyre Tread Inspection */}
            <div className="border rounded-lg p-3 space-y-2 bg-muted/20">
              <p className="text-xs font-semibold">Physical Tyre Tread Depth Inspection (mm)</p>
              <div className="grid grid-cols-4 gap-3">
                <div>
                  <Label>Front-Left (mm)</Label>
                  <Input type="number" step="0.1" value={treadFL} onChange={(e) => setTreadFL(Number(e.target.value))} />
                </div>
                <div>
                  <Label>Front-Right (mm)</Label>
                  <Input type="number" step="0.1" value={treadFR} onChange={(e) => setTreadFR(Number(e.target.value))} />
                </div>
                <div>
                  <Label>Rear-Left (mm)</Label>
                  <Input type="number" step="0.1" value={treadRL} onChange={(e) => setTreadRL(Number(e.target.value))} />
                </div>
                <div>
                  <Label>Rear-Right (mm)</Label>
                  <Input type="number" step="0.1" value={treadRR} onChange={(e) => setTreadRR(Number(e.target.value))} />
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Technician Observations</Label>
              <Textarea
                value={observations}
                onChange={(e) => setObservations(e.target.value)}
                placeholder="Tie-rod adjusted, steering centered, no suspension play observed..."
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving || !vehicleId}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Alignment Report
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Printable Alignment Report Dialog */}
      <Dialog open={Boolean(reportView)} onOpenChange={(o) => !o && setReportView(null)}>
        <DialogContent className="max-w-3xl print-surface">
          {reportView && (
            <div className="space-y-4">
              <div className="flex items-start justify-between border-b pb-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-primary">
                    {session?.business.business_name || "TorqueGrid"} — 3D WHEEL ALIGNMENT REPORT
                  </p>
                  <h2 className="text-xl font-bold font-mono mt-1">
                    {reportView.vehicles ? formatDisplayRegNumber(reportView.vehicles.registration_number) : "-"}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {reportView.vehicles?.manufacturer} {reportView.vehicles?.model} • Odometer:{" "}
                    {reportView.odometer_reading.toLocaleString("en-IN")} km • Date:{" "}
                    {reportView.created_at.slice(0, 10)}
                  </p>
                </div>
                <Button size="sm" variant="outline" className="no-print" onClick={() => window.print()}>
                  <Printer className="h-4 w-4" /> Print Report
                </Button>
              </div>

              <table className="w-full text-xs border">
                <thead className="bg-muted">
                  <tr>
                    <th className="p-2 text-left">Geometry Angle</th>
                    <th className="p-2 text-center">OEM Spec</th>
                    <th className="p-2 text-center">Before</th>
                    <th className="p-2 text-center">After</th>
                  </tr>
                </thead>
                <tbody>
                  {READING_FIELDS.map((f) => {
                    const sp = reportView.manufacturer_specs || DEFAULT_SPECS;
                    const min = f.key.includes("front") && f.key.includes("camber")
                      ? sp.front_camber_min
                      : f.key.includes("rear") && f.key.includes("camber")
                      ? sp.rear_camber_min
                      : f.key.includes("front") && f.key.includes("toe")
                      ? sp.front_toe_min
                      : f.key.includes("rear") && f.key.includes("toe")
                      ? sp.rear_toe_min
                      : f.key.includes("caster")
                      ? sp.caster_min
                      : -sp.thrust_max;
                    const max = f.key.includes("front") && f.key.includes("camber")
                      ? sp.front_camber_max
                      : f.key.includes("rear") && f.key.includes("camber")
                      ? sp.rear_camber_max
                      : f.key.includes("front") && f.key.includes("toe")
                      ? sp.front_toe_max
                      : f.key.includes("rear") && f.key.includes("toe")
                      ? sp.rear_toe_max
                      : f.key.includes("caster")
                      ? sp.caster_max
                      : sp.thrust_max;
                    const b = reportView.before_readings[f.key];
                    const a = reportView.after_readings[f.key];
                    return (
                      <tr key={f.key} className="border-t">
                        <td className="p-2 font-medium">{f.label}</td>
                        <td className="p-2 text-center font-mono text-muted-foreground">
                          {min}° .. {max}°
                        </td>
                        <td
                          className={`p-2 text-center font-mono font-semibold ${
                            isInSpec(b, min, max) ? "text-emerald-500" : "text-red-500"
                          }`}
                        >
                          {b}°
                        </td>
                        <td
                          className={`p-2 text-center font-mono font-semibold ${
                            isInSpec(a, min, max) ? "text-emerald-500" : "text-amber-500"
                          }`}
                        >
                          {a}°
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <div className="text-xs border rounded-lg p-3 space-y-1">
                <p><strong>Technician Observations:</strong> {reportView.technician_observations || "Adjusted within OEM limits."}</p>
                <p>
                  <strong>Recommended Follow-Up:</strong>{" "}
                  {reportView.recommended_followup_date || "6 months"} or{" "}
                  {reportView.recommended_followup_km?.toLocaleString("en-IN") || "5,000"} km
                </p>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
