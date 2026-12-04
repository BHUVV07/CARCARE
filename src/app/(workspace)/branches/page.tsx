"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Building2, Plus, Loader2 } from "lucide-react";
import { useWorkspace } from "@/components/layout/app-shell";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { INDIAN_STATE_CODES, formatINRCompact } from "@/lib/utils";

interface BranchStatsRow {
  id: string;
  name: string;
  code: string;
  city: string | null;
  state: string | null;
  phone: string | null;
  gstin: string | null;
  is_headquarters: boolean;
  revenue: number;
  staffCount: number;
  stockUnits: number;
}

export default function BranchesPage() {
  const { refreshSession } = useWorkspace();
  const [branches, setBranches] = useState<BranchStatsRow[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: "",
    code: "",
    city: "",
    stateCode: "27",
    phone: "",
    address: "",
    gstin: "",
  });

  const loadBranches = useCallback(async () => {
    const res = await fetch("/api/branches");
    if (res.ok) setBranches((await res.json()).branches || []);
  }, []);

  useEffect(() => {
    loadBranches();
  }, [loadBranches]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      const stateName = INDIAN_STATE_CODES.find((s) => s.code === form.stateCode)?.name || "Maharashtra";
      const res = await fetch("/api/branches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          code: form.code,
          city: form.city,
          state: stateName,
          state_code: form.stateCode,
          phone: form.phone,
          address: form.address,
          gstin: form.gstin,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || "Failed to add branch");
        return;
      }
      setModalOpen(false);
      await loadBranches();
      await refreshSession();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Workshop Branches</h1>
          <p className="text-xs text-muted-foreground">
            Manage multiple workshop locations with branch-specific stock & staff and centralized customer/vehicle records
          </p>
        </div>
        <Button onClick={() => { setError(""); setModalOpen(true); }}>
          <Plus className="h-4 w-4" /> Add Branch
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {branches.map((b) => (
          <Card key={b.id}>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Building2 className="h-4 w-4 text-primary" /> {b.name}
                </CardTitle>
                <Badge variant={b.is_headquarters ? "default" : "outline"}>{b.code}</Badge>
              </div>
              <CardDescription>
                {b.city || "-"}, {b.state || "-"} • {b.phone || "-"}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-3 gap-2 pt-2 border-t text-center">
              <div>
                <p className="text-[11px] text-muted-foreground">Revenue</p>
                <p className="font-mono font-bold text-sm">{formatINRCompact(b.revenue)}</p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">Staff</p>
                <p className="font-mono font-bold text-sm">{b.staffCount}</p>
              </div>
              <div>
                <p className="text-[11px] text-muted-foreground">Stock Units</p>
                <p className="font-mono font-bold text-sm">{b.stockUnits}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add Workshop Branch</DialogTitle>
            <DialogDescription>Create an additional branch under your single business account.</DialogDescription>
          </DialogHeader>
          {error && <p className="text-xs text-destructive bg-destructive/10 p-2 rounded">{error}</p>}
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Branch Name *</Label>
                <Input required placeholder="Wakad Alignment Bay" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Short Code *</Label>
                <Input required placeholder="WKD" className="font-mono uppercase" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} />
              </div>
              <div className="space-y-1.5">
                <Label>City *</Label>
                <Input required value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>State</Label>
                <Select value={form.stateCode} onValueChange={(v) => setForm({ ...form, stateCode: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {INDIAN_STATE_CODES.map((s) => <SelectItem key={s.code} value={s.code}>{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <Input placeholder="Branch Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <Input placeholder="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            <Input placeholder="Branch GSTIN (if separate)" className="font-mono uppercase" value={form.gstin} onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />} Create Branch
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
