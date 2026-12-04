import { NextResponse } from "next/server";
import { getSessionContext, requirePermission } from "@/lib/auth/permissions";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { indianMobileSchema, sanitizeText } from "@/lib/security/sanitize";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const branchId = searchParams.get("branchId");

  const { context, errorResponse } = await getSessionContext(branchId);
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "employees:read");
  if (permErr) return permErr;

  const supabase = await createServerSupabaseClient();
  let empQuery = supabase
    .from("employees")
    .select("*, branches(name, code), users(id, is_active, custom_permissions, role_code)")
    .order("created_at", { ascending: false });

  if (branchId && branchId !== "all") empQuery = empQuery.eq("branch_id", branchId);

  const today = new Date().toISOString().slice(0, 10);
  const [empRes, attRes, salRes, jcRes] = await Promise.all([
    empQuery,
    supabase
      .from("employee_attendance")
      .select("*, employees(full_name, employee_code)")
      .eq("attendance_date", today),
    supabase
      .from("employee_salary_records")
      .select("*, employees(full_name, employee_code)")
      .order("payment_date", { ascending: false })
      .limit(60),
    supabase.from("job_cards").select("assigned_technician_id, status, estimated_total"),
  ]);

  const perfMap = new Map<string, { assigned: number; completed: number; revenue: number }>();
  for (const jc of jcRes.data || []) {
    if (!jc.assigned_technician_id) continue;
    const prev = perfMap.get(jc.assigned_technician_id) || { assigned: 0, completed: 0, revenue: 0 };
    prev.assigned += 1;
    if (["completed", "delivered"].includes(jc.status)) {
      prev.completed += 1;
      prev.revenue += Number(jc.estimated_total || 0);
    }
    perfMap.set(jc.assigned_technician_id, prev);
  }

  const employees = (empRes.data || []).map((e) => ({
    ...e,
    performance: perfMap.get(e.id) || { assigned: 0, completed: 0, revenue: 0 },
  }));

  return NextResponse.json({
    employees,
    todayAttendance: attRes.data || [],
    salaryRecords: salRes.data || [],
  });
}

export async function POST(req: Request) {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;

  const body = await req.json();
  const supabase = await createServerSupabaseClient();

  if (body.action === "mark_attendance") {
    const permErr = requirePermission(context, "employees:attendance");
    if (permErr) return permErr;

    const { employee_id, branch_id, attendance_date, status, check_in, check_out, notes } = body;
    const { data, error } = await supabase
      .from("employee_attendance")
      .upsert(
        {
          branch_id: branch_id || context.branchId,
          employee_id,
          attendance_date: attendance_date || new Date().toISOString().slice(0, 10),
          status,
          check_in: check_in || null,
          check_out: check_out || null,
          notes: sanitizeText(notes),
        },
        { onConflict: "employee_id,attendance_date" }
      )
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ attendance: data }, { status: 201 });
  }

  if (body.action === "pay_salary") {
    const permErr = requirePermission(context, "employees:salary");
    if (permErr) return permErr;

    const { employee_id, branch_id, salary_month, base_salary, incentives, deductions, payment_method, notes } = body;
    const netPaid = Math.max(Number(base_salary) + Number(incentives || 0) - Number(deductions || 0), 0);

    const { data, error } = await supabase
      .from("employee_salary_records")
      .upsert(
        {
          branch_id: branch_id || context.branchId,
          employee_id,
          salary_month,
          base_salary: Number(base_salary),
          incentives: Number(incentives || 0),
          deductions: Number(deductions || 0),
          net_paid: netPaid,
          payment_method: payment_method || "bank_transfer",
          status: "paid",
          notes: sanitizeText(notes),
        },
        { onConflict: "employee_id,salary_month" }
      )
      .select()
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ salary: data }, { status: 201 });
  }

  const permErr = requirePermission(context, "employees:create");
  if (permErr) return permErr;

  const phoneCheck = indianMobileSchema.safeParse(body.phone || "");
  if (!phoneCheck.success) {
    return NextResponse.json({ error: phoneCheck.error.issues[0]?.message || "Invalid mobile" }, { status: 400 });
  }

  let linkedUserId: string | null = null;
  if (body.create_login && body.email && body.password) {
    const admin = createAdminSupabaseClient();
    const { data: createdAuth, error: authErr } = await admin.auth.admin.createUser({
      email: body.email,
      password: body.password,
      email_confirm: true,
      user_metadata: { full_name: body.full_name },
    });
    if (authErr) return NextResponse.json({ error: authErr.message }, { status: 400 });
    linkedUserId = createdAuth.user.id;
    await admin.from("users").insert({
      id: linkedUserId,
      branch_id: body.branch_id || context.branchId,
      role_code: body.role_code || "technician",
      full_name: sanitizeText(body.full_name),
      email: body.email,
      phone: phoneCheck.data,
      custom_permissions: Array.isArray(body.custom_permissions) ? body.custom_permissions : [],
    });
  }

  const empCode = body.employee_code || `EMP-${Math.floor(100 + Math.random() * 900)}`;
  const { data: employee, error } = await supabase
    .from("employees")
    .insert({
      branch_id: body.branch_id || context.branchId,
      user_id: linkedUserId,
      employee_code: sanitizeText(empCode).toUpperCase(),
      full_name: sanitizeText(body.full_name),
      phone: phoneCheck.data,
      email: body.email || null,
      role_code: body.role_code || "technician",
      designation: sanitizeText(body.designation || "Technician"),
      monthly_salary: Number(body.monthly_salary || 0),
      commission_rate: Number(body.commission_rate || 0),
      specialization: sanitizeText(body.specialization),
    })
    .select()
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ employee }, { status: 201 });
}

export async function PATCH(req: Request) {
  const { context, errorResponse } = await getSessionContext();
  if (errorResponse || !context) return errorResponse!;
  const permErr = requirePermission(context, "employees:update");
  if (permErr) return permErr;

  const body = await req.json();
  const admin = createAdminSupabaseClient();

  // Disable / Enable employee account
  if (body.action === "toggle_account") {
    const { employee_id, user_id, is_active } = body;
    if (user_id === context.userId) {
      return NextResponse.json({ error: "You cannot disable your own active owner account." }, { status: 400 });
    }
    if (user_id) {
      await admin.from("users").update({ is_active: Boolean(is_active), updated_at: new Date().toISOString() }).eq("id", user_id);
    }
    await admin
      .from("employees")
      .update({ status: is_active ? "active" : "inactive", updated_at: new Date().toISOString() })
      .eq("id", employee_id);

    await admin.from("audit_logs").insert({
      branch_id: context.branchId,
      actor_user_id: context.userId,
      actor_email: context.email,
      action: is_active ? "employee.enabled" : "employee.disabled",
      resource_type: "employee",
      resource_id: employee_id,
    });
    return NextResponse.json({ success: true });
  }

  // Reset employee login password
  if (body.action === "reset_password") {
    const { user_id, new_password } = body;
    if (!user_id || !new_password || String(new_password).length < 8) {
      return NextResponse.json({ error: "Valid user account and password (min 8 chars) required." }, { status: 400 });
    }
    const { error } = await admin.auth.admin.updateUserById(user_id, {
      password: String(new_password),
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });

    await admin.from("audit_logs").insert({
      branch_id: context.branchId,
      actor_user_id: context.userId,
      actor_email: context.email,
      action: "employee.password_reset",
      resource_type: "user",
      resource_id: user_id,
    });
    return NextResponse.json({ success: true });
  }

  // Update employee role, branch & custom permissions
  if (body.action === "update_permissions") {
    const { employee_id, user_id, role_code, branch_id, custom_permissions } = body;
    await admin
      .from("employees")
      .update({
        role_code,
        branch_id,
        updated_at: new Date().toISOString(),
      })
      .eq("id", employee_id);

    if (user_id) {
      await admin
        .from("users")
        .update({
          role_code,
          branch_id,
          custom_permissions: Array.isArray(custom_permissions) ? custom_permissions : [],
          updated_at: new Date().toISOString(),
        })
        .eq("id", user_id);
    }

    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ error: "Unsupported employee action" }, { status: 400 });
}
