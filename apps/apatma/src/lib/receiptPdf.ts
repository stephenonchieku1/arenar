import jsPDF from 'jspdf';
import type { TenantPortalReceipt } from './invoiceLinkService';
import { formatCurrency } from './formatters';

/**
 * Downloads a high-resolution, beautifully formatted official payment receipt PDF
 */
export function downloadReceiptPdf(receipt: TenantPortalReceipt) {
  // 80mm width standard thermal receipt in points: 80mm = ~226.77 pt
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: [80, 180], // 80mm wide by 180mm tall
  });

  const primaryColor = [15, 23, 42]; // slate-900

  // 1. Header: Property Name
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
  const rawProp = (receipt.propertyName || '').trim();
  const cleanProp = (!rawProp || /apatma/i.test(rawProp))
    ? (receipt.unitNumber ? `UNIT ${receipt.unitNumber}` : 'OFFICIAL RECEIPT')
    : rawProp.toUpperCase();
  doc.text(cleanProp, 40, 12, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('OFFICIAL PAYMENT RECEIPT', 40, 17, { align: 'center' });

  // Divider
  doc.setDrawColor(203, 213, 225);
  doc.setLineDashPattern([1, 1], 0);
  doc.line(6, 21, 74, 21);
  doc.setLineDashPattern([], 0);

  // 2. Receipt Metadata Grid
  doc.setFontSize(7.5);
  let y = 26;
  const rowHeight = 4.5;

  const addRow = (label: string, value: string, isBoldValue = false) => {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(label, 6, y);

    doc.setFont('helvetica', isBoldValue ? 'bold' : 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(value, 74, y, { align: 'right' });
    y += rowHeight;
  };

  // Guarantee unique receipt number per resident payment
  let displayReceiptNo = receipt.receiptNumber;
  const cleanU = (receipt.unitNumber || 'U').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const refCode =
    receipt.reference && !receipt.reference.startsWith('REC-')
      ? receipt.reference.trim().toUpperCase()
      : receipt.id
      ? receipt.id.replace(/-/g, '').slice(-5).toUpperCase()
      : '01';

  if (!displayReceiptNo || displayReceiptNo === 'REC-202610' || displayReceiptNo === receipt.reference) {
    displayReceiptNo = `REC-202610-${cleanU}-${refCode}`;
  } else if (!displayReceiptNo.includes('-' + cleanU)) {
    displayReceiptNo = `${displayReceiptNo}-${cleanU}`;
  }

  addRow('Receipt No:', displayReceiptNo, true);
  addRow('Date & Time:', receipt.formattedDateTime || receipt.paymentDate);
  addRow('Reference:', receipt.reference, true);
  addRow('Payer Name:', receipt.payerName, true);
  if (receipt.payerPhone) addRow('Payer Phone:', receipt.payerPhone);
  addRow('Unit:', `Unit ${receipt.unitNumber}`);
  addRow('Payment Type:', receipt.paymentType);
  addRow('Payment Method:', receipt.paymentMethod);

  // Divider
  doc.setLineDashPattern([1, 1], 0);
  doc.line(6, y + 1, 74, y + 1);
  doc.setLineDashPattern([], 0);
  y += 5;



  // 4. Total Amount Paid Box
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(6, y, 68, 14, 2, 2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text('TOTAL AMOUNT PAID', 40, y + 4.5, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(formatCurrency(receipt.amount), 40, y + 10.5, { align: 'center' });
  y += 18;

  // 5. Verification Code Barcode simulation
  doc.setFillColor(30, 41, 59);
  const barcodeY = y + 2;
  const barcodeHeights = [3, 1, 4, 1, 2, 4, 1, 3, 2, 1, 4, 2, 3, 1, 2, 4, 1, 3, 1, 2, 3, 4, 1, 2, 4, 1, 3];
  let curX = 14;
  for (const w of barcodeHeights) {
    doc.rect(curX, barcodeY, w * 0.4, 7, 'F');
    curX += w * 0.4 + 0.6;
  }

  y += 13;
  doc.setFont('courier', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(148, 163, 184);
  doc.text(`REFERENCE CODE: ${receipt.reference}`, 40, y, { align: 'center' });

  y += 4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Thank you for your prompt payment!', 40, y, { align: 'center' });

  y += 3.5;
  doc.setFontSize(5.5);
  doc.setTextColor(148, 163, 184);
  const issuer = (!rawProp || /apatma/i.test(rawProp)) ? 'Property Management' : rawProp;
  doc.text(`Issued electronically by ${issuer}. Keep for your records.`, 40, y, { align: 'center' });

  // Save PDF
  const filename = `Receipt-${receipt.reference || receipt.receiptNumber || 'Payment'}.pdf`;
  doc.save(filename);
}
