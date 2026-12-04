"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Gauge,
  Wrench,
  Package,
  ReceiptIndianRupee,
  CalendarClock,
  Car,
  ShieldCheck,
} from "lucide-react";
import { TorqueGridLogo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default function HomePage() {
  const [businessName, setBusinessName] = useState("Apex Automotive Workshop");
  const [tagline, setTagline] = useState(
    "Wheel Alignment, Tyres, Car Wash, Detailing & Multi-Brand Automobile Service"
  );
  const [initialized, setInitialized] = useState(true);

  useEffect(() => {
    fetch("/api/auth/setup-owner")
      .then((r) => r.json())
      .then((d) => {
        setInitialized(Boolean(d.initialized));
        if (d.business?.business_name) setBusinessName(d.business.business_name);
        if (d.business?.tagline) setTagline(d.business.tagline);
      })
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-[#0D0F12] text-slate-100">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#0D0F12]/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <TorqueGridLogo />
          <div className="flex items-center gap-3">
            <Link href="/book">
              <Button variant="outline" className="border-white/20 bg-white/5 text-white hover:bg-white/10">
                <CalendarClock className="h-4 w-4" /> Book Service
              </Button>
            </Link>
            <Link href={initialized ? "/login" : "/setup"}>
              <Button className="font-semibold">
                {initialized ? "Staff & Owner Login" : "Initial Setup"} <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden border-b border-white/10">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(225,6,0,0.18),_transparent_55%)]" />
        <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:py-28">
          <Badge className="mb-5 bg-primary/15 text-primary border-primary/30 px-3 py-1">
            Dedicated Automotive Workshop Management Portal
          </Badge>
          <h1 className="max-w-4xl text-4xl font-extrabold tracking-tight sm:text-6xl leading-[1.08]">
            {businessName} — <span className="text-primary">Operations & Service Control</span>
          </h1>
          <p className="mt-5 max-w-2xl text-base sm:text-lg text-slate-400 leading-relaxed">
            {tagline}. Unified management for customer intake, job cards, 3D wheel alignment, wheel
            balancing, car wash & detailing, tyre inventory, GST billing, staff roles, and multi-branch reporting.
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-4">
            <Link href="/login">
              <Button size="lg" className="h-12 px-7 text-base font-semibold">
                Open Workshop Console <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link href="/book">
              <Button
                size="lg"
                variant="outline"
                className="h-12 px-7 text-base border-white/20 bg-white/5 text-white hover:bg-white/10"
              >
                <Car className="h-4 w-4" /> Customer Online Booking
              </Button>
            </Link>
            {!initialized && (
              <Link href="/setup">
                <Button size="lg" variant="secondary" className="h-12 px-7 text-base">
                  First-Time Owner Setup
                </Button>
              </Link>
            )}
          </div>

          <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: Wrench, title: "Job Cards & Bays", sub: "Vehicle intake, damage log & approvals" },
              { icon: Gauge, title: "3D Alignment & Balancing", sub: "Before/after camber, toe & thrust specs" },
              { icon: Package, title: "Tyre & Parts Stock", sub: "Barcode, DOT batches & branch transfers" },
              { icon: ReceiptIndianRupee, title: "GST & Non-GST Billing", sub: "CGST/SGST/IGST, A4/Thermal PDF & UPI" },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-xl border border-white/10 bg-[#14171C] p-4 flex items-start gap-3"
                >
                  <div className="rounded-lg bg-primary/15 p-2 text-primary">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div>
                    <p className="font-semibold text-sm text-white">{item.title}</p>
                    <p className="text-xs text-slate-400 mt-0.5">{item.sub}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="grid gap-6 md:grid-cols-3">
          {[
            {
              icon: ShieldCheck,
              title: "Role-Based Access Control",
              desc: "Dedicated permissions for Business Owner, Branch Manager, Accountant, Technician, Inventory Manager, and Receptionist.",
            },
            {
              icon: CalendarClock,
              title: "Online Slot Booking & Alerts",
              desc: "Customers can book appointments online while automated WhatsApp/SMS templates and mileage reminders keep bays full.",
            },
            {
              icon: Package,
              title: "Multi-Branch Operations",
              desc: "Centralized customer & vehicle registry across all branches with branch-wise stock, staff, billing, and consolidated P&L.",
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <Card key={feat.title} className="bg-[#14171C] border-white/10 text-slate-100">
                <CardHeader>
                  <Icon className="h-6 w-6 text-primary mb-2" />
                  <CardTitle className="text-lg">{feat.title}</CardTitle>
                  <CardDescription className="text-slate-400 text-sm leading-relaxed">
                    {feat.desc}
                  </CardDescription>
                </CardHeader>
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}
