export type RoleCode =
  | "business_owner"
  | "branch_manager"
  | "accountant"
  | "technician"
  | "inventory_manager"
  | "receptionist";

export const ALL_PERMISSION_CODES = [
  "dashboard:read",
  "customers:read",
  "customers:create",
  "customers:update",
  "customers:delete",
  "vehicles:read",
  "vehicles:create",
  "vehicles:update",
  "job_cards:read",
  "job_cards:create",
  "job_cards:update",
  "services:read",
  "services:create",
  "services:update",
  "alignment:read",
  "alignment:create",
  "inventory:read",
  "inventory:create",
  "inventory:update",
  "suppliers:read",
  "suppliers:create",
  "suppliers:update",
  "billing:read",
  "billing:create",
  "billing:update",
  "expenses:read",
  "expenses:create",
  "expenses:delete",
  "appointments:read",
  "appointments:create",
  "appointments:update",
  "notifications:read",
  "notifications:send",
  "notifications:update",
  "reminders:read",
  "reminders:create",
  "reminders:update",
  "employees:read",
  "employees:create",
  "employees:update",
  "employees:attendance",
  "employees:salary",
  "branches:read",
  "branches:create",
  "reports:read",
  "settings:read",
  "settings:update",
] as const;

export const ROLE_PERMISSIONS: Record<RoleCode, string[]> = {
  business_owner: ["*"],
  branch_manager: [
    "dashboard:read",
    "customers:*",
    "vehicles:*",
    "job_cards:*",
    "services:*",
    "alignment:*",
    "inventory:*",
    "suppliers:*",
    "billing:*",
    "expenses:*",
    "appointments:*",
    "notifications:*",
    "employees:read",
    "employees:attendance",
    "branches:read",
    "reports:read",
    "reminders:*",
  ],
  accountant: [
    "dashboard:read",
    "customers:read",
    "vehicles:read",
    "job_cards:read",
    "billing:*",
    "expenses:*",
    "suppliers:*",
    "inventory:read",
    "employees:read",
    "employees:salary",
    "branches:read",
    "reports:*",
  ],
  technician: [
    "dashboard:read",
    "customers:read",
    "vehicles:read",
    "job_cards:read",
    "job_cards:update",
    "alignment:*",
    "services:read",
    "inventory:read",
    "reminders:read",
  ],
  inventory_manager: [
    "dashboard:read",
    "inventory:*",
    "suppliers:*",
    "job_cards:read",
    "branches:read",
    "reports:read",
  ],
  receptionist: [
    "dashboard:read",
    "customers:*",
    "vehicles:*",
    "job_cards:create",
    "job_cards:read",
    "services:read",
    "appointments:*",
    "billing:create",
    "billing:read",
    "notifications:*",
    "reminders:read",
  ],
};

export function hasPermission(
  roleCode: RoleCode,
  permission: string,
  customPermissions: string[] = []
): boolean {
  const perms = [...(ROLE_PERMISSIONS[roleCode] || []), ...customPermissions];
  if (perms.includes("*")) return true;
  if (perms.includes(permission)) return true;
  const [module] = permission.split(":");
  if (perms.includes(`${module}:*`)) return true;
  return false;
}

export interface SessionContext {
  userId: string;
  email: string;
  fullName: string;
  branchId: string;
  roleCode: RoleCode;
  customPermissions: string[];
  business: {
    business_name: string;
    tagline: string;
    workshop_type: string;
    owner_name: string;
    email: string;
    phone: string;
    gstin: string | null;
    is_gst_registered: boolean;
    state_code: string;
    address: string | null;
    city: string | null;
    state: string | null;
    logo_url: string | null;
    upi_id: string | null;
    upi_name: string | null;
    accepted_payment_methods: string[];
    invoice_prefix: string;
    non_gst_prefix: string;
  };
}
