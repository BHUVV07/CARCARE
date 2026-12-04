import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatINR(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(num) ? num : 0);
}

export function formatINRCompact(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return "₹0";
  if (Math.abs(num) >= 10000000) return `₹${(num / 10000000).toFixed(2)} Cr`;
  if (Math.abs(num) >= 100000) return `₹${(num / 100000).toFixed(2)} L`;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatRegNumber(reg: string): string {
  return reg.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function formatDisplayRegNumber(reg: string): string {
  const clean = formatRegNumber(reg);
  const match = clean.match(/^([A-Z]{2})(\d{2})([A-Z]{1,3})(\d{4})$/);
  if (match) {
    return `${match[1]} ${match[2]} ${match[3]} ${match[4]}`;
  }
  return clean;
}

export const INDIAN_STATE_CODES: Array<{ code: string; name: string }> = [
  { code: "01", name: "Jammu & Kashmir" },
  { code: "02", name: "Himachal Pradesh" },
  { code: "03", name: "Punjab" },
  { code: "04", name: "Chandigarh" },
  { code: "05", name: "Uttarakhand" },
  { code: "06", name: "Haryana" },
  { code: "07", name: "Delhi" },
  { code: "08", name: "Rajasthan" },
  { code: "09", name: "Uttar Pradesh" },
  { code: "10", name: "Bihar" },
  { code: "11", name: "Sikkim" },
  { code: "18", name: "Assam" },
  { code: "19", name: "West Bengal" },
  { code: "20", name: "Jharkhand" },
  { code: "21", name: "Odisha" },
  { code: "22", name: "Chhattisgarh" },
  { code: "23", name: "Madhya Pradesh" },
  { code: "24", name: "Gujarat" },
  { code: "27", name: "Maharashtra" },
  { code: "29", name: "Karnataka" },
  { code: "30", name: "Goa" },
  { code: "32", name: "Kerala" },
  { code: "33", name: "Tamil Nadu" },
  { code: "36", name: "Telangana" },
  { code: "37", name: "Andhra Pradesh" },
];

export const JOB_CARD_STATUSES = [
  { value: "vehicle_received", label: "Vehicle Received", color: "bg-slate-500/15 text-slate-400 border-slate-500/30" },
  { value: "inspection_pending", label: "Inspection Pending", color: "bg-amber-500/15 text-amber-400 border-amber-500/30" },
  { value: "work_in_progress", label: "Work in Progress", color: "bg-blue-500/15 text-blue-400 border-blue-500/30" },
  { value: "waiting_for_parts", label: "Waiting for Parts", color: "bg-orange-500/15 text-orange-400 border-orange-500/30" },
  { value: "quality_check", label: "Quality Check", color: "bg-purple-500/15 text-purple-400 border-purple-500/30" },
  { value: "completed", label: "Completed", color: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" },
  { value: "delivered", label: "Delivered", color: "bg-teal-500/15 text-teal-400 border-teal-500/30" },
  { value: "cancelled", label: "Cancelled", color: "bg-red-500/15 text-red-400 border-red-500/30" },
] as const;

export const INVENTORY_CATEGORIES = [
  { value: "car_tyres", label: "Car Tyres" },
  { value: "alloy_wheels", label: "Alloy Wheels" },
  { value: "spare_parts", label: "Spare Parts" },
  { value: "car_accessories", label: "Car Accessories" },
  { value: "lubricants", label: "Lubricants" },
  { value: "cleaning_materials", label: "Cleaning Materials" },
  { value: "car_care_products", label: "Car Care Products" },
  { value: "workshop_consumables", label: "Workshop Consumables" },
] as const;

export const EXPENSE_CATEGORIES = [
  { value: "shop_rent", label: "Shop Rent" },
  { value: "electricity", label: "Electricity" },
  { value: "employee_salaries", label: "Employee Salaries" },
  { value: "equipment_maintenance", label: "Equipment Maintenance" },
  { value: "cleaning_expenses", label: "Cleaning Expenses" },
  { value: "transportation", label: "Transportation" },
  { value: "marketing_expenses", label: "Marketing Expenses" },
  { value: "miscellaneous", label: "Miscellaneous" },
] as const;

export const WORKSHOP_TYPES = [
  { value: "wheel_alignment", label: "Wheel Alignment Centre" },
  { value: "tyre_dealership", label: "Tyre Dealership" },
  { value: "car_wash", label: "Car Wash Centre" },
  { value: "detailing_studio", label: "Car Detailing Studio" },
  { value: "multi_brand_workshop", label: "Multi-Brand Automobile Workshop" },
] as const;
