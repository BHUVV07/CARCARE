import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

export function exportRowsToCSV(filename: string, rows: Array<Record<string, unknown>>) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const csvLines = [
    headers.join(","),
    ...rows.map((row) =>
      headers
        .map((h) => {
          const val = row[h] ?? "";
          const escaped = String(val).replace(/"/g, '""');
          return `"${escaped}"`;
        })
        .join(",")
    ),
  ];
  const blob = new Blob([csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
  triggerDownload(blob, filename.endsWith(".csv") ? filename : `${filename}.csv`);
}

export function exportRowsToExcel(
  filename: string,
  sheetName: string,
  rows: Array<Record<string, unknown>>
) {
  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  triggerDownload(blob, filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`);
}

export function exportReportToPDF(params: {
  filename: string;
  title: string;
  subtitle?: string;
  columns: string[];
  rows: Array<Array<string | number>>;
}) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  doc.setFillColor(13, 15, 18);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 64, "F");
  doc.setFillColor(225, 6, 0);
  doc.rect(0, 62, doc.internal.pageSize.getWidth(), 3, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(16);
  doc.text(params.title, 36, 32);
  if (params.subtitle) {
    doc.setFontSize(9);
    doc.setTextColor(180, 190, 200);
    doc.text(params.subtitle, 36, 48);
  }

  autoTable(doc, {
    startY: 84,
    head: [params.columns],
    body: params.rows,
    styles: { fontSize: 8.5, cellPadding: 5 },
    headStyles: { fillColor: [28, 32, 38], textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  doc.save(params.filename.endsWith(".pdf") ? params.filename : `${params.filename}.pdf`);
}

export function generateInvoicePDF(params: {
  workshopName: string;
  workshopAddress?: string;
  workshopPhone?: string;
  businessGstin?: string | null;
  invoiceNumber: string;
  invoiceType: string;
  invoiceDate: string;
  customerName: string;
  customerPhone: string;
  customerGstin?: string | null;
  vehicleInfo?: string;
  items: Array<{
    description: string;
    hsn_sac_code: string;
    quantity: number;
    unit_price: number;
    discount_amount: number;
    gst_rate: number;
    cgst_amount: number;
    sgst_amount: number;
    igst_amount: number;
    line_total: number;
  }>;
  taxableValue: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  roundOff: number;
  grandTotal: number;
  amountPaid: number;
  balanceDue: number;
}) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header Bar
  doc.setFillColor(13, 15, 18);
  doc.rect(0, 0, pageWidth, 90, "F");
  doc.setFillColor(225, 6, 0);
  doc.rect(0, 87, pageWidth, 3, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text(params.workshopName, 36, 36);
  doc.setFontSize(9);
  doc.setTextColor(200, 208, 220);
  if (params.workshopAddress) doc.text(params.workshopAddress, 36, 52);
  doc.text(
    `Ph: ${params.workshopPhone || "-"}  |  ${
      params.businessGstin ? `GSTIN: ${params.businessGstin}` : "Unregistered / Non-GST"
    }`,
    36,
    68
  );

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13);
  const titleLabel =
    params.invoiceType === "gst_tax_invoice"
      ? "TAX INVOICE"
      : params.invoiceType === "credit_note"
      ? "CREDIT NOTE"
      : params.invoiceType === "debit_note"
      ? "DEBIT NOTE"
      : "RECEIPT";
  doc.text(titleLabel, pageWidth - 36, 36, { align: "right" });
  doc.setFontSize(10);
  doc.text(params.invoiceNumber, pageWidth - 36, 54, { align: "right" });
  doc.setFontSize(9);
  doc.text(`Date: ${params.invoiceDate}`, pageWidth - 36, 70, { align: "right" });

  // Customer & Vehicle details
  doc.setTextColor(20, 23, 28);
  doc.setFontSize(10);
  doc.text("Billed To:", 36, 114);
  doc.setFontSize(11);
  doc.text(params.customerName, 36, 130);
  doc.setFontSize(9);
  doc.setTextColor(90, 98, 110);
  doc.text(`Mobile: ${params.customerPhone}`, 36, 144);
  if (params.customerGstin) doc.text(`Customer GSTIN: ${params.customerGstin}`, 36, 158);
  if (params.vehicleInfo) {
    doc.text(`Vehicle: ${params.vehicleInfo}`, pageWidth - 36, 130, { align: "right" });
  }

  autoTable(doc, {
    startY: 176,
    head: [["Description", "HSN/SAC", "Qty", "Rate (Rs.)", "Disc.", "GST%", "Total (Rs.)"]],
    body: params.items.map((it) => [
      it.description,
      it.hsn_sac_code,
      String(it.quantity),
      it.unit_price.toFixed(2),
      it.discount_amount.toFixed(2),
      `${it.gst_rate}%`,
      it.line_total.toFixed(2),
    ]),
    styles: { fontSize: 8.5, cellPadding: 5 },
    headStyles: { fillColor: [28, 32, 38], textColor: [255, 255, 255] },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY || 320;
  const sumX = pageWidth - 210;
  let y = finalY + 24;
  doc.setFontSize(9.5);
  doc.setTextColor(40, 44, 52);
  doc.text(`Taxable Value: Rs. ${params.taxableValue.toFixed(2)}`, sumX, y);
  y += 15;
  if (params.igstTotal > 0) {
    doc.text(`IGST: Rs. ${params.igstTotal.toFixed(2)}`, sumX, y);
    y += 15;
  } else {
    doc.text(`CGST: Rs. ${params.cgstTotal.toFixed(2)}`, sumX, y);
    y += 15;
    doc.text(`SGST: Rs. ${params.sgstTotal.toFixed(2)}`, sumX, y);
    y += 15;
  }
  doc.text(`Round Off: Rs. ${params.roundOff.toFixed(2)}`, sumX, y);
  y += 18;
  doc.setFontSize(12);
  doc.setTextColor(225, 6, 0);
  doc.text(`Grand Total: Rs. ${params.grandTotal.toFixed(2)}`, sumX, y);
  y += 16;
  doc.setFontSize(9);
  doc.setTextColor(40, 44, 52);
  doc.text(`Paid: Rs. ${params.amountPaid.toFixed(2)}  |  Balance Due: Rs. ${params.balanceDue.toFixed(2)}`, sumX, y);

  doc.save(`${params.invoiceNumber.replace(/\//g, "-")}.pdf`);
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
