"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Clock4, Plus, Send, CheckCircle2, Gauge } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDisplayRegNumber } from "@/lib/utils";

export default function RemindersPage() {
  const [rules, setRules] = useState<Array<{ id: string; name: string; service_type: string; interval_km: number | null; interval_days: number | null; message_template: string }>>([]);
  const [reminders, setReminders] = useState<Array<{ id: string; service_type: string; trigger_reason: string; due_odometer: number | null; current_odometer: number | null; due_date: string | null; status: string; customers: { full_name: string; mobile: string } | null; vehicles: { registration_number: string; manufacturer: string; model: string } | null }>>([]);
  const [vehicles, setVehicles] = useState<Array<{ id: string; registration_number: string; current_odometer: number }>>([]);
  const [ruleOpen, setRuleOpen] = useState(false);

  const [evalVehicleId, setEvalVehicleId] = useState("");
  const [evalOdo, setEvalOdo] = useState(50000);
  const [evalMessage, setEvalMessage] = useState("");

  const [ruleForm, setRuleForm] = useState({
    name: "",
    service_type: "tyre_inspection",
    interval_km: 5000,
    interval_days: 180,
    message_template: "Your vehicle {{vehicle_reg}} is due for a scheduled inspection based on distance/time interval. Actual replacement depends on physical inspection.",
  });

  const loadAll = useCallback(async () => {
    const [rRes, vRes] = await Promise.all([fetch("/api/reminders"), fetch("/api/vehicles")]);
    if (rRes.ok) {
      const d = await rRes.json();
      setRules(d.rules || []);
      setReminders(d.reminders || []);
    }
    if (vRes.ok) setVehicles((await vRes.json()).vehicles || []);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleEvaluateOdometer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evalVehicleId) return;
    const res = await fetch("/api/reminders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "evaluate_odometer",
        vehicle_id: evalVehicleId,
        current_odometer: evalOdo,
      }),
    });
    const d = await res.json();
    if (res.ok) {
      setEvalMessage(`Evaluated odometer rules: ${d.triggeredCount} new reminder(s) triggered.`);
      await loadAll();
    }
  };

  const handleCreateRule = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/reminders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(ruleForm),
    });
    if (res.ok) {
      setRuleOpen(false);
      await loadAll();
    }
  };

  const sendAlert = async (id: string) => {
    await fetch("/api/reminders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "send_reminder_alert", reminder_id: id }),
    });
    loadAll();
  };

  const markCompleted = async (id: string) => {
    await fetch("/api/reminders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: "completed" }),
    });
    loadAll();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Rule-Based Maintenance Reminder Engine</h1>
          <p className="text-xs text-muted-foreground">
            Deterministic km & day interval rules (no AI). Replacement decisions follow physical inspection findings.
          </p>
        </div>
        <Button onClick={() => setRuleOpen(true)}>
          <Plus className="h-4 w-4" /> Add Reminder Rule
        </Button>
      </div>

      {/* Odometer Rule Evaluator Card */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Gauge className="h-4 w-4 text-primary" /> Update Odometer & Evaluate Inspection Rules
          </CardTitle>
          <CardDescription>
            When a customer returns or submits an updated odometer reading, rule-based tyre/alignment inspection reminders trigger automatically.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleEvaluateOdometer} className="flex flex-col sm:flex-row gap-3 items-end">
            <div className="flex-1 w-full space-y-1.5">
              <Label>Vehicle</Label>
              <Select
                value={evalVehicleId}
                onValueChange={(v) => {
                  setEvalVehicleId(v);
                  const veh = vehicles.find((x) => x.id === v);
                  if (veh) setEvalOdo(veh.current_odometer + 5000);
                }}
              >
                <SelectTrigger><SelectValue placeholder="Choose vehicle..." /></SelectTrigger>
                <SelectContent>
                  {vehicles.map((v) => (
                    <SelectItem key={v.id} value={v.id}>
                      {formatDisplayRegNumber(v.registration_number)} (Current: {v.current_odometer} km)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="w-full sm:w-48 space-y-1.5">
              <Label>Updated Odometer (km)</Label>
              <Input type="number" value={evalOdo} onChange={(e) => setEvalOdo(Number(e.target.value))} />
            </div>
            <Button type="submit" disabled={!evalVehicleId}>Evaluate Rules</Button>
          </form>
          {evalMessage && <p className="text-xs text-emerald-500 mt-2 font-medium">{evalMessage}</p>}
        </CardContent>
      </Card>

      {/* Active Reminders Queue */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Clock4 className="h-4 w-4 text-primary" /> Triggered Maintenance Reminders ({reminders.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Vehicle & Customer</TableHead>
                <TableHead>Inspection Type</TableHead>
                <TableHead>Trigger Reason</TableHead>
                <TableHead>Due Odo / Date</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {reminders.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <div className="font-mono font-bold text-xs">
                      {r.vehicles ? formatDisplayRegNumber(r.vehicles.registration_number) : "-"}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {r.customers?.full_name} ({r.customers?.mobile})
                    </div>
                  </TableCell>
                  <TableCell className="capitalize text-xs font-medium">
                    {r.service_type.replace(/_/g, " ")}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-[10px]">
                      {r.trigger_reason.replace("_", " ")}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {r.due_odometer ? `${r.due_odometer.toLocaleString("en-IN")} km` : "-"} • {r.due_date || "-"}
                  </TableCell>
                  <TableCell>
                    <Badge variant={r.status === "completed" ? "success" : r.status === "due" ? "warning" : "outline"}>
                      {r.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right space-x-1">
                    {r.status === "due" && (
                      <Button size="sm" variant="outline" onClick={() => sendAlert(r.id)}>
                        <Send className="h-3.5 w-3.5" /> Notify
                      </Button>
                    )}
                    {r.status !== "completed" && (
                      <Button size="sm" variant="ghost" onClick={() => markCompleted(r.id)}>
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {reminders.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                    No maintenance reminders due currently.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Configured Rules */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Configured Interval Rules ({rules.length})</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2">
          {rules.map((rl) => (
            <div key={rl.id} className="border rounded-lg p-3 text-xs space-y-1">
              <div className="flex justify-between font-semibold">
                <span>{rl.name}</span>
                <Badge variant="secondary">{rl.service_type.replace(/_/g, " ")}</Badge>
              </div>
              <p className="text-muted-foreground">
                Interval: {rl.interval_km ? `${rl.interval_km.toLocaleString("en-IN")} km` : "-"} /{" "}
                {rl.interval_days ? `${rl.interval_days} days` : "-"}
              </p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Dialog open={ruleOpen} onOpenChange={setRuleOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create Maintenance Reminder Rule</DialogTitle>
            <DialogDescription>Schedule inspection reminders by distance (km) and/or elapsed days.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateRule} className="space-y-3">
            <Input required placeholder="Rule Name (e.g. Alignment Check 5,000 km)" value={ruleForm.name} onChange={(e) => setRuleForm({ ...ruleForm, name: e.target.value })} />
            <Select value={ruleForm.service_type} onValueChange={(v) => setRuleForm({ ...ruleForm, service_type: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="wheel_alignment">Wheel Alignment</SelectItem>
                <SelectItem value="tyre_inspection">Tyre Inspection</SelectItem>
                <SelectItem value="tyre_rotation">Tyre Rotation</SelectItem>
                <SelectItem value="wheel_balancing">Wheel Balancing</SelectItem>
                <SelectItem value="oil_change">Oil Change</SelectItem>
                <SelectItem value="general_service">General Service</SelectItem>
              </SelectContent>
            </Select>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Interval (km)</Label>
                <Input type="number" value={ruleForm.interval_km} onChange={(e) => setRuleForm({ ...ruleForm, interval_km: Number(e.target.value) })} />
              </div>
              <div>
                <Label>Interval (days)</Label>
                <Input type="number" value={ruleForm.interval_days} onChange={(e) => setRuleForm({ ...ruleForm, interval_days: Number(e.target.value) })} />
              </div>
            </div>
            <Input
              required
              value={ruleForm.message_template}
              onChange={(e) => setRuleForm({ ...ruleForm, message_template: e.target.value })}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setRuleOpen(false)}>Cancel</Button>
              <Button type="submit">Save Rule</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
