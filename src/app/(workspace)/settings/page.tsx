"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Settings, ReceiptIndianRupee, Database, CheckCircle2, Loader2, Upload, ArrowRight } from "lucide-react";
import { useWorkspace } from "@/components/layout/app-shell";
import { createClient } from "@/lib/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { INDIAN_STATE_CODES, WORKSHOP_TYPES } from "@/lib/utils";

const PAYMENT_OPTIONS = ["cash", "upi", "card", "bank_transfer"] as const;

export default function SettingsPage() {
  const { refreshSession } = useWorkspace();
  const [business, setBusiness] = useState<Record<string, unknown> | null>(null);
  const [stats, setStats] = useState({ customers: 0, employees: 0, branches: 0 });
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [message, setMessage] = useState("");

  const loadSettings = useCallback(async () => {
    const res = await fetch("/api/settings");
    if (res.ok) {
      const d = await res.json();
      setBusiness(d.business);
      setStats(d.stats || { customers: 0, employees: 0, branches: 0 });
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business) return;
    setSaving(true);
    setMessage("");
    try {
      const stateName =
        INDIAN_STATE_CODES.find((s) => s.code === String(business.state_code))?.name ||
        String(business.state || "Maharashtra");
      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...business, state: stateName }),
      });
      if (res.ok) {
        setMessage("Business settings saved. All invoices, PDFs, and reports now use these details.");
        await refreshSession();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !business) return;
    setUploadingLogo(true);
    try {
      const supabase = createClient();
      const ext = file.name.split(".").pop() || "png";
      const filePath = `business/logo-${Date.now()}.${ext}`;
      const { error } = await supabase.storage.from("workshop-assets").upload(filePath, file, { upsert: true });
      if (error) {
        alert(error.message);
        return;
      }
      const { data: pub } = supabase.storage.from("workshop-assets").getPublicUrl(filePath);
      setBusiness({ ...business, logo_url: pub.publicUrl });
    } finally {
      setUploadingLogo(false);
    }
  };

  const togglePaymentMethod = (method: string) => {
    if (!business) return;
    const current = Array.isArray(business.accepted_payment_methods)
      ? (business.accepted_payment_methods as string[])
      : [];
    const next = current.includes(method) ? current.filter((m) => m !== method) : [...current, method];
    setBusiness({ ...business, accepted_payment_methods: next });
  };

  const handleDemoAction = async (action: "load_demo_data" | "clear_demo_data") => {
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (res.ok) {
        setMessage(
          action === "load_demo_data"
            ? "Isolated sample workshop records loaded (tagged is_demo=true)."
            : "All demonstration sample records removed."
        );
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Business Customisation & Settings</h1>
        <p className="text-xs text-muted-foreground">
          Configure business name, logo, GSTIN, invoice numbering, payment methods, branches, services & notification templates
        </p>
      </div>

      {message && (
        <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-500 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4" /> {message}
        </div>
      )}

      {/* System Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Registered Customers</p>
          <p className="text-2xl font-bold font-mono mt-1">{stats.customers}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Active Staff Accounts</p>
          <p className="text-2xl font-bold font-mono mt-1">{stats.employees}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-muted-foreground">Workshop Branches</p>
          <p className="text-2xl font-bold font-mono mt-1">{stats.branches}</p>
        </Card>
      </div>

      <Tabs defaultValue="profile">
        <TabsList>
          <TabsTrigger value="profile"><Settings className="h-3.5 w-3.5 mr-1.5" />Business Profile & Logo</TabsTrigger>
          <TabsTrigger value="tax"><ReceiptIndianRupee className="h-3.5 w-3.5 mr-1.5" />GST, Invoice & Payments</TabsTrigger>
          <TabsTrigger value="modules">Quick Module Config</TabsTrigger>
          <TabsTrigger value="demo"><Database className="h-3.5 w-3.5 mr-1.5" />Demo Sandbox</TabsTrigger>
        </TabsList>

        <TabsContent value="profile">
          {business && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Business Identity, Logo & Contact Details</CardTitle>
                <CardDescription>Displayed on the sidebar, customer booking portal, invoices, and alignment certificates.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="flex flex-wrap items-center gap-4 border rounded-lg p-3 bg-muted/20">
                    {business.logo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={String(business.logo_url)}
                        alt="Business Logo"
                        className="h-14 w-14 rounded-lg object-cover border"
                      />
                    ) : (
                      <div className="h-14 w-14 rounded-lg border border-dashed flex items-center justify-center text-xs text-muted-foreground">
                        No Logo
                      </div>
                    )}
                    <div className="space-y-1.5 flex-1 min-w-[220px]">
                      <Label>Logo URL or Upload Image</Label>
                      <div className="flex gap-2">
                        <Input
                          placeholder="https://.../logo.png"
                          value={String(business.logo_url || "")}
                          onChange={(e) => setBusiness({ ...business, logo_url: e.target.value })}
                        />
                        <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border bg-background text-xs font-medium cursor-pointer hover:bg-accent shrink-0">
                          <Upload className="h-3.5 w-3.5" />
                          {uploadingLogo ? "Uploading..." : "Upload"}
                          <input type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
                        </label>
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>Business Name</Label>
                      <Input value={String(business.business_name || "")} onChange={(e) => setBusiness({ ...business, business_name: e.target.value })} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Workshop Focus</Label>
                      <Select value={String(business.workshop_type || "multi_brand_workshop")} onValueChange={(v) => setBusiness({ ...business, workshop_type: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {WORKSHOP_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label>Tagline</Label>
                      <Input value={String(business.tagline || "")} onChange={(e) => setBusiness({ ...business, tagline: e.target.value })} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Owner Name</Label>
                      <Input value={String(business.owner_name || "")} onChange={(e) => setBusiness({ ...business, owner_name: e.target.value })} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Contact Phone</Label>
                      <Input value={String(business.phone || "")} onChange={(e) => setBusiness({ ...business, phone: e.target.value })} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Business Email</Label>
                      <Input value={String(business.email || "")} onChange={(e) => setBusiness({ ...business, email: e.target.value })} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Pincode</Label>
                      <Input value={String(business.pincode || "")} onChange={(e) => setBusiness({ ...business, pincode: e.target.value })} />
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                      <Label>Street Address</Label>
                      <Input value={String(business.address || "")} onChange={(e) => setBusiness({ ...business, address: e.target.value })} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>City</Label>
                      <Input value={String(business.city || "")} onChange={(e) => setBusiness({ ...business, city: e.target.value })} />
                    </div>
                    <div className="space-y-1.5">
                      <Label>State (GST Place of Supply)</Label>
                      <Select value={String(business.state_code || "27")} onValueChange={(v) => setBusiness({ ...business, state_code: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {INDIAN_STATE_CODES.map((s) => <SelectItem key={s.code} value={s.code}>{s.code} — {s.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <Button type="submit" disabled={saving}>
                    {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save Business Profile
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="tax">
          {business && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">GST Configuration, Invoice Numbering & Payment Methods</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="border rounded-lg p-3 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-xs font-semibold">GST Registered Business?</p>
                        <p className="text-[11px] text-muted-foreground">Required for issuing GST Tax Invoices (CGST/SGST/IGST)</p>
                      </div>
                      <Switch
                        checked={Boolean(business.is_gst_registered)}
                        onCheckedChange={(v) => setBusiness({ ...business, is_gst_registered: v })}
                      />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div className="space-y-1">
                        <Label>15-Digit GSTIN</Label>
                        <Input
                          className="font-mono uppercase"
                          value={String(business.gstin || "")}
                          onChange={(e) => setBusiness({ ...business, gstin: e.target.value.toUpperCase() })}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>PAN</Label>
                        <Input
                          className="font-mono uppercase"
                          value={String(business.pan || "")}
                          onChange={(e) => setBusiness({ ...business, pan: e.target.value.toUpperCase() })}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label>Annual Turnover Slab</Label>
                        <Select
                          value={String(business.annual_turnover_slab || "below_20l")}
                          onValueChange={(v) => setBusiness({ ...business, annual_turnover_slab: v })}
                        >
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="below_20l">Below ₹20 Lakhs</SelectItem>
                            <SelectItem value="20l_to_40l">₹20L – ₹40L</SelectItem>
                            <SelectItem value="40l_to_1_5cr">₹40L – ₹1.5 Cr</SelectItem>
                            <SelectItem value="above_1_5cr">Above ₹1.5 Cr</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <Label>GST Invoice Prefix</Label>
                      <Input className="font-mono uppercase" value={String(business.invoice_prefix || "INV")} onChange={(e) => setBusiness({ ...business, invoice_prefix: e.target.value.toUpperCase() })} />
                    </div>
                    <div className="space-y-1">
                      <Label>Non-GST Receipt Prefix</Label>
                      <Input className="font-mono uppercase" value={String(business.non_gst_prefix || "RCPT")} onChange={(e) => setBusiness({ ...business, non_gst_prefix: e.target.value.toUpperCase() })} />
                    </div>
                    <div className="space-y-1">
                      <Label>Job Card Prefix</Label>
                      <Input className="font-mono uppercase" value={String(business.job_card_prefix || "JC")} onChange={(e) => setBusiness({ ...business, job_card_prefix: e.target.value.toUpperCase() })} />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label>UPI ID (for QR / Deep Link)</Label>
                      <Input placeholder="workshop@icici" value={String(business.upi_id || "")} onChange={(e) => setBusiness({ ...business, upi_id: e.target.value })} />
                    </div>
                    <div className="space-y-1">
                      <Label>UPI Payee Name</Label>
                      <Input value={String(business.upi_name || "")} onChange={(e) => setBusiness({ ...business, upi_name: e.target.value })} />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label>Accepted Payment Methods</Label>
                    <div className="flex flex-wrap gap-2">
                      {PAYMENT_OPTIONS.map((pm) => {
                        const list = Array.isArray(business.accepted_payment_methods)
                          ? (business.accepted_payment_methods as string[])
                          : [];
                        const active = list.includes(pm);
                        return (
                          <button
                            type="button"
                            key={pm}
                            onClick={() => togglePaymentMethod(pm)}
                            className={`px-3 py-1.5 rounded-md border text-xs uppercase font-medium ${
                              active ? "border-primary bg-primary/15 text-primary" : "border-border text-muted-foreground"
                            }`}
                          >
                            {pm.replace("_", " ")}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <Button type="submit" disabled={saving}>
                    {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save Tax & Payment Settings
                  </Button>
                </form>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="modules">
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              { title: "Branch Details", desc: "Add or update workshop branches", href: "/branches" },
              { title: "Service Pricing", desc: "Configure service rates, packages & SAC codes", href: "/services" },
              { title: "Notification Templates", desc: "Edit WhatsApp, SMS & Email templates", href: "/notifications" },
            ].map((item) => (
              <Card key={item.href} className="p-5 flex flex-col justify-between space-y-4">
                <div>
                  <h3 className="font-semibold text-sm">{item.title}</h3>
                  <p className="text-xs text-muted-foreground mt-1">{item.desc}</p>
                </div>
                <Link href={item.href}>
                  <Button variant="outline" size="sm" className="w-full justify-between">
                    Configure <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </Link>
              </Card>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="demo">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Demonstration Sample Data (Isolated)</CardTitle>
              <CardDescription>
                Sample workshop data is strictly isolated with <code>is_demo = true</code> and can be purged anytime without affecting live records.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex gap-3">
              <Button variant="outline" disabled={saving} onClick={() => handleDemoAction("load_demo_data")}>
                Load Sample Workshop Data
              </Button>
              <Button variant="destructive" disabled={saving} onClick={() => handleDemoAction("clear_demo_data")}>
                Purge All Demo Data
              </Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
