"use client";

import React, { useEffect, useState, useCallback } from "react";
import { UserCog, Plus, CalendarCheck, IndianRupee, KeyRound, Shield, Power, Loader2 } from "lucide-react";
import { useWorkspace } from "@/components/layout/app-shell";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ALL_PERMISSION_CODES, type RoleCode } from "@/lib/auth/rbac";
import { formatINR } from "@/lib/utils";

interface EmployeeRow {
  id: string;
  user_id: string | null;
  branch_id: string;
  employee_code: string;
  full_name: string;
  phone: string;
  email: string | null;
  role_code: RoleCode;
  designation: string;
  monthly_salary: number;
  status: string;
  branches: { name: string; code: string } | null;
  users: { id: string; is_active: boolean; custom_permissions: string[]; role_code: string } | null;
  performance: { assigned: number; completed: number; revenue: number };
}

export default function EmployeesPage() {
  const { selectedBranchId, branches, session } = useWorkspace();
  const [employees, setEmployees] = useState<EmployeeRow[]>([]);
  const [attendance, setAttendance] = useState<Array<{ id: string; status: string; employees: { full_name: string } | null }>>([]);
  const [salaries, setSalaries] = useState<Array<{ id: string; salary_month: string; net_paid: number; payment_date: string; employees: { full_name: string } | null }>>([]);

  const [addOpen, setAddOpen] = useState(false);
  const [salOpen, setSalOpen] = useState(false);
  const [permTarget, setPermTarget] = useState<EmployeeRow | null>(null);
  const [pwdTarget, setPwdTarget] = useState<EmployeeRow | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    full_name: "",
    phone: "",
    email: "",
    role_code: "technician",
    designation: "Alignment Technician",
    branch_id: "",
    monthly_salary: 18000,
    specialization: "",
    create_login: true,
    password: "",
  });

  const [salForm, setSalForm] = useState({
    employee_id: "",
    salary_month: new Date().toISOString().slice(0, 7),
    base_salary: 18000,
    incentives: 0,
    deductions: 0,
    payment_method: "bank_transfer",
  });

  const [permForm, setPermForm] = useState({
    role_code: "technician" as RoleCode,
    branch_id: "",
    custom_permissions: [] as string[],
  });

  const loadAll = useCallback(async () => {
    const qs = selectedBranchId ? `?branchId=${selectedBranchId}` : "";
    const res = await fetch(`/api/employees${qs}`);
    if (res.ok) {
      const d = await res.json();
      setEmployees(d.employees || []);
      setAttendance(d.todayAttendance || []);
      setSalaries(d.salaryRecords || []);
    }
  }, [selectedBranchId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          branch_id: form.branch_id || (selectedBranchId !== "all" ? selectedBranchId : branches[0]?.id),
        }),
      });
      if (res.ok) {
        setAddOpen(false);
        await loadAll();
      } else {
        alert((await res.json()).error || "Failed to add employee");
      }
    } finally {
      setSaving(false);
    }
  };

  const markAttendance = async (employeeId: string, status: string) => {
    await fetch("/api/employees", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "mark_attendance", employee_id: employeeId, status }),
    });
    loadAll();
  };

  const handlePaySalary = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/employees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "pay_salary", ...salForm }),
      });
      if (res.ok) {
        setSalOpen(false);
        await loadAll();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAccount = async (emp: EmployeeRow) => {
    const currentlyActive = emp.users ? emp.users.is_active : emp.status === "active";
    const res = await fetch("/api/employees", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "toggle_account",
        employee_id: emp.id,
        user_id: emp.user_id,
        is_active: !currentlyActive,
      }),
    });
    if (res.ok) loadAll();
    else alert((await res.json()).error || "Failed to toggle account");
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pwdTarget?.user_id) return;
    setSaving(true);
    try {
      const res = await fetch("/api/employees", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reset_password",
          user_id: pwdTarget.user_id,
          new_password: newPassword,
        }),
      });
      if (res.ok) {
        setPwdTarget(null);
        setNewPassword("");
        alert("Employee password reset successfully.");
      } else {
        alert((await res.json()).error || "Failed to reset password");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSavePermissions = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!permTarget) return;
    setSaving(true);
    try {
      const res = await fetch("/api/employees", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_permissions",
          employee_id: permTarget.id,
          user_id: permTarget.user_id,
          ...permForm,
        }),
      });
      if (res.ok) {
        setPermTarget(null);
        await loadAll();
      }
    } finally {
      setSaving(false);
    }
  };

  const toggleCustomPerm = (code: string) => {
    setPermForm((prev) => ({
      ...prev,
      custom_permissions: prev.custom_permissions.includes(code)
        ? prev.custom_permissions.filter((p) => p !== code)
        : [...prev.custom_permissions, code],
    }));
  };

  const isOwner = session?.roleCode === "business_owner";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Employees, Roles & Access Control</h1>
          <p className="text-xs text-muted-foreground">
            Manage Owner, Branch Manager, Accountant, Technician, Receptionist & Inventory Manager accounts, permissions, attendance & salaries
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setSalOpen(true)}>
            <IndianRupee className="h-4 w-4" /> Process Salary
          </Button>
          <Button onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" /> Add Staff Member
          </Button>
        </div>
      </div>

      <Tabs defaultValue="roster">
        <TabsList>
          <TabsTrigger value="roster">Staff Roster ({employees.length})</TabsTrigger>
          <TabsTrigger value="attendance">Today&apos;s Attendance ({attendance.length})</TabsTrigger>
          <TabsTrigger value="salaries">Salary Ledger ({salaries.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="roster">
          <Card>
            <CardContent className="pt-5">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Employee</TableHead>
                    <TableHead>Role & Branch</TableHead>
                    <TableHead>Account Status</TableHead>
                    <TableHead>Jobs (Done / Assigned)</TableHead>
                    <TableHead>Salary</TableHead>
                    <TableHead className="text-right">Controls & Attendance</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {employees.map((e) => {
                    const active = e.users ? e.users.is_active : e.status === "active";
                    return (
                      <TableRow key={e.id}>
                        <TableCell>
                          <div className="font-medium">{e.full_name}</div>
                          <div className="text-[11px] font-mono text-muted-foreground">
                            {e.employee_code} • {e.phone}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="capitalize">{e.role_code.replace(/_/g, " ")}</Badge>
                          <div className="text-xs text-muted-foreground mt-0.5">
                            {e.branches?.name || "HQ"} • {e.designation}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={active ? "success" : "destructive"}>
                            {active ? "Active" : "Disabled"}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {e.performance.completed} / {e.performance.assigned} ({formatINR(e.performance.revenue)})
                        </TableCell>
                        <TableCell className="font-mono">{formatINR(e.monthly_salary)}</TableCell>
                        <TableCell className="text-right space-x-1">
                          <Button size="sm" variant="outline" onClick={() => markAttendance(e.id, "present")} title="Mark Present">
                            <CalendarCheck className="h-3.5 w-3.5 text-emerald-500" />
                          </Button>
                          {isOwner && (
                            <>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setPermTarget(e);
                                  setPermForm({
                                    role_code: e.role_code,
                                    branch_id: e.branch_id,
                                    custom_permissions: e.users?.custom_permissions || [],
                                  });
                                }}
                                title="Role & Permissions"
                              >
                                <Shield className="h-3.5 w-3.5" />
                              </Button>
                              {e.user_id && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => {
                                    setPwdTarget(e);
                                    setNewPassword("");
                                  }}
                                  title="Reset Login Password"
                                >
                                  <KeyRound className="h-3.5 w-3.5" />
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleToggleAccount(e)}
                                title={active ? "Disable Account" : "Enable Account"}
                              >
                                <Power className={`h-3.5 w-3.5 ${active ? "text-amber-500" : "text-emerald-500"}`} />
                              </Button>
                            </>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="attendance">
          <Card>
            <CardContent className="pt-5 space-y-2">
              {attendance.map((a) => (
                <div key={a.id} className="flex justify-between border rounded-lg p-3 text-sm">
                  <span>{a.employees?.full_name}</span>
                  <Badge variant={a.status === "present" ? "success" : "warning"}>{a.status}</Badge>
                </div>
              ))}
              {attendance.length === 0 && (
                <p className="text-xs text-muted-foreground text-center py-6">Mark attendance from the Staff Roster tab.</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="salaries">
          <Card>
            <CardContent className="pt-5">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Month</TableHead>
                    <TableHead>Employee</TableHead>
                    <TableHead>Payment Date</TableHead>
                    <TableHead>Net Paid</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {salaries.map((s) => (
                    <TableRow key={s.id}>
                      <TableCell className="font-mono">{s.salary_month}</TableCell>
                      <TableCell>{s.employees?.full_name}</TableCell>
                      <TableCell className="text-xs">{s.payment_date}</TableCell>
                      <TableCell className="font-mono font-semibold text-emerald-500">{formatINR(s.net_paid)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Add Employee Modal */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <UserCog className="h-5 w-5 text-primary" /> Add Workshop Employee
            </DialogTitle>
            <DialogDescription>Assign role, branch, salary, and login credentials.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAdd} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input required placeholder="Full Name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
              <Input required placeholder="10-digit Mobile" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              <Select value={form.role_code} onValueChange={(v) => setForm({ ...form, role_code: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="branch_manager">Branch Manager</SelectItem>
                  <SelectItem value="accountant">Accountant</SelectItem>
                  <SelectItem value="technician">Technician</SelectItem>
                  <SelectItem value="inventory_manager">Inventory Manager</SelectItem>
                  <SelectItem value="receptionist">Receptionist</SelectItem>
                </SelectContent>
              </Select>
              <Input placeholder="Designation" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} />
              <Input type="number" placeholder="Monthly Salary (₹)" value={form.monthly_salary} onChange={(e) => setForm({ ...form, monthly_salary: Number(e.target.value) })} />
              <Select value={form.branch_id} onValueChange={(v) => setForm({ ...form, branch_id: v })}>
                <SelectTrigger><SelectValue placeholder="Assign Branch" /></SelectTrigger>
                <SelectContent>
                  {branches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="border rounded-lg p-3 space-y-2">
              <label className="flex items-center justify-between text-xs font-medium">
                <span>Provision Login Account for Employee</span>
                <Switch checked={form.create_login} onCheckedChange={(v) => setForm({ ...form, create_login: v })} />
              </label>
              {form.create_login && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <Input type="email" required placeholder="Login Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                  <Input type="password" required minLength={8} placeholder="Password (min 8)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />} Save Employee
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Role & Custom Permissions Modal */}
      <Dialog open={Boolean(permTarget)} onOpenChange={(o) => !o && setPermTarget(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Role & Permissions — {permTarget?.full_name}</DialogTitle>
            <DialogDescription>Assign primary role, home branch, and any extra module permissions.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSavePermissions} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Role</Label>
                <Select value={permForm.role_code} onValueChange={(v) => setPermForm({ ...permForm, role_code: v as RoleCode })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="business_owner">Business Owner</SelectItem>
                    <SelectItem value="branch_manager">Branch Manager</SelectItem>
                    <SelectItem value="accountant">Accountant</SelectItem>
                    <SelectItem value="technician">Technician</SelectItem>
                    <SelectItem value="inventory_manager">Inventory Manager</SelectItem>
                    <SelectItem value="receptionist">Receptionist</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Assigned Branch</Label>
                <Select value={permForm.branch_id} onValueChange={(v) => setPermForm({ ...permForm, branch_id: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {branches.map((b) => <SelectItem key={b.id} value={b.id}>{b.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label>Additional Granular Permissions (beyond role defaults)</Label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-56 overflow-y-auto border rounded-lg p-2.5">
                {ALL_PERMISSION_CODES.map((code) => {
                  const active = permForm.custom_permissions.includes(code);
                  return (
                    <button
                      type="button"
                      key={code}
                      onClick={() => toggleCustomPerm(code)}
                      className={`text-left text-[11px] font-mono px-2 py-1 rounded border ${
                        active ? "bg-primary/15 border-primary text-primary font-semibold" : "border-border text-muted-foreground"
                      }`}
                    >
                      {code}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setPermTarget(null)}>Cancel</Button>
              <Button type="submit" disabled={saving}>Save Access Control</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Reset Password Modal */}
      <Dialog open={Boolean(pwdTarget)} onOpenChange={(o) => !o && setPwdTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset Password — {pwdTarget?.full_name}</DialogTitle>
            <DialogDescription>Set a new login password (minimum 8 characters).</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleResetPassword} className="space-y-3">
            <Input
              type="password"
              required
              minLength={8}
              placeholder="Enter new password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setPwdTarget(null)}>Cancel</Button>
              <Button type="submit" disabled={saving}>Update Password</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Pay Salary Modal */}
      <Dialog open={salOpen} onOpenChange={setSalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Monthly Salary Payout</DialogTitle>
          </DialogHeader>
          <form onSubmit={handlePaySalary} className="space-y-3">
            <Select
              value={salForm.employee_id}
              onValueChange={(v) => {
                const emp = employees.find((x) => x.id === v);
                setSalForm({ ...salForm, employee_id: v, base_salary: emp?.monthly_salary || 0 });
              }}
            >
              <SelectTrigger><SelectValue placeholder="Select employee..." /></SelectTrigger>
              <SelectContent>
                {employees.map((e) => <SelectItem key={e.id} value={e.id}>{e.full_name}</SelectItem>)}
              </SelectContent>
            </Select>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Month (YYYY-MM)</Label>
                <Input value={salForm.salary_month} onChange={(e) => setSalForm({ ...salForm, salary_month: e.target.value })} />
              </div>
              <div>
                <Label>Base Salary (₹)</Label>
                <Input type="number" value={salForm.base_salary} onChange={(e) => setSalForm({ ...salForm, base_salary: Number(e.target.value) })} />
              </div>
              <div>
                <Label>Incentives (₹)</Label>
                <Input type="number" value={salForm.incentives} onChange={(e) => setSalForm({ ...salForm, incentives: Number(e.target.value) })} />
              </div>
              <div>
                <Label>Deductions (₹)</Label>
                <Input type="number" value={salForm.deductions} onChange={(e) => setSalForm({ ...salForm, deductions: Number(e.target.value) })} />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setSalOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>Confirm Salary Payment</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
