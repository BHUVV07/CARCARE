export interface InvoiceLineInput {
  item_type: "service" | "product";
  service_id?: string | null;
  product_id?: string | null;
  description: string;
  hsn_sac_code: string;
  quantity: number;
  unit_price: number;
  discount_amount: number;
  gst_rate: number;
  tyre_position?: string;
}

export interface ComputedInvoiceLine extends InvoiceLineInput {
  taxable_amount: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  line_total: number;
}

export interface ComputedInvoiceTotals {
  items: ComputedInvoiceLine[];
  is_interstate: boolean;
  subtotal: number;
  discount_total: number;
  taxable_value: number;
  cgst_total: number;
  sgst_total: number;
  igst_total: number;
  round_off: number;
  grand_total: number;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function computeIndianInvoiceTotals(params: {
  invoiceType: "gst_tax_invoice" | "non_gst_receipt" | "credit_note" | "debit_note";
  workshopStateCode: string;
  placeOfSupplyStateCode: string;
  items: InvoiceLineInput[];
}): ComputedInvoiceTotals {
  const isInterstate =
    Boolean(params.placeOfSupplyStateCode) &&
    params.placeOfSupplyStateCode !== params.workshopStateCode;

  let subtotal = 0;
  let discountTotal = 0;
  let taxableTotal = 0;
  let cgstTotal = 0;
  let sgstTotal = 0;
  let igstTotal = 0;

  const computedItems: ComputedInvoiceLine[] = params.items.map((item) => {
    const qty = Math.max(Number(item.quantity) || 0, 0);
    const price = Math.max(Number(item.unit_price) || 0, 0);
    const discount = Math.max(Number(item.discount_amount) || 0, 0);
    const lineGross = round2(qty * price);
    const taxable = round2(Math.max(lineGross - discount, 0));
    const effectiveGst =
      params.invoiceType === "non_gst_receipt" ? 0 : Math.max(Number(item.gst_rate) || 0, 0);

    let cgst = 0;
    let sgst = 0;
    let igst = 0;

    if (effectiveGst > 0) {
      if (isInterstate) {
        igst = round2((taxable * effectiveGst) / 100);
      } else {
        cgst = round2((taxable * (effectiveGst / 2)) / 100);
        sgst = round2((taxable * (effectiveGst / 2)) / 100);
      }
    }

    const lineTotal = round2(taxable + cgst + sgst + igst);

    subtotal = round2(subtotal + lineGross);
    discountTotal = round2(discountTotal + discount);
    taxableTotal = round2(taxableTotal + taxable);
    cgstTotal = round2(cgstTotal + cgst);
    sgstTotal = round2(sgstTotal + sgst);
    igstTotal = round2(igstTotal + igst);

    return {
      ...item,
      gst_rate: effectiveGst,
      taxable_amount: taxable,
      cgst_amount: cgst,
      sgst_amount: sgst,
      igst_amount: igst,
      line_total: lineTotal,
    };
  });

  const rawGrand = round2(taxableTotal + cgstTotal + sgstTotal + igstTotal);
  const grandTotal = Math.round(rawGrand);
  const roundOff = round2(grandTotal - rawGrand);

  return {
    items: computedItems,
    is_interstate: isInterstate,
    subtotal,
    discount_total: discountTotal,
    taxable_value: taxableTotal,
    cgst_total: cgstTotal,
    sgst_total: sgstTotal,
    igst_total: igstTotal,
    round_off: roundOff,
    grand_total: grandTotal,
  };
}

export function validateGstComplianceRule(params: {
  invoiceType: "gst_tax_invoice" | "non_gst_receipt" | "credit_note" | "debit_note";
  isGstRegistered: boolean;
  workshopGstin?: string | null;
  nonGstReason?: string | null;
}): { valid: boolean; message?: string } {
  if (params.invoiceType === "gst_tax_invoice" && !params.workshopGstin) {
    return {
      valid: false,
      message:
        "Configure your Workshop GSTIN in Settings > Business Profile before issuing a GST Tax Invoice.",
    };
  }
  if (params.invoiceType === "non_gst_receipt" && params.isGstRegistered) {
    if (!params.nonGstReason || params.nonGstReason.trim().length < 5) {
      return {
        valid: false,
        message:
          "Under Indian GST law, GST-registered workshops cannot use Non-GST Receipts for taxable supplies. Select GST Tax Invoice or provide a valid statutory exemption reason (e.g., pure advance receipt).",
      };
    }
  }
  return { valid: true };
}

export function buildUpiPaymentUri(params: {
  upiId: string;
  payeeName: string;
  amount: number;
  transactionRef: string;
  note?: string;
}): string {
  const qs = new URLSearchParams({
    pa: params.upiId,
    pn: params.payeeName,
    am: params.amount.toFixed(2),
    cu: "INR",
    tr: params.transactionRef,
    tn: params.note || `Payment ${params.transactionRef}`,
  });
  return `upi://pay?${qs.toString()}`;
}
