"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TorqueGridLogo } from "@/components/brand/logo";
import { createClient } from "@/lib/supabase/client";
import { INDIAN_STATE_CODES, WORKSHOP_TYPES } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertCircle, Loader2 } from "lucide-react";

export default function SetupOwnerPage() {
  const router = useRouter();
  const [alreadyInitialized, setAlreadyInitialized] = useState(false);
  const [supabaseConfigured, setSupabaseConfigured] = useState(true);
  const [form, setForm] = useState({
    businessName: "",
    workshopType: "multi_brand_workshop",
    ownerName: "",
    email: "",
    password: "",
    phone: "",
    city: "",
    stateCode: "27",
    isGstRegistered: false,
    gstin: "",
    loadDemoData: false,
  });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch("/api/auth/setup-owner")
      .then((r) => r.json())
      .then((d) => {
        if (d.configured === false) setSupabaseConfigured(false);
        if (d.initialized) setAlreadyInitialized(true);
      })
      .catch(() => {});
  }, []);

  const selectedState = INDIAN_STATE_CODES.find((s) => s.code === form.stateCode)?.name || "Maharashtra";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/setup-owner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, state: selectedState }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to initialize business");
        return;
      }

      const supabase = createClient();
      await supabase.auth.signInWithPassword({
        email: form.email,
        password: form.password,
      });

      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Setup error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#0D0F12] text-slate-100 p-4 py-10">
      <div className="w-full max-w-2xl space-y-6">
        <div className="flex justify-center">
          <Link href="/">
            <TorqueGridLogo />
          </Link>
        </div>

        <Card className="bg-[#14171C] border-white/10 text-slate-100">
          <CardHeader>
            <CardTitle className="text-xl">Initial Business Owner Setup</CardTitle>
            <CardDescription className="text-slate-400">
              Configure your automotive workshop&apos;s central business profile, HQ branch, and primary owner login.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {alreadyInitialized ? (
              <div className="space-y-4 text-center py-4">
                <p className="text-sm text-slate-300">
                  This workshop system has already been initialized by the Business Owner.
                </p>
                <Link href="/login">
                  <Button className="font-semibold">Go to Staff & Owner Sign In</Button>
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {!supabaseConfigured && (
                  <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-300 flex gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>
                      Create <code>.env.local</code> (from <code>.env.example</code>) with{" "}
                      <code>NEXT_PUBLIC_SUPABASE_URL</code>, <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>,
                      and <code>SUPABASE_SERVICE_ROLE_KEY</code>, run the SQL migrations in{" "}
                      <code>supabase/migrations/</code>, and restart <code>npm run dev</code>.
                    </span>
                  </div>
                )}
                {error && (
                  <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-400 flex gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Workshop Business Name</Label>
                    <Input
                      required
                      value={form.businessName}
                      onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                      placeholder="Apex Wheels & Auto Care"
                      className="bg-[#0D0F12] border-white/15"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Primary Workshop Focus</Label>
                    <Select
                      value={form.workshopType}
                      onValueChange={(v) => setForm({ ...form, workshopType: v })}
                    >
                      <SelectTrigger className="bg-[#0D0F12] border-white/15">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {WORKSHOP_TYPES.map((t) => (
                          <SelectItem key={t.value} value={t.value}>
                            {t.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Owner Full Name</Label>
                    <Input
                      required
                      value={form.ownerName}
                      onChange={(e) => setForm({ ...form, ownerName: e.target.value })}
                      className="bg-[#0D0F12] border-white/15"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Mobile Number (10-digit India)</Label>
                    <Input
                      required
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      placeholder="9822012345"
                      className="bg-[#0D0F12] border-white/15"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Owner Email</Label>
                    <Input
                      type="email"
                      required
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      className="bg-[#0D0F12] border-white/15"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Password (min 8 chars)</Label>
                    <Input
                      type="password"
                      required
                      minLength={8}
                      value={form.password}
                      onChange={(e) => setForm({ ...form, password: e.target.value })}
                      className="bg-[#0D0F12] border-white/15"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>City</Label>
                    <Input
                      required
                      value={form.city}
                      onChange={(e) => setForm({ ...form, city: e.target.value })}
                      placeholder="Pune"
                      className="bg-[#0D0F12] border-white/15"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>State (GST Place of Supply)</Label>
                    <Select
                      value={form.stateCode}
                      onValueChange={(v) => setForm({ ...form, stateCode: v })}
                    >
                      <SelectTrigger className="bg-[#0D0F12] border-white/15">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {INDIAN_STATE_CODES.map((s) => (
                          <SelectItem key={s.code} value={s.code}>
                            {s.code} — {s.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="rounded-lg border border-white/10 bg-[#0D0F12] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium">GST Registered Business?</p>
                      <p className="text-xs text-slate-400">
                        Enable if your workshop issues GST Tax Invoices with CGST/SGST/IGST
                      </p>
                    </div>
                    <Switch
                      checked={form.isGstRegistered}
                      onCheckedChange={(v) => setForm({ ...form, isGstRegistered: v })}
                    />
                  </div>
                  {form.isGstRegistered && (
                    <Input
                      value={form.gstin}
                      onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                      placeholder="27AABCA1234B1Z5"
                      className="bg-[#14171C] border-white/15 font-mono uppercase"
                    />
                  )}
                </div>

                <div className="flex items-center justify-between rounded-lg border border-white/10 bg-[#0D0F12] p-3">
                  <div>
                    <p className="text-xs font-medium">Load Isolated Demo Sample Data</p>
                    <p className="text-[11px] text-slate-400">Tagged is_demo, removable anytime in Settings</p>
                  </div>
                  <Switch
                    checked={form.loadDemoData}
                    onCheckedChange={(v) => setForm({ ...form, loadDemoData: v })}
                  />
                </div>

                <Button type="submit" className="w-full h-10 font-semibold" disabled={loading}>
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  Initialize Business System
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
