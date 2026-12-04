"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Plus, Sparkles, Edit, Clock, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatINR } from "@/lib/utils";

interface ServiceItem {
  id: string;
  category_id: string | null;
  name: string;
  code: string;
  sac_code: string;
  base_price: number;
  gst_rate: number;
  estimated_duration_mins: number;
  is_package: boolean;
  default_discount_pct: number;
  is_active: boolean;
  service_categories: { id: string; name: string } | null;
  revenue_stats?: { count: number; revenue: number };
}

export default function ServicesPage() {
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    id: "",
    name: "",
    code: "",
    category_id: "",
    sac_code: "998729",
    base_price: 500,
    gst_rate: 18,
    estimated_duration_mins: 45,
    is_package: false,
    default_discount_pct: 0,
    is_active: true,
  });

  const loadServices = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/services");
      if (res.ok) {
        const d = await res.json();
        setServices(d.services || []);
        setCategories(d.categories || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadServices();
  }, [loadServices]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const method = form.id ? "PATCH" : "POST";
      const res = await fetch("/api/services", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          category_id: form.category_id || null,
        }),
      });
      if (res.ok) {
        setModalOpen(false);
        await loadServices();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Service Catalogue & Packages</h1>
          <p className="text-xs text-muted-foreground">
            Manage alignment, balancing, wash, detailing, tyre & custom workshop packages with SAC & GST rates
          </p>
        </div>
        <Button
          onClick={() => {
            setForm({
              id: "",
              name: "",
              code: "",
              category_id: categories[0]?.id || "",
              sac_code: "998729",
              base_price: 500,
              gst_rate: 18,
              estimated_duration_mins: 45,
              is_package: false,
              default_discount_pct: 0,
              is_active: true,
            });
            setModalOpen(true);
          }}
        >
          <Plus className="h-4 w-4" /> Create Service / Package
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="h-4 w-4 text-primary" /> Active Workshop Services ({services.length})
          </CardTitle>
          <CardDescription>Service-wise pricing, SAC codes, duration, and cumulative billed revenue</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Service Name</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>SAC / GST</TableHead>
                <TableHead>Duration</TableHead>
                <TableHead>Base Price</TableHead>
                <TableHead>Billed Revenue</TableHead>
                <TableHead className="text-right">Edit</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                    Loading services...
                  </TableCell>
                </TableRow>
              ) : (
                services.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>
                      <div className="font-medium flex items-center gap-2">
                        <span>{s.name}</span>
                        {s.is_package && <Badge variant="default">Package</Badge>}
                        {!s.is_active && <Badge variant="destructive">Disabled</Badge>}
                      </div>
                      <span className="text-[11px] font-mono text-muted-foreground">{s.code}</span>
                    </TableCell>
                    <TableCell>{s.service_categories?.name || "General"}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {s.sac_code} • {s.gst_rate}%
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                        <Clock className="h-3.5 w-3.5" /> {s.estimated_duration_mins} min
                      </span>
                    </TableCell>
                    <TableCell className="font-mono font-semibold">
                      <span className="inline-flex items-center">
                        {formatINR(s.base_price)}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="font-mono text-xs font-semibold text-emerald-500">
                        {formatINR(s.revenue_stats?.revenue || 0)}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {s.revenue_stats?.count || 0} billed
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setForm({
                            id: s.id,
                            name: s.name,
                            code: s.code,
                            category_id: s.category_id || "",
                            sac_code: s.sac_code,
                            base_price: s.base_price,
                            gst_rate: s.gst_rate,
                            estimated_duration_mins: s.estimated_duration_mins,
                            is_package: s.is_package,
                            default_discount_pct: s.default_discount_pct,
                            is_active: s.is_active,
                          });
                          setModalOpen(true);
                        }}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{form.id ? "Edit Service" : "Add Workshop Service / Package"}</DialogTitle>
            <DialogDescription>Configure service pricing, GST rate, duration, and default discount.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Service Name *</Label>
                <Input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Ceramic Coating 9H Package"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Service Code *</Label>
                <Input
                  required
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                  placeholder="SRV-CERAMIC"
                  className="font-mono uppercase"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select value={form.category_id} onValueChange={(v) => setForm({ ...form, category_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Category" /></SelectTrigger>
                  <SelectContent>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Base Price (₹ excl. GST)</Label>
                <Input
                  type="number"
                  required
                  value={form.base_price}
                  onChange={(e) => setForm({ ...form, base_price: Number(e.target.value) })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>GST Rate (%)</Label>
                <Input
                  type="number"
                  value={form.gst_rate}
                  onChange={(e) => setForm({ ...form, gst_rate: Number(e.target.value) })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>SAC Code</Label>
                <Input
                  value={form.sac_code}
                  onChange={(e) => setForm({ ...form, sac_code: e.target.value })}
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Duration (minutes)</Label>
                <Input
                  type="number"
                  value={form.estimated_duration_mins}
                  onChange={(e) => setForm({ ...form, estimated_duration_mins: Number(e.target.value) })}
                />
              </div>
            </div>
            <div className="flex items-center justify-between border rounded-lg p-3">
              <span className="text-xs font-medium">Mark as Service Package</span>
              <Switch
                checked={form.is_package}
                onCheckedChange={(v) => setForm({ ...form, is_package: v })}
              />
            </div>
            <div className="flex items-center justify-between border rounded-lg p-3">
              <span className="text-xs font-medium">Service Active</span>
              <Switch
                checked={form.is_active}
                onCheckedChange={(v) => setForm({ ...form, is_active: v })}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Service
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
