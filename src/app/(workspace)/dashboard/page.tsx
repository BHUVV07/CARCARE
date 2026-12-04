"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Car,
  Users,
  Gauge,
  Disc,
  Droplets,
  IndianRupee,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  CalendarClock,
  Wrench,
  Clock4,
  ArrowUpRight,
  RefreshCw,
  Building2,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { useWorkspace } from "@/components/layout/app-shell";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatINR, formatINRCompact, formatDisplayRegNumber, JOB_CARD_STATUSES } from "@/lib/utils";

interface DashboardPayload {
  period: string;
  kpis: {
    totalVehiclesServiced: number;
    vehiclesServicedToday: number;
    todayCustomers: number;
    totalCustomers: number;
    totalVehicleVisits: number;
    alignmentsCompleted: number;
    balancingCompleted: number;
    carWashesCompleted: number;
    tyresSold: number;
    dailyRevenue: number;
    monthlyRevenue: number;
    totalRevenue: number;
    totalExpenses: number;
    grossProfit: number;
    outstandingPayments: number;
    lowStockCount: number;
    pendingJobsCount: number;
    dueRemindersCount: number;
  };
  branchPerformance: Array<{
    id: string;
    name: string;
    code: string;
    city: string | null;
    jobsCount: number;
    revenue: number;
    expenses: number;
    profit: number;
  }>;
  lowStockProducts: Array<{
    id: string;
    name: string;
    sku: string;
    category: string;
    available: number;
    reorder_level: number;
  }>;
  upcomingAppointments: Array<{
    id: string;
    booking_code: string;
    customer_name: string;
    customer_phone: string;
    vehicle_reg_no: string;
    appointment_date: string;
    time_slot: string;
    status: string;
  }>;
  pendingJobs: Array<{
    id: string;
    job_number: string;
    status: string;
    priority: string;
    odometer_reading: number;
    customers: { full_name: string; mobile: string } | null;
    vehicles: { registration_number: string; manufacturer: string; model: string } | null;
  }>;
  recentTransactions: Array<{
    id: string;
    payment_number: string;
    amount: number;
    payment_method: string;
    payment_date: string;
    customers: { full_name: string } | null;
  }>;
  revenueTrend: Array<{ label: string; revenue: number; expenses: number }>;
}

export default function DashboardPage() {
  const { selectedBranchId, session } = useWorkspace();
  const [period, setPeriod] = useState("monthly");
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ period });
      if (selectedBranchId) qs.set("branchId", selectedBranchId);
      const res = await fetch(`/api/dashboard?${qs.toString()}`);
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, [period, selectedBranchId]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const kpis = data?.kpis;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {session?.business.business_name || "Workshop"} Operations Dashboard
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Complete business overview: daily & monthly revenue, branch performance, alignment bays, tyre sales & pending dues
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <Tabs value={period} onValueChange={setPeriod}>
            <TabsList>
              <TabsTrigger value="daily">Today</TabsTrigger>
              <TabsTrigger value="weekly">Weekly</TabsTrigger>
              <TabsTrigger value="monthly">Monthly</TabsTrigger>
              <TabsTrigger value="yearly">Yearly</TabsTrigger>
            </TabsList>
          </Tabs>
          <Button variant="outline" size="icon" onClick={loadDashboard} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-l-4 border-l-primary">
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardDescription>Daily / Monthly Revenue</CardDescription>
            <IndianRupee className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono">
              {formatINRCompact(kpis?.dailyRevenue ?? 0)}{" "}
              <span className="text-xs font-normal text-muted-foreground">today</span>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Monthly: <strong className="font-mono text-foreground">{formatINRCompact(kpis?.monthlyRevenue ?? 0)}</strong> •{" "}
              Profit:{" "}
              <span className={(kpis?.grossProfit ?? 0) >= 0 ? "text-emerald-500 font-semibold" : "text-red-500 font-semibold"}>
                {formatINRCompact(kpis?.grossProfit ?? 0)}
              </span>
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardDescription>Total Vehicles Serviced</CardDescription>
            <Car className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono">{kpis?.totalVehiclesServiced ?? 0}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Today: {kpis?.vehiclesServicedToday ?? 0} serviced • {kpis?.pendingJobsCount ?? 0} in bay
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardDescription>Today&apos;s Customers</CardDescription>
            <Users className="h-4 w-4 text-emerald-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono">{kpis?.todayCustomers ?? 0}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Total registered: {kpis?.totalCustomers ?? 0} • {kpis?.dueRemindersCount ?? 0} reminders due
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2 flex flex-row items-center justify-between">
            <CardDescription>Pending Payments & Expenses</CardDescription>
            <TrendingDown className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono text-amber-500">
              {formatINRCompact(kpis?.outstandingPayments ?? 0)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Period Expenses: {formatINRCompact(kpis?.totalExpenses ?? 0)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Automotive Service Metrics Strip */}
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-5">
        {[
          { label: "Wheel Alignments", value: kpis?.alignmentsCompleted ?? 0, icon: Gauge, color: "text-primary" },
          { label: "Wheel Balancing", value: kpis?.balancingCompleted ?? 0, icon: Disc, color: "text-sky-500" },
          { label: "Car Washes", value: kpis?.carWashesCompleted ?? 0, icon: Droplets, color: "text-cyan-500" },
          { label: "Tyres Sold", value: kpis?.tyresSold ?? 0, icon: TrendingUp, color: "text-emerald-500" },
          { label: "Low-Stock Alerts", value: kpis?.lowStockCount ?? 0, icon: AlertTriangle, color: "text-amber-500" },
        ].map((m) => {
          const Icon = m.icon;
          return (
            <Card key={m.label} className="p-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium">
                  {m.label}
                </p>
                <p className="text-xl font-bold font-mono mt-1">{m.value}</p>
              </div>
              <div className={`rounded-lg bg-muted p-2.5 ${m.color}`}>
                <Icon className="h-4 w-4" />
              </div>
            </Card>
          );
        })}
      </div>

      {/* Revenue Chart + Pending Jobs */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>7-Day Revenue vs Expenses</CardTitle>
              <CardDescription>Daily billed revenue against operational expenses</CardDescription>
            </div>
            <Link href="/reports">
              <Button variant="ghost" size="sm" className="text-xs">
                Full Analytics <ArrowUpRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="h-[270px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data?.revenueTrend || []}>
                <defs>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#E10600" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#E10600" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "hsl(var(--card))",
                    borderColor: "hsl(var(--border))",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Area type="monotone" dataKey="revenue" name="Revenue (₹)" stroke="#E10600" strokeWidth={2} fill="url(#revGrad)" />
                <Area type="monotone" dataKey="expenses" name="Expenses (₹)" stroke="#64748B" strokeWidth={2} fill="transparent" />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Wrench className="h-4 w-4 text-primary" /> Active Bay Jobs
              </CardTitle>
              <CardDescription>Vehicles currently inside workshop</CardDescription>
            </div>
            <Link href="/job-cards">
              <Button variant="ghost" size="sm" className="text-xs">View All</Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {(data?.pendingJobs || []).length === 0 ? (
              <p className="text-xs text-muted-foreground py-8 text-center">No active jobs on the bay right now.</p>
            ) : (
              data?.pendingJobs.map((job) => {
                const st = JOB_CARD_STATUSES.find((s) => s.value === job.status);
                return (
                  <Link
                    key={job.id}
                    href={`/job-cards?id=${job.id}`}
                    className="block rounded-lg border p-2.5 hover:bg-muted/40 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold">
                        {job.vehicles ? formatDisplayRegNumber(job.vehicles.registration_number) : job.job_number}
                      </span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full border ${st?.color || ""}`}>
                        {st?.label || job.status}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1 truncate">
                      {job.vehicles ? `${job.vehicles.manufacturer} ${job.vehicles.model}` : ""} • {job.customers?.full_name}
                    </p>
                  </Link>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      {/* Branch-Wise Performance */}
      {(data?.branchPerformance || []).length > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base flex items-center gap-2">
                <Building2 className="h-4 w-4 text-primary" /> Branch-Wise Performance ({period})
              </CardTitle>
              <CardDescription>Consolidated job volume, revenue, expenses, and net profit per branch</CardDescription>
            </div>
            <Link href="/branches">
              <Button variant="ghost" size="sm" className="text-xs">Manage Branches</Button>
            </Link>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Branch</TableHead>
                  <TableHead>City</TableHead>
                  <TableHead>Job Cards</TableHead>
                  <TableHead>Revenue</TableHead>
                  <TableHead>Expenses</TableHead>
                  <TableHead>Net Profit</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data?.branchPerformance.map((bp) => (
                  <TableRow key={bp.id}>
                    <TableCell className="font-medium">
                      {bp.name} <Badge variant="outline" className="ml-1 font-mono text-[10px]">{bp.code}</Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{bp.city || "-"}</TableCell>
                    <TableCell className="font-mono">{bp.jobsCount}</TableCell>
                    <TableCell className="font-mono">{formatINR(bp.revenue)}</TableCell>
                    <TableCell className="font-mono text-amber-500">{formatINR(bp.expenses)}</TableCell>
                    <TableCell className={`font-mono font-semibold ${bp.profit >= 0 ? "text-emerald-500" : "text-red-500"}`}>
                      {formatINR(bp.profit)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Bottom Operational Lists */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-sm flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-500" /> Low-Stock Products
            </CardTitle>
            <Link href="/inventory">
              <Button variant="ghost" size="sm" className="text-xs">Restock</Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {(data?.lowStockProducts || []).length === 0 ? (
              <p className="text-xs text-muted-foreground py-4 text-center">All items above reorder level.</p>
            ) : (
              data?.lowStockProducts.map((p) => (
                <div key={p.id} className="flex items-center justify-between text-xs border-b pb-2 last:border-0">
                  <div className="min-w-0 pr-2">
                    <p className="font-medium truncate">{p.name}</p>
                    <p className="text-[11px] text-muted-foreground font-mono">{p.sku}</p>
                  </div>
                  <Badge variant="warning">{p.available} / {p.reorder_level}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-sm flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-primary" /> Upcoming Appointments
            </CardTitle>
            <Link href="/appointments">
              <Button variant="ghost" size="sm" className="text-xs">Calendar</Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {(data?.upcomingAppointments || []).length === 0 ? (
              <p className="text-xs text-muted-foreground py-4 text-center">No upcoming bookings.</p>
            ) : (
              data?.upcomingAppointments.map((apt) => (
                <div key={apt.id} className="flex items-center justify-between text-xs border-b pb-2 last:border-0">
                  <div>
                    <p className="font-medium">
                      {apt.customer_name} • <span className="font-mono">{formatDisplayRegNumber(apt.vehicle_reg_no)}</span>
                    </p>
                    <p className="text-[11px] text-muted-foreground">{apt.appointment_date} at {apt.time_slot}</p>
                  </div>
                  <Badge variant="outline">{apt.status}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-sm flex items-center gap-2">
              <Clock4 className="h-4 w-4 text-emerald-500" /> Recent Payments
            </CardTitle>
            <Link href="/billing">
              <Button variant="ghost" size="sm" className="text-xs">Billing</Button>
            </Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {(data?.recentTransactions || []).length === 0 ? (
              <p className="text-xs text-muted-foreground py-4 text-center">No payments recorded yet.</p>
            ) : (
              data?.recentTransactions.map((tx) => (
                <div key={tx.id} className="flex items-center justify-between text-xs border-b pb-2 last:border-0">
                  <div>
                    <p className="font-medium">{tx.customers?.full_name || "Walk-in"}</p>
                    <p className="text-[11px] text-muted-foreground font-mono">
                      {tx.payment_number} • {tx.payment_method.toUpperCase()}
                    </p>
                  </div>
                  <span className="font-mono font-semibold text-emerald-500">+{formatINR(tx.amount)}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
