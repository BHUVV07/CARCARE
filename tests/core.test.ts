import { describe, it, expect } from "vitest";
import {
  computeIndianInvoiceTotals,
  validateGstComplianceRule,
  buildUpiPaymentUri,
} from "../src/lib/billing/gst";
import { hasPermission } from "../src/lib/auth/permissions";
import {
  gstinSchema,
  indianMobileSchema,
  normalizeIndianMobile,
  sanitizeText,
  vehicleRegSchema,
} from "../src/lib/security/sanitize";
import { checkRateLimit } from "../src/lib/security/rate-limit";
import { renderNotificationTemplate } from "../src/lib/notifications/dispatcher";

describe("Indian GST & Non-GST Billing Engine", () => {
  it("splits GST equally into CGST and SGST for intra-state supply", () => {
    const res = computeIndianInvoiceTotals({
      invoiceType: "gst_tax_invoice",
      workshopStateCode: "27",
      placeOfSupplyStateCode: "27",
      items: [
        {
          item_type: "service",
          description: "3D Wheel Alignment",
          hsn_sac_code: "998729",
          quantity: 1,
          unit_price: 700,
          discount_amount: 0,
          gst_rate: 18,
        },
        {
          item_type: "product",
          description: "MRF Tyre 215/60 R17",
          hsn_sac_code: "40111010",
          quantity: 2,
          unit_price: 7850,
          discount_amount: 400,
          gst_rate: 28,
        },
      ],
    });

    expect(res.is_interstate).toBe(false);
    expect(res.taxable_value).toBe(16000);
    expect(res.cgst_total).toBe(2205);
    expect(res.sgst_total).toBe(2205);
    expect(res.igst_total).toBe(0);
    expect(res.grand_total).toBe(20410);
  });

  it("computes IGST for inter-state supply", () => {
    const res = computeIndianInvoiceTotals({
      invoiceType: "gst_tax_invoice",
      workshopStateCode: "27",
      placeOfSupplyStateCode: "29",
      items: [
        {
          item_type: "service",
          description: "Full Car Detailing",
          hsn_sac_code: "998729",
          quantity: 1,
          unit_price: 5000,
          discount_amount: 0,
          gst_rate: 18,
        },
      ],
    });

    expect(res.is_interstate).toBe(true);
    expect(res.cgst_total).toBe(0);
    expect(res.sgst_total).toBe(0);
    expect(res.igst_total).toBe(900);
    expect(res.grand_total).toBe(5900);
  });

  it("zeros tax on non-GST receipts and blocks GST-registered misuse without reason", () => {
    const blocked = validateGstComplianceRule({
      invoiceType: "non_gst_receipt",
      isGstRegistered: true,
      workshopGstin: "27AABCA1234B1Z5",
      nonGstReason: "",
    });
    expect(blocked.valid).toBe(false);

    const allowed = validateGstComplianceRule({
      invoiceType: "non_gst_receipt",
      isGstRegistered: true,
      workshopGstin: "27AABCA1234B1Z5",
      nonGstReason: "Pure advance booking deposit receipt",
    });
    expect(allowed.valid).toBe(true);
  });

  it("builds valid UPI payment URI", () => {
    const uri = buildUpiPaymentUri({
      upiId: "apexwheels@icici",
      payeeName: "Apex Wheels",
      amount: 1500,
      transactionRef: "INV-001",
    });
    expect(uri).toContain("upi://pay?");
    expect(uri).toContain("pa=apexwheels%40icici");
    expect(uri).toContain("am=1500.00");
    expect(uri).toContain("cu=INR");
  });
});

describe("Single-Business RBAC Permission Matrix", () => {
  it("grants Business Owner full access including settings and employee management", () => {
    expect(hasPermission("business_owner", "settings:update")).toBe(true);
    expect(hasPermission("business_owner", "employees:update")).toBe(true);
    expect(hasPermission("business_owner", "billing:create")).toBe(true);
  });

  it("restricts technicians from billing/expenses while allowing job cards & alignment", () => {
    expect(hasPermission("technician", "alignment:create")).toBe(true);
    expect(hasPermission("technician", "job_cards:update")).toBe(true);
    expect(hasPermission("technician", "billing:create")).toBe(false);
    expect(hasPermission("technician", "expenses:delete")).toBe(false);
  });

  it("supports custom granular permission overrides on top of base roles", () => {
    expect(hasPermission("technician", "billing:read")).toBe(false);
    expect(hasPermission("technician", "billing:read", ["billing:read"])).toBe(true);
    expect(hasPermission("accountant", "reports:read")).toBe(true);
  });
});

describe("Validation, Sanitization & Rate Limiting", () => {
  it("normalizes Indian mobile numbers and validates GSTIN & vehicle plates", () => {
    expect(normalizeIndianMobile("+91 98230-45671")).toBe("9823045671");
    expect(indianMobileSchema.safeParse("+919823045671").success).toBe(true);
    expect(indianMobileSchema.safeParse("12345").success).toBe(false);

    expect(gstinSchema.safeParse("27AABCS1429B1Z5").success).toBe(true);
    expect(gstinSchema.safeParse("INVALIDGST").success).toBe(false);

    expect(vehicleRegSchema.safeParse("mh 12 tr 4821").data).toBe("MH12TR4821");
    expect(sanitizeText("<script>alert(1)</script>")).toBe("scriptalert(1)/script");
  });

  it("enforces sliding window rate limits", () => {
    const k = `test-${Date.now()}`;
    expect(checkRateLimit(k, 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit(k, 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit(k, 2, 60_000).allowed).toBe(false);
  });

  it("renders notification template variables cleanly", () => {
    const out = renderNotificationTemplate(
      "Hello {{customer_name}}, {{vehicle_reg}} is ready at {{workshop_name}}.",
      { customer_name: "Vikram", vehicle_reg: "MH12TR4821", workshop_name: "Apex Wheels" }
    );
    expect(out).toBe("Hello Vikram, MH12TR4821 is ready at Apex Wheels.");
  });
});
