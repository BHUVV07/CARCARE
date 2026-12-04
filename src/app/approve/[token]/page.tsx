"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { CheckCircle2, XCircle, Wrench } from "lucide-react";
import { TorqueGridLogo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatDisplayRegNumber, formatINR } from "@/lib/utils";

interface ApprovalJobCard {
  id: string;
  job_number: string;
  status: string;
  odometer_reading: number;
  vehicle_condition: string | null;
  existing_damage_notes: string | null;
  customer_complaints: string | null;
  estimated_total: number;
  customer_approval_status: string;
  business: { business_name: string; phone: string; city: string } | null;
  customers: { full_name: string; mobile: string } | null;
  vehicles: { registration_number: string; manufacturer: string; model: string } | null;
  job_card_services: Array<{ service_name: string; quantity: number; total_amount: number }>;
  job_card_parts: Array<{ product_name: string; quantity: number; total_amount: number }>;
}

export default function DigitalApprovalPage() {
  const { token } = useParams<{ token: string }>();
  const [job, setJob] = useState<ApprovalJobCard | null>(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch(`/api/public/job-card-approval/${token}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.error) setError(d.error);
        else setJob(d.jobCard);
      })
      .catch(() => setError("Unable to load job card"));
  }, [token]);

  const submitDecision = async (decision: "approved" | "rejected") => {
    setSubmitting(true);
    try {
      const res = await fetch(`/api/public/job-card-approval/${token}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      if (res.ok && job) {
        setJob({ ...job, customer_approval_status: decision });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0D0F12] text-slate-100 p-4 py-10">
      <div className="max-w-xl mx-auto space-y-6">
        <div className="flex justify-center">
          <TorqueGridLogo />
        </div>

        {error ? (
          <Card className="bg-[#14171C] border-white/10 p-6 text-center text-red-400 text-sm">
            {error}
          </Card>
        ) : !job ? (
          <Card className="bg-[#14171C] border-white/10 p-6 text-center text-slate-400 text-sm">
            Loading job card estimate...
          </Card>
        ) : (
          <Card className="bg-[#14171C] border-white/10 text-slate-100">
            <CardHeader>
              <div className="flex items-center justify-between">
                <Badge variant="outline" className="font-mono">{job.job_number}</Badge>
                <Badge
                  variant={
                    job.customer_approval_status === "approved"
                      ? "success"
                      : job.customer_approval_status === "rejected"
                      ? "destructive"
                      : "warning"
                  }
                >
                  {job.customer_approval_status.toUpperCase()}
                </Badge>
              </div>
              <CardTitle className="mt-2 flex items-center gap-2">
                <Wrench className="h-5 w-5 text-primary" />
                {job.business?.business_name} — Work Estimate Approval
              </CardTitle>
              <CardDescription className="text-slate-400">
                Vehicle:{" "}
                <strong className="font-mono text-white">
                  {job.vehicles ? formatDisplayRegNumber(job.vehicles.registration_number) : "-"}
                </strong>{" "}
                ({job.vehicles?.manufacturer} {job.vehicles?.model}) •{" "}
                {job.odometer_reading.toLocaleString("en-IN")} km
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-lg bg-[#0D0F12] p-3 text-xs space-y-1 border border-white/10">
                <p><span className="text-slate-400">Customer:</span> {job.customers?.full_name}</p>
                <p><span className="text-slate-400">Complaints:</span> {job.customer_complaints || "-"}</p>
                <p><span className="text-slate-400">Condition Noted:</span> {job.existing_damage_notes || job.vehicle_condition || "Checked"}</p>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Requested Services & Parts
                </p>
                {job.job_card_services.map((s, idx) => (
                  <div key={idx} className="flex justify-between text-sm border-b border-white/10 pb-2">
                    <span>{s.service_name} × {s.quantity}</span>
                    <span className="font-mono">{formatINR(s.total_amount)}</span>
                  </div>
                ))}
                {job.job_card_parts.map((p, idx) => (
                  <div key={idx} className="flex justify-between text-sm border-b border-white/10 pb-2">
                    <span>{p.product_name} × {p.quantity}</span>
                    <span className="font-mono">{formatINR(p.total_amount)}</span>
                  </div>
                ))}
                <div className="flex justify-between text-base font-bold pt-2">
                  <span>Estimated Total (incl. GST)</span>
                  <span className="font-mono text-primary">{formatINR(job.estimated_total)}</span>
                </div>
              </div>

              {job.customer_approval_status === "pending" && (
                <div className="grid grid-cols-2 gap-3 pt-2">
                  <Button
                    variant="outline"
                    className="border-red-500/40 text-red-400 hover:bg-red-500/10"
                    disabled={submitting}
                    onClick={() => submitDecision("rejected")}
                  >
                    <XCircle className="h-4 w-4" /> Decline
                  </Button>
                  <Button disabled={submitting} onClick={() => submitDecision("approved")}>
                    <CheckCircle2 className="h-4 w-4" /> Approve Work
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
