"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Search, Plus, UserCheck, Phone, Mail, Award, Trash2, Edit, Eye, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatINR, formatDisplayRegNumber } from "@/lib/utils";

interface CustomerRow {
  id: string;
  full_name: string;
  mobile: string;
  email: string | null;
  address: string | null;
  city: string | null;
  gstin: string | null;
  customer_type: string;
  loyalty_points: number;
  membership_tier: string;
  outstanding_balance: number;
  visit_count: number;
  registration_date: string;
  whatsapp_opt_in: boolean;
  sms_opt_in: boolean;
  email_opt_in: boolean;
  marketing_opt_in: boolean;
  vehicles?: Array<{ id: string; registration_number: string; manufacturer: string; model: string }>;
}

const EMPTY_FORM = {
  id: "",
  full_name: "",
  mobile: "",
  email: "",
  address: "",
  city: "",
  gstin: "",
  customer_type: "individual",
  membership_tier: "standard",
  loyalty_points: 0,
  whatsapp_opt_in: true,
  sms_opt_in: true,
  email_opt_in: true,
  marketing_opt_in: false,
  notes: "",
};

export default function CustomersPage() {
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [detailOpen, setDetailOpen] = useState(false);
  const [detail, setDetail] = useState<{
    customer: CustomerRow;
    vehicles: Array<{ id: string; registration_number: string; manufacturer: string; model: string; current_odometer: number }>;
    invoices: Array<{ id: string; invoice_number: string; invoice_date: string; grand_total: number; balance_due: number; payment_status: string }>;
    jobCards: Array<{ id: string; job_number: string; status: string; odometer_reading: number; created_at: string }>;
    notifications: Array<{ id: string; event_type: string; channel: string; message_body: string; status: string; created_at: string }>;
  } | null>(null);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/customers?q=${encodeURIComponent(q)}`);
      if (res.ok) {
        const data = await res.json();
        setCustomers(data.customers || []);
      }
    } finally {
      setLoading(false);
    }
  }, [q]);

  useEffect(() => {
    loadCustomers();
  }, [loadCustomers]);

  const openCreate = () => {
    setForm(EMPTY_FORM);
    setError("");
    setModalOpen(true);
  };

  const openEdit = (c: CustomerRow) => {
    setForm({
      id: c.id,
      full_name: c.full_name,
      mobile: c.mobile,
      email: c.email || "",
      address: c.address || "",
      city: c.city || "",
      gstin: c.gstin || "",
      customer_type: c.customer_type,
      membership_tier: c.membership_tier,
      loyalty_points: c.loyalty_points,
      whatsapp_opt_in: c.whatsapp_opt_in,
      sms_opt_in: c.sms_opt_in,
      email_opt_in: c.email_opt_in,
      marketing_opt_in: c.marketing_opt_in,
      notes: "",
    });
    setError("");
    setModalOpen(true);
  };

  const openDetail = async (id: string) => {
    const res = await fetch(`/api/customers?id=${id}`);
    if (res.ok) {
      setDetail(await res.json());
      setDetailOpen(true);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const method = form.id ? "PATCH" : "POST";
      const res = await fetch("/api/customers", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to save customer");
        return;
      }
      setModalOpen(false);
      await loadCustomers();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this customer? Customers with existing invoices cannot be deleted.")) return;
    const res = await fetch(`/api/customers?id=${id}`, { method: "DELETE" });
    if (res.ok) loadCustomers();
    else {
      const d = await res.json();
      alert(d.error || "Cannot delete customer");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Customer Management</h1>
          <p className="text-xs text-muted-foreground">
            Customer profiles, vehicle links, loyalty tiers, outstanding balances, and consent preferences
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" /> Register Customer
        </Button>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
            <div className="relative max-w-sm w-full">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Search name, mobile, or email..."
                className="pl-8"
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Showing {customers.length} customer(s)
            </p>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Customer</TableHead>
                <TableHead>Type & Tier</TableHead>
                <TableHead>Vehicles</TableHead>
                <TableHead>Visits</TableHead>
                <TableHead>Loyalty</TableHead>
                <TableHead>Outstanding</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                    Loading customers...
                  </TableCell>
                </TableRow>
              ) : customers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                    No customers found. Register your first customer to start creating job cards.
                  </TableCell>
                </TableRow>
              ) : (
                customers.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>
                      <div className="font-medium">{c.full_name}</div>
                      <div className="text-xs text-muted-foreground flex items-center gap-2 mt-0.5">
                        <span className="font-mono flex items-center gap-1">
                          <Phone className="h-3 w-3" /> {c.mobile}
                        </span>
                        {c.email && (
                          <span className="hidden md:flex items-center gap-1">
                            <Mail className="h-3 w-3" /> {c.email}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        <Badge variant="outline" className="w-fit capitalize">
                          {c.customer_type}
                        </Badge>
                        <span className="text-[11px] text-muted-foreground capitalize">
                          {c.membership_tier} member
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {(c.vehicles || []).map((v) => (
                          <Badge key={v.id} variant="secondary" className="font-mono text-[10px]">
                            {formatDisplayRegNumber(v.registration_number)}
                          </Badge>
                        ))}
                        {(!c.vehicles || c.vehicles.length === 0) && (
                          <span className="text-xs text-muted-foreground">No vehicles</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono">{c.visit_count}</TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-500">
                        <Award className="h-3.5 w-3.5" /> {c.loyalty_points} pts
                      </span>
                    </TableCell>
                    <TableCell>
                      <span
                        className={`font-mono font-semibold ${
                          Number(c.outstanding_balance) > 0 ? "text-amber-500" : "text-emerald-500"
                        }`}
                      >
                        {formatINR(c.outstanding_balance)}
                      </span>
                    </TableCell>
                    <TableCell className="text-right space-x-1">
                      <Button variant="ghost" size="icon" onClick={() => openDetail(c.id)} title="View 360° Profile">
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => openEdit(c)} title="Edit">
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => handleDelete(c.id)} title="Delete">
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Add/Edit Customer Modal */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{form.id ? "Edit Customer" : "Register New Customer"}</DialogTitle>
            <DialogDescription>
              Store customer contact details, GSTIN, loyalty membership, and notification opt-in preferences.
            </DialogDescription>
          </DialogHeader>
          {error && <p className="text-xs text-destructive bg-destructive/10 p-2.5 rounded-md">{error}</p>}
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Full Name *</Label>
                <Input
                  required
                  value={form.full_name}
                  onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Mobile Number *</Label>
                <Input
                  required
                  value={form.mobile}
                  onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                  placeholder="9823012345"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Email</Label>
                <Input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>City</Label>
                <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Address</Label>
                <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Customer Type</Label>
                <Select value={form.customer_type} onValueChange={(v) => setForm({ ...form, customer_type: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="individual">Individual</SelectItem>
                    <SelectItem value="fleet">Fleet</SelectItem>
                    <SelectItem value="corporate">Corporate</SelectItem>
                    <SelectItem value="dealer">Dealer</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Membership Tier</Label>
                <Select value={form.membership_tier} onValueChange={(v) => setForm({ ...form, membership_tier: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="standard">Standard</SelectItem>
                    <SelectItem value="silver">Silver</SelectItem>
                    <SelectItem value="gold">Gold</SelectItem>
                    <SelectItem value="platinum">Platinum</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Customer GSTIN (for B2B)</Label>
                <Input
                  value={form.gstin}
                  onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                  className="font-mono uppercase"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Loyalty Points</Label>
                <Input
                  type="number"
                  value={form.loyalty_points}
                  onChange={(e) => setForm({ ...form, loyalty_points: Number(e.target.value) })}
                />
              </div>
            </div>

            <div className="rounded-lg border p-3 space-y-2.5 bg-muted/20">
              <p className="text-xs font-semibold">Communication Consent Preferences</p>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="flex items-center justify-between border rounded px-2.5 py-1.5">
                  <span>WhatsApp Alerts</span>
                  <Switch
                    checked={form.whatsapp_opt_in}
                    onCheckedChange={(v) => setForm({ ...form, whatsapp_opt_in: v })}
                  />
                </label>
                <label className="flex items-center justify-between border rounded px-2.5 py-1.5">
                  <span>SMS Alerts</span>
                  <Switch
                    checked={form.sms_opt_in}
                    onCheckedChange={(v) => setForm({ ...form, sms_opt_in: v })}
                  />
                </label>
                <label className="flex items-center justify-between border rounded px-2.5 py-1.5">
                  <span>Email Receipts</span>
                  <Switch
                    checked={form.email_opt_in}
                    onCheckedChange={(v) => setForm({ ...form, email_opt_in: v })}
                  />
                </label>
                <label className="flex items-center justify-between border rounded px-2.5 py-1.5">
                  <span>Promotional Offers</span>
                  <Switch
                    checked={form.marketing_opt_in}
                    onCheckedChange={(v) => setForm({ ...form, marketing_opt_in: v })}
                  />
                </label>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                {form.id ? "Save Changes" : "Register Customer"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Customer 360 Detail Modal */}
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-3xl">
          {detail && (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <UserCheck className="h-5 w-5 text-primary" />
                  {detail.customer.full_name}
                </DialogTitle>
                <DialogDescription>
                  Mobile: {detail.customer.mobile} • Registered: {detail.customer.registration_date} •
                  Visits: {detail.customer.visit_count} • Outstanding:{" "}
                  {formatINR(detail.customer.outstanding_balance)}
                </DialogDescription>
              </DialogHeader>

              <Tabs defaultValue="vehicles">
                <TabsList className="grid grid-cols-4 w-full">
                  <TabsTrigger value="vehicles">Vehicles ({detail.vehicles.length})</TabsTrigger>
                  <TabsTrigger value="jobs">Service Jobs ({detail.jobCards.length})</TabsTrigger>
                  <TabsTrigger value="invoices">Invoices ({detail.invoices.length})</TabsTrigger>
                  <TabsTrigger value="comms">Comms ({detail.notifications.length})</TabsTrigger>
                </TabsList>

                <TabsContent value="vehicles" className="space-y-2">
                  {detail.vehicles.map((v) => (
                    <div key={v.id} className="flex items-center justify-between border rounded-lg p-3 text-sm">
                      <div>
                        <span className="font-mono font-bold">
                          {formatDisplayRegNumber(v.registration_number)}
                        </span>{" "}
                        — {v.manufacturer} {v.model}
                      </div>
                      <span className="text-xs font-mono text-muted-foreground">
                        {v.current_odometer.toLocaleString("en-IN")} km
                      </span>
                    </div>
                  ))}
                  {detail.vehicles.length === 0 && (
                    <p className="text-xs text-muted-foreground py-4 text-center">No vehicles linked.</p>
                  )}
                </TabsContent>

                <TabsContent value="jobs" className="space-y-2">
                  {detail.jobCards.map((j) => (
                    <div key={j.id} className="flex items-center justify-between border rounded-lg p-3 text-sm">
                      <div>
                        <span className="font-mono font-semibold">{j.job_number}</span>
                        <span className="text-xs text-muted-foreground ml-2">
                          Odo: {j.odometer_reading} km
                        </span>
                      </div>
                      <Badge variant="outline">{j.status.replace(/_/g, " ")}</Badge>
                    </div>
                  ))}
                  {detail.jobCards.length === 0 && (
                    <p className="text-xs text-muted-foreground py-4 text-center">No job cards yet.</p>
                  )}
                </TabsContent>

                <TabsContent value="invoices" className="space-y-2">
                  {detail.invoices.map((inv) => (
                    <div key={inv.id} className="flex items-center justify-between border rounded-lg p-3 text-sm">
                      <div>
                        <span className="font-mono font-semibold">{inv.invoice_number}</span>
                        <span className="text-xs text-muted-foreground ml-2">{inv.invoice_date}</span>
                      </div>
                      <div className="text-right">
                        <span className="font-mono font-semibold">{formatINR(inv.grand_total)}</span>
                        <Badge variant="outline" className="ml-2 text-[10px]">
                          {inv.payment_status}
                        </Badge>
                      </div>
                    </div>
                  ))}
                  {detail.invoices.length === 0 && (
                    <p className="text-xs text-muted-foreground py-4 text-center">No invoices yet.</p>
                  )}
                </TabsContent>

                <TabsContent value="comms" className="space-y-2">
                  {detail.notifications.map((n) => (
                    <div key={n.id} className="border rounded-lg p-3 text-xs space-y-1">
                      <div className="flex justify-between">
                        <span className="font-semibold uppercase">{n.channel} • {n.event_type}</span>
                        <Badge variant="outline">{n.status}</Badge>
                      </div>
                      <p className="text-muted-foreground">{n.message_body}</p>
                    </div>
                  ))}
                  {detail.notifications.length === 0 && (
                    <p className="text-xs text-muted-foreground py-4 text-center">No notifications sent yet.</p>
                  )}
                </TabsContent>
              </Tabs>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
