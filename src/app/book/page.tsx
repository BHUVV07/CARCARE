"use client";

import React, { useEffect, useState } from "react";
import { CalendarClock, CheckCircle2, Loader2 } from "lucide-react";
import { TorqueGridLogo } from "@/components/brand/logo";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatINR } from "@/lib/utils";

const SLOTS = ["09:30 AM", "10:30 AM", "11:30 AM", "01:00 PM", "02:30 PM", "04:00 PM", "05:30 PM"];

export default function PublicBookingPage() {
  const [meta, setMeta] = useState<{
    business: { business_name: string; city: string | null; phone: string } | null;
    branches: Array<{ id: string; name: string; address: string | null }>;
    services: Array<{ id: string; name: string; base_price: number; estimated_duration_mins: number }>;
  } | null>(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [confirmed, setConfirmed] = useState<{ booking_code: string; appointment_date: string; time_slot: string } | null>(null);

  const [form, setForm] = useState({
    branch_id: "",
    customer_name: "",
    customer_phone: "",
    vehicle_reg_no: "",
    vehicle_model: "",
    appointment_date: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    time_slot: "10:30 AM",
    requested_services: [] as string[],
    notes: "",
  });

  useEffect(() => {
    fetch("/api/public/book")
      .then((r) => r.json())
      .then((d) => {
        if (d.error) setError(d.error);
        else {
          setMeta(d);
          if (d.branches?.[0]?.id) {
            setForm((prev) => ({ ...prev, branch_id: d.branches[0].id }));
          }
        }
      })
      .catch(() => setError("Unable to load booking portal"));
  }, []);

  const toggleService = (name: string) => {
    setForm((prev) => ({
      ...prev,
      requested_services: prev.requested_services.includes(name)
        ? prev.requested_services.filter((s) => s !== name)
        : [...prev.requested_services, name],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    try {
      const res = await fetch("/api/public/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const d = await res.json();
      if (!res.ok) setError(d.error || "Booking failed");
      else setConfirmed(d.appointment);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0D0F12] text-slate-100 p-4 py-10">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex justify-center">
          <TorqueGridLogo />
        </div>

        {confirmed ? (
          <Card className="bg-[#14171C] border-emerald-500/40 text-center p-8 space-y-3">
            <CheckCircle2 className="h-12 w-12 text-emerald-500 mx-auto" />
            <h2 className="text-xl font-bold">Appointment Request Received!</h2>
            <p className="text-sm text-slate-400">
              Booking Code: <strong className="font-mono text-white">{confirmed.booking_code}</strong>
            </p>
            <p className="text-sm text-slate-300">
              Scheduled for {confirmed.appointment_date} at {confirmed.time_slot}.
            </p>
          </Card>
        ) : !meta ? (
          <Card className="bg-[#14171C] border-white/10 p-8 text-center text-slate-400">
            {error || "Loading workshop booking calendar..."}
          </Card>
        ) : (
          <Card className="bg-[#14171C] border-white/10 text-slate-100">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <CalendarClock className="h-5 w-5 text-primary" />
                Book Service at {meta.business?.business_name || "Our Workshop"}
              </CardTitle>
              <CardDescription className="text-slate-400">
                {meta.business?.city || ""} • Phone: {meta.business?.phone || "-"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {error && <p className="mb-3 text-xs text-red-400 bg-red-500/10 p-2.5 rounded">{error}</p>}
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Select Branch</Label>
                    <Select value={form.branch_id} onValueChange={(v) => setForm({ ...form, branch_id: v })}>
                      <SelectTrigger className="bg-[#0D0F12] border-white/15"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {meta.branches.map((b) => (
                          <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Your Name *</Label>
                    <Input required className="bg-[#0D0F12] border-white/15" value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Mobile Number *</Label>
                    <Input required className="bg-[#0D0F12] border-white/15" placeholder="9823012345" value={form.customer_phone} onChange={(e) => setForm({ ...form, customer_phone: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Vehicle Reg. Number *</Label>
                    <Input required className="bg-[#0D0F12] border-white/15 font-mono uppercase" placeholder="MH12AB1234" value={form.vehicle_reg_no} onChange={(e) => setForm({ ...form, vehicle_reg_no: e.target.value.toUpperCase() })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Preferred Date *</Label>
                    <Input type="date" required className="bg-[#0D0F12] border-white/15" value={form.appointment_date} onChange={(e) => setForm({ ...form, appointment_date: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Time Slot *</Label>
                    <Select value={form.time_slot} onValueChange={(v) => setForm({ ...form, time_slot: v })}>
                      <SelectTrigger className="bg-[#0D0F12] border-white/15"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {SLOTS.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Select Services *</Label>
                  <div className="grid gap-2 sm:grid-cols-2 max-h-52 overflow-y-auto border border-white/10 rounded-lg p-2.5">
                    {meta.services.map((s) => {
                      const active = form.requested_services.includes(s.name);
                      return (
                        <button
                          type="button"
                          key={s.id}
                          onClick={() => toggleService(s.name)}
                          className={`flex justify-between text-left text-xs p-2 rounded border ${
                            active ? "border-primary bg-primary/15 text-white" : "border-white/10 text-slate-300"
                          }`}
                        >
                          <span>{s.name}</span>
                          <span className="font-mono">{formatINR(s.base_price)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <Button type="submit" className="w-full font-semibold" disabled={submitting || form.requested_services.length === 0}>
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  Book Service Slot
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
