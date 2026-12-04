"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Gauge, Printer } from "lucide-react";
import { TorqueGridLogo } from "@/components/brand/logo";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDisplayRegNumber } from "@/lib/utils";

export default function PublicAlignmentReportPage() {
  const { token } = useParams<{ token: string }>();
  const [record, setRecord] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/api/public/alignment-report/${token}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.error) setError(d.error);
        else setRecord(d.record);
      })
      .catch(() => setError("Unable to load alignment report"));
  }, [token]);

  if (error) {
    return (
      <div className="min-h-screen bg-[#0D0F12] text-red-400 flex items-center justify-center p-6">
        {error}
      </div>
    );
  }

  if (!record) {
    return (
      <div className="min-h-screen bg-[#0D0F12] text-slate-400 flex items-center justify-center p-6">
        Loading alignment certificate...
      </div>
    );
  }

  const vehicles = record.vehicles as { registration_number: string; manufacturer: string; model: string } | null;
  const business = record.business as { business_name: string; city: string; phone: string } | null;
  const before = record.before_readings as Record<string, number>;
  const after = record.after_readings as Record<string, number>;

  return (
    <div className="min-h-screen bg-[#0D0F12] text-slate-100 p-4 py-10">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="no-print flex items-center justify-between">
          <TorqueGridLogo />
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print Report
          </Button>
        </div>

        <Card className="bg-[#14171C] border-white/10 text-slate-100 print-surface">
          <CardHeader>
            <div className="flex justify-between items-start">
              <div>
                <Badge className="mb-2">3D Wheel Alignment Certificate</Badge>
                <CardTitle className="text-xl flex items-center gap-2 font-mono">
                  <Gauge className="h-5 w-5 text-primary" />
                  {vehicles ? formatDisplayRegNumber(vehicles.registration_number) : "-"}
                </CardTitle>
                <CardDescription className="text-slate-400">
                  {vehicles?.manufacturer} {vehicles?.model} •{" "}
                  {Number(record.odometer_reading || 0).toLocaleString("en-IN")} km
                </CardDescription>
              </div>
              <div className="text-right text-xs text-slate-400">
                <p className="font-semibold text-white">{business?.business_name}</p>
                <p>{business?.city} • {business?.phone}</p>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <table className="w-full text-xs border border-white/10">
              <thead className="bg-white/5">
                <tr>
                  <th className="p-2 text-left">Geometry Metric</th>
                  <th className="p-2 text-center">Before (°)</th>
                  <th className="p-2 text-center">After (°)</th>
                </tr>
              </thead>
              <tbody>
                {Object.keys(before || {}).map((key) => (
                  <tr key={key} className="border-t border-white/10">
                    <td className="p-2 capitalize">{key.replace(/_/g, " ")}</td>
                    <td className="p-2 text-center font-mono text-amber-400">{before[key]}°</td>
                    <td className="p-2 text-center font-mono text-emerald-400 font-semibold">{after[key]}°</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="rounded-lg border border-white/10 p-3 text-xs space-y-1">
              <p><strong>Technician Notes:</strong> {String(record.technician_observations || "Aligned to OEM spec")}</p>
              <p><strong>Next Alignment Inspection:</strong> {String(record.recommended_followup_date || "-")} / {Number(record.recommended_followup_km || 0).toLocaleString("en-IN")} km</p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
