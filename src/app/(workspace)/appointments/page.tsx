"use client";

import React, { useEffect, useState, useCallback } from "react";
import { CalendarClock, Plus, Share2, Check, Loader2 } from "lucide-react";
import { useWorkspace } from "@/components/layout/app-shell";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDisplayRegNumber } from "@/lib/utils";

const TIME_SLOTS = [
  "09:00 AM",
  "10:00 AM",
  "10:30 AM",
  "11:30 AM",
  "12:30 PM",
  "02:00 PM",
  "03:30 PM",
  "04:30 PM",
  "05:30 PM",
];

interface AppointmentRow {
  id: string;
  booking_code: string;
  customer_name: string;
  customer_phone: string;
  vehicle_reg_no: string;
  vehicle_model: string | null;
  requested_services: string[];
  appointment_date: string;
  time_slot: string;
  status: string;
  source: string;
  employees: { id: string; full_name: string } | null;
}

export default function AppointmentsPage() {
  const { selectedBranchId } = useWorkspace();
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);
  const [services, setServices] = useState<Array<{ id: string; name: string }>>([]);
  const [employees, setEmployees] = useState<Array<{ id: string; full_name: string }>>([]);
  const [dateFilter, setDateFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    customer_name: "",
    customer_phone: "",
    vehicle_reg_no: "",
    vehicle_model: "",
    appointment_date: new Date().toISOString().slice(0, 10),
    time_slot: "10:30 AM",
    assigned_technician_id: "",
    requested_services: [] as string[],
    notes: "",
  });

  const loadAll = useCallback(async () => {
    const qs = new URLSearchParams();
    if (selectedBranchId) qs.set("branchId", selectedBranchId);
    if (dateFilter) qs.set("date", dateFilter);
    const [aRes, sRes, eRes] = await Promise.all([
      fetch(`/api/appointments?${qs.toString()}`),
      fetch("/api/services"),
      fetch("/api/employees"),
    ]);
    if (aRes.ok) setAppointments((await aRes.json()).appointments || []);
    if (sRes.ok) setServices((await sRes.json()).services || []);
    if (eRes.ok) setEmployees((await eRes.json()).employees || []);
  }, [selectedBranchId, dateFilter]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          branch_id: selectedBranchId && selectedBranchId !== "all" ? selectedBranchId : undefined,
          ...form,
        }),
      });
      if (res.ok) {
        setModalOpen(false);
        await loadAll();
      } else {
        alert((await res.json()).error || "Failed to book appointment");
      }
    } finally {
      setSaving(false);
    }
  };

  const updateStatus = async (id: string, status: string) => {
    const res = await fetch("/api/appointments", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) loadAll();
  };

  const copyBookingUrl = () => {
    navigator.clipboard.writeText(`${window.location.origin}/book`);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const toggleService = (name: string) => {
    setForm((prev) => ({
      ...prev,
      requested_services: prev.requested_services.includes(name)
        ? prev.requested_services.filter((s) => s !== name)
        : [...prev.requested_services, name],
    }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Customer Appointments</h1>
          <p className="text-xs text-muted-foreground">
            Manage daily bay slots, technician assignments, rescheduling & shareable online booking page
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={copyBookingUrl}>
            {copiedLink ? <Check className="h-4 w-4 text-emerald-500" /> : <Share2 className="h-4 w-4" />}
            {copiedLink ? "Booking Link Copied" : "Share Booking Link"}
          </Button>
          <Button onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" /> Book Appointment
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-primary" /> Appointment Schedule ({appointments.length})
            </CardTitle>
            <CardDescription>
              Public Booking URL: <code>/book</code>
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="w-[165px]"
            />
            {dateFilter && (
              <Button variant="ghost" size="sm" onClick={() => setDateFilter("")}>
                Clear
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code & Slot</TableHead>
                <TableHead>Customer & Vehicle</TableHead>
                <TableHead>Services</TableHead>
                <TableHead>Technician</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Update</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {appointments.map((apt) => (
                <TableRow key={apt.id}>
                  <TableCell>
                    <div className="font-mono font-semibold text-xs">{apt.booking_code}</div>
                    <div className="text-xs text-muted-foreground">
                      {apt.appointment_date} • {apt.time_slot}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="font-medium text-xs">{apt.customer_name} ({apt.customer_phone})</div>
                    <div className="font-mono text-xs text-primary">
                      {formatDisplayRegNumber(apt.vehicle_reg_no)} {apt.vehicle_model ? `• ${apt.vehicle_model}` : ""}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {(apt.requested_services || []).map((s, i) => (
                        <Badge key={i} variant="secondary" className="text-[10px]">
                          {s}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs">{apt.employees?.full_name || "Unassigned"}</TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        apt.status === "confirmed" || apt.status === "completed"
                          ? "success"
                          : apt.status === "cancelled"
                          ? "destructive"
                          : "warning"
                      }
                    >
                      {apt.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Select value={apt.status} onValueChange={(v) => updateStatus(apt.id, v)}>
                      <SelectTrigger className="h-8 w-[140px] text-xs ml-auto">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="pending">Pending</SelectItem>
                        <SelectItem value="confirmed">Confirmed</SelectItem>
                        <SelectItem value="rescheduled">Rescheduled</SelectItem>
                        <SelectItem value="checked_in">Checked In</SelectItem>
                        <SelectItem value="completed">Completed</SelectItem>
                        <SelectItem value="cancelled">Cancelled</SelectItem>
                      </SelectContent>
                    </Select>
                  </TableCell>
                </TableRow>
              ))}
              {appointments.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                    No appointments scheduled.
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
            <DialogTitle>Schedule Workshop Appointment</DialogTitle>
            <DialogDescription>Auto-sends WhatsApp confirmation if enabled.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input required placeholder="Customer Name" value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} />
              <Input required placeholder="10-digit Mobile" value={form.customer_phone} onChange={(e) => setForm({ ...form, customer_phone: e.target.value })} />
              <Input required placeholder="Vehicle Reg (MH12AB1234)" className="font-mono uppercase" value={form.vehicle_reg_no} onChange={(e) => setForm({ ...form, vehicle_reg_no: e.target.value.toUpperCase() })} />
              <Input placeholder="Car Model (e.g. Creta)" value={form.vehicle_model} onChange={(e) => setForm({ ...form, vehicle_model: e.target.value })} />
              <Input type="date" required value={form.appointment_date} onChange={(e) => setForm({ ...form, appointment_date: e.target.value })} />
              <Select value={form.time_slot} onValueChange={(v) => setForm({ ...form, time_slot: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {TIME_SLOTS.map((slot) => <SelectItem key={slot} value={slot}>{slot}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Assign Technician (Optional)</Label>
              <Select value={form.assigned_technician_id} onValueChange={(v) => setForm({ ...form, assigned_technician_id: v })}>
                <SelectTrigger><SelectValue placeholder="Choose technician..." /></SelectTrigger>
                <SelectContent>
                  {employees.map((e) => <SelectItem key={e.id} value={e.id}>{e.full_name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Requested Services</Label>
              <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto border rounded-lg p-2">
                {services.map((s) => {
                  const active = form.requested_services.includes(s.name);
                  return (
                    <button
                      type="button"
                      key={s.id}
                      onClick={() => toggleService(s.name)}
                      className={`text-xs px-2 py-1 rounded border ${
                        active ? "bg-primary/15 border-primary text-primary font-medium" : "border-border"
                      }`}
                    >
                      {s.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />} Confirm Booking
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
