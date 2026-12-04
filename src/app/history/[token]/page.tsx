"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Car, Gauge, Disc, Wrench, Printer } from "lucide-react";
import { TorqueGridLogo } from "@/components/brand/logo";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDisplayRegNumber, formatINR } from "@/lib/utils";

export default function ShareableVehicleHistoryPage() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<{
    vehicle: {
      registration_number: string;
      manufacturer: string;
      model: string;
      variant: string | null;
      fuel_type: string;
      manufacturing_year: number | null;
      current_odometer: number;
      tyre_spec_front: string | null;
      business: { business_name: string; city: string; phone: string } | null;
    };
    serviceHistory: Array<{
      id: string;
      service_date: string;
      odometer_reading: number;
      services_summary: Array<{ description: string }>;
      total_amount: number;
    }>;
    alignmentRecords: Array<{
      id: string;
      created_at: string;
      odometer_reading: number;
      alignment_status: string;
      technician_observations: string | null;
    }>;
    tyreReplacements: Array<{
      id: string;
      fitted_at: string;
      position: string;
      new_tyre_brand: string;
      new_tyre_size: string;
      odometer_at_fitment: number;
      warranty_expiry: string | null;
    }>;
  } | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/api/public/vehicle-history/${token}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.error) setError(d.error);
        else setData(d);
      })
      .catch(() => setError("Could not load vehicle history"));
  }, [token]);

  return (
    <div className="min-h-screen bg-[#0D0F12] text-slate-100 p-4 py-10">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="no-print flex items-center justify-between">
          <TorqueGridLogo />
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print Service Record
          </Button>
        </div>

        {error ? (
          <Card className="bg-[#14171C] border-white/10 p-8 text-center text-red-400">{error}</Card>
        ) : !data ? (
          <Card className="bg-[#14171C] border-white/10 p-8 text-center text-slate-400">
            Loading verified digital vehicle service record...
          </Card>
        ) : (
          <>
            <Card className="bg-[#14171C] border-white/10 text-slate-100">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <Badge className="mb-2">Verified Digital Service Book</Badge>
                    <CardTitle className="text-2xl font-mono flex items-center gap-2">
                      <Car className="h-6 w-6 text-primary" />
                      {formatDisplayRegNumber(data.vehicle.registration_number)}
                    </CardTitle>
                    <CardDescription className="text-slate-400 mt-1">
                      {data.vehicle.manufacturer} {data.vehicle.model} {data.vehicle.variant || ""} •{" "}
                      {data.vehicle.fuel_type.toUpperCase()} •{" "}
                      {data.vehicle.current_odometer.toLocaleString("en-IN")} km
                    </CardDescription>
                  </div>
                  <div className="text-right text-xs text-slate-400">
                    <p className="font-semibold text-white">{data.vehicle.business?.business_name}</p>
                    <p>{data.vehicle.business?.city} • {data.vehicle.business?.phone}</p>
                  </div>
                </div>
              </CardHeader>
            </Card>

            <div className="grid gap-6 md:grid-cols-2">
              <Card className="bg-[#14171C] border-white/10 text-slate-100">
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Wrench className="h-4 w-4 text-primary" /> Service History ({data.serviceHistory.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {data.serviceHistory.map((h) => (
                    <div key={h.id} className="rounded-lg border border-white/10 p-3 text-xs space-y-1">
                      <div className="flex justify-between font-semibold">
                        <span>{h.service_date} • {h.odometer_reading.toLocaleString("en-IN")} km</span>
                        <span className="font-mono text-primary">{formatINR(h.total_amount)}</span>
                      </div>
                      <p className="text-slate-400">
                        {(h.services_summary || []).map((s) => s.description).join(", ")}
                      </p>
                    </div>
                  ))}
                  {data.serviceHistory.length === 0 && (
                    <p className="text-xs text-slate-400">No service visits logged yet.</p>
                  )}
                </CardContent>
              </Card>

              <Card className="bg-[#14171C] border-white/10 text-slate-100">
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Gauge className="h-4 w-4 text-primary" /> Wheel Alignment History ({data.alignmentRecords.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {data.alignmentRecords.map((a) => (
                    <div key={a.id} className="rounded-lg border border-white/10 p-3 text-xs space-y-1">
                      <div className="flex justify-between font-semibold">
                        <span>{a.created_at.slice(0, 10)} • {a.odometer_reading.toLocaleString("en-IN")} km</span>
                        <Badge variant="outline">{a.alignment_status.replace(/_/g, " ")}</Badge>
                      </div>
                      <p className="text-slate-400">{a.technician_observations || "Completed to spec"}</p>
                    </div>
                  ))}
                  {data.alignmentRecords.length === 0 && (
                    <p className="text-xs text-slate-400">No alignment history logged yet.</p>
                  )}
                </CardContent>
              </Card>
            </div>

            <Card className="bg-[#14171C] border-white/10 text-slate-100">
              <CardHeader>
                <CardTitle className="text-base flex items-center gap-2">
                  <Disc className="h-4 w-4 text-primary" /> Tyre Replacement Records ({data.tyreReplacements.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {data.tyreReplacements.map((t) => (
                  <div key={t.id} className="flex justify-between border border-white/10 rounded-lg p-3 text-xs">
                    <div>
                      <p className="font-semibold">{t.new_tyre_brand} ({t.new_tyre_size})</p>
                      <p className="text-slate-400">
                        Fitted {t.fitted_at} at {t.odometer_at_fitment.toLocaleString("en-IN")} km • Position: {t.position}
                      </p>
                    </div>
                    {t.warranty_expiry && (
                      <Badge variant="secondary">Warranty till {t.warranty_expiry}</Badge>
                    )}
                  </div>
                ))}
                {data.tyreReplacements.length === 0 && (
                  <p className="text-xs text-slate-400">No tyre replacement records yet.</p>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
