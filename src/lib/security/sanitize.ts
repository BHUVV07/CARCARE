import { z } from "zod";

export function sanitizeText(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .replace(/[<>]/g, "")
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .trim();
}

export function normalizeIndianMobile(mobile: string): string {
  const digits = mobile.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits;
}

export const indianMobileSchema = z
  .string()
  .transform(normalizeIndianMobile)
  .refine((v) => /^[6-9]\d{9}$/.test(v), {
    message: "Enter a valid 10-digit Indian mobile number starting with 6-9",
  });

export const gstinSchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine(
    (v) =>
      v === "" ||
      /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(v),
    { message: "Invalid 15-character Indian GSTIN format" }
  );

export const vehicleRegSchema = z
  .string()
  .trim()
  .toUpperCase()
  .transform((v) => v.replace(/[^A-Z0-9]/g, ""))
  .refine((v) => /^[A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{4}$/.test(v) || v.length >= 6, {
    message: "Enter a valid vehicle registration number (e.g., MH12AB1234)",
  });
