/**
 * Apatma Enterprise Export & Share Service
 * Universal, ultra-fast client-side direct file downloads:
 * - Direct PDF Download (.pdf) via jsPDF & AutoTable (Zero blank tabs, zero popups)
 * - Direct Excel / CSV Download (.csv)
 * - Direct Word Document Download (.doc)
 * - Instant Share & Clipboard Sync
 */

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export interface ExportColumn<T = any> {
  header: string;
  key?: keyof T | string;
  accessor?: (row: T, index: number) => string | number | null | undefined;
  align?: 'left' | 'center' | 'right' | string;
  width?: string;
  format?: 'currency' | 'date' | 'number' | 'text';
}

export interface ExportSummaryCard {
  label: string;
  value: string | number;
  subtitle?: string;
  highlight?: boolean;
}

export interface ExportReportSection<S = any> {
  title: string;
  subtitle?: string;
  columns: ExportColumn<S>[];
  data: S[];
}

export interface ExportReportOptions<T = any> {
  title: string;
  subtitle?: string;
  filename: string;
  propertyName?: string;
  dateRange?: string;
  columns: ExportColumn<T>[];
  data: T[];
  summaryCards?: ExportSummaryCard[];
  summaryMetrics?: ExportSummaryCard[];
  footerNotes?: string;
  orientation?: 'portrait' | 'landscape';
  additionalSections?: ExportReportSection<any>[];
  chartImageDataUrl?: string;
  getChartExport?: () => Promise<{ blob: Blob; filename: string; dataUrl?: string } | null> | { blob: Blob; filename: string; dataUrl?: string } | null;
}

/**
 * Format cell value for display and exports
 */
export function formatCellValue(val: unknown, format?: string): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number') {
    if (isNaN(val)) return '';
    if (format === 'currency') return `KES ${val.toLocaleString()}`;
    return val.toLocaleString();
  }
  return String(val);
}

/**
 * Clean string for safe filename
 */
export function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_');
}

/**
 * Computes exact proportional percentage widths for columns so the table
 * mathematically fits 100% within the printable page width with zero overflow.
 */
export function computeProportionalWidths<T>(columns: ExportColumn<T>[]): string[] {
  const numCols = columns.length;
  if (numCols === 0) return [];

  const rawWeights = columns.map((col) => {
    if (col.width) {
      const match = col.width.match(/([0-9.]+)/);
      if (match) {
        const val = parseFloat(match[1]);
        if (!isNaN(val) && val > 0) return val;
      }
    }
    const header = (col.header || '').toLowerCase();
    if (
      header.includes('tenant') ||
      header.includes('name') ||
      header.includes('notes') ||
      header.includes('reference') ||
      header.includes('description')
    ) {
      return 130;
    }
    if (header.includes('email') || header.includes('address')) {
      return 140;
    }
    if (
      header.includes('date') ||
      header.includes('phone') ||
      header.includes('type') ||
      header.includes('status')
    ) {
      return 90;
    }
    if (header.includes('unit') || header.includes('floor') || header.length <= 4) {
      return 70;
    }
    return 85;
  });

  const totalWeight = rawWeights.reduce((sum, w) => sum + w, 0);
  if (totalWeight <= 0) {
    const equalPct = (100 / numCols).toFixed(2);
    return columns.map(() => `${equalPct}%`);
  }

  let runningTotal = 0;
  const pcts: string[] = [];
  for (let i = 0; i < numCols; i++) {
    if (i === numCols - 1) {
      const finalPct = Math.max(1, 100 - runningTotal);
      pcts.push(`${finalPct.toFixed(2)}%`);
    } else {
      const colPct = Math.round((rawWeights[i] / totalWeight) * 10000) / 100;
      runningTotal += colPct;
      pcts.push(`${colPct.toFixed(2)}%`);
    }
  }

  return pcts;
}

/**
 * Returns dynamic typography, padding, margins, and orientation
 * tailored to fit the exact column count within a standard page.
 */
function getTableSizingTier(numCols: number) {
  if (numCols > 14) {
    // Ultra-wide (e.g. 20-column Master Annual Ledger)
    return {
      tier: 'wide' as const,
      pdfFontSize: 5.5,
      pdfCellPadding: 1.5,
      wordFontSize: '6.5pt',
      wordHeaderFontSize: '6.5pt',
      wordLineHeight: '8.5pt',
      wordCellPadding: '2.5pt 1.5pt',
      wordHeaderPadding: '3.5pt 1.5pt',
      wordMargin: '0.25in 0.25in 0.25in 0.25in',
      orientation: 'landscape' as const,
    };
  }
  if (numCols >= 8) {
    // Medium-wide (e.g. 8-14 columns, Units, Tenant statements)
    return {
      tier: 'medium' as const,
      pdfFontSize: 7,
      pdfCellPadding: 2.5,
      wordFontSize: '8pt',
      wordHeaderFontSize: '8pt',
      wordLineHeight: '10.5pt',
      wordCellPadding: '3.5pt 3.5pt',
      wordHeaderPadding: '5pt 3.5pt',
      wordMargin: '0.35in 0.35in 0.35in 0.35in',
      orientation: 'landscape' as const,
    };
  }
  // Standard (<= 7 columns)
  return {
    tier: 'standard' as const,
    pdfFontSize: 8.5,
    pdfCellPadding: 4,
    wordFontSize: '9.5pt',
    wordHeaderFontSize: '9pt',
    wordLineHeight: '12.5pt',
    wordCellPadding: '5pt 7pt',
    wordHeaderPadding: '6pt 7pt',
    wordMargin: '0.6in 0.6in 0.6in 0.6in',
    orientation: 'portrait' as const,
  };
}

/**
 * 1. EXPORT TO CSV
 * Universal RFC-4180 compliant CSV generator with direct file download.
 * Automatically exports associated executive chart graphics (.PNG) alongside CSV when available.
 */
export async function exportToCSV<T = any>(options: ExportReportOptions<T>): Promise<void> {
  const { title, subtitle, propertyName, dateRange, columns, data, filename, additionalSections, getChartExport } = options;
  const summaryCards = options.summaryCards || options.summaryMetrics || [];

  const lines: string[] = [];

  // Report Header Metadata
  lines.push(`"${title.replace(/"/g, '""')}"`);
  if (propertyName) lines.push(`"Property:","${propertyName.replace(/"/g, '""')}"`);
  if (subtitle) lines.push(`"Period:","${subtitle.replace(/"/g, '""')}"`);
  if (dateRange) lines.push(`"Generated:","${dateRange.replace(/"/g, '""')}"`);
  else lines.push(`"Generated:","${new Date().toLocaleString()}"`);

  // Summary Metrics Section (if provided)
  if (summaryCards.length > 0) {
    lines.push('');
    lines.push('"EXECUTIVE SUMMARY"');
    summaryCards.forEach((card) => {
      lines.push(`"${card.label.replace(/"/g, '""')}","${String(card.value).replace(/"/g, '""')}"`);
    });
    lines.push('');
  } else {
    lines.push('');
  }

  // Column Headers for Main Table
  const headerRow = columns.map((col) => `"${col.header.replace(/"/g, '""')}"`).join(',');
  lines.push(headerRow);

  // Main Data Rows
  data.forEach((row, rowIndex) => {
    const rowValues = columns.map((col) => {
      let rawVal: unknown;
      if (col.accessor) {
        rawVal = col.accessor(row, rowIndex);
      } else if (col.key && typeof row === 'object' && row !== null) {
        rawVal = (row as any)[col.key];
      } else {
        rawVal = '';
      }
      const strVal = formatCellValue(rawVal, col.format);
      return `"${strVal.replace(/"/g, '""')}"`;
    });
    lines.push(rowValues.join(','));
  });

  // Additional Data Sections (e.g. Revenue & Utilities breakdown, Arrears, etc.)
  if (additionalSections && additionalSections.length > 0) {
    additionalSections.forEach((sec) => {
      lines.push('');
      lines.push(`"${sec.title.replace(/"/g, '""')}"`);
      if (sec.subtitle) lines.push(`"${sec.subtitle.replace(/"/g, '""')}"`);
      const secHeaders = sec.columns.map((c) => `"${c.header.replace(/"/g, '""')}"`).join(',');
      lines.push(secHeaders);
      sec.data.forEach((row, rIdx) => {
        const rowVals = sec.columns.map((col) => {
          let rawVal: unknown = col.accessor ? col.accessor(row, rIdx) : (row as any)?.[col.key || ''];
          const strVal = formatCellValue(rawVal, col.format);
          return `"${strVal.replace(/"/g, '""')}"`;
        });
        lines.push(rowVals.join(','));
      });
    });
  }

  // UTF-8 BOM (\uFEFF) ensures Excel opens special characters and currencies accurately
  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, `${sanitizeFilename(filename || title)}.csv`);

  // Auto-export Chart Graphics alongside CSV if provided
  if (getChartExport) {
    try {
      const chartResult = await getChartExport();
      if (chartResult && chartResult.blob) {
        setTimeout(() => {
          downloadBlob(
            chartResult.blob,
            chartResult.filename || `${sanitizeFilename(filename || title)}_Charts.png`
          );
        }, 350);
      }
    } catch (err) {
      console.warn('Auto-exporting chart alongside CSV failed:', err);
    }
  }
}

/**
 * 2. EXPORT TO MICROSOFT WORD (DOC / DOCX Compatible)
 * Direct file download with proportional table layout, repeating headers, and crisp styling.
 */
export function exportToWord<T = any>(options: ExportReportOptions<T>): void {
  const {
    title,
    subtitle,
    propertyName,
    dateRange,
    columns,
    data,
    footerNotes,
    filename,
  } = options;

  const summaryCards = options.summaryCards || options.summaryMetrics || [];
  const timestamp = dateRange || new Date().toLocaleString();
  const sizing = getTableSizingTier(columns.length);
  const resolvedOrientation = options.orientation || (columns.length >= 7 ? 'landscape' : sizing.orientation);
  const colWidths = computeProportionalWidths(columns);

  // Summary KPI Cards HTML
  let summaryHtml = '';
  if (summaryCards.length > 0) {
    summaryHtml = `
      <div style="margin-bottom: 14px;">
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 12px;">
          <tr>
            ${summaryCards
              .map(
                (c) => `
              <td style="padding: 6pt 10pt; border: 1pt solid #cbd5e1; background-color: ${
                c.highlight ? '#f0f9ff' : '#f8fafc'
              }; vertical-align: top;">
                <div style="font-size: 7.5pt; font-weight: bold; color: #64748b; text-transform: uppercase; letter-spacing: 0.5px;">${
                  c.label
                }</div>
                <div style="font-size: 13pt; font-weight: bold; color: ${
                  c.highlight ? '#0369a1' : '#0f172a'
                }; margin-top: 2px;">${c.value}</div>
                ${c.subtitle ? `<div style="font-size: 7.5pt; color: #94a3b8; margin-top: 1px;">${c.subtitle}</div>` : ''}
              </td>
            `
              )
              .join('')}
          </tr>
        </table>
      </div>
    `;
  }

  // Table Headers HTML
  const headersHtml = columns
    .map((col, i) => {
      const align = col.align || 'left';
      return `<th width="${colWidths[i]}" style="width: ${colWidths[i]}; padding: ${sizing.wordHeaderPadding}; border: 1pt solid #334155; background-color: #0f172a; color: #ffffff; font-size: ${sizing.wordHeaderFontSize}; font-weight: bold; text-align: ${align}; text-transform: uppercase; letter-spacing: 0.3px; word-break: break-word; word-wrap: break-word; vertical-align: middle;">${col.header}</th>`;
    })
    .join('');

  // Data Table Rows HTML
  const rowsHtml = data
    .map((row, idx) => {
      const bg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
      const isLast = idx === data.length - 1;
      const yfti = isLast ? 'mso-yfti-lastrow: yes;' : 'mso-yfti-midrow: yes;';
      const cells = columns
        .map((col, i) => {
          let rawVal: unknown;
          if (col.accessor) rawVal = col.accessor(row, idx);
          else if (col.key && typeof row === 'object' && row !== null) rawVal = (row as any)[col.key];
          else rawVal = '';
          const str = formatCellValue(rawVal, col.format);
          const align = col.align || 'left';
          return `<td width="${colWidths[i]}" style="width: ${colWidths[i]}; padding: ${sizing.wordCellPadding}; border: 0.75pt solid #cbd5e1; text-align: ${align}; font-size: ${sizing.wordFontSize}; line-height: ${sizing.wordLineHeight}; color: #1e293b; word-break: break-word; word-wrap: break-word; mso-line-height-rule: exactly; vertical-align: middle;">${str !== '' ? str : '-'}</td>`;
        })
        .join('');
      return `<tr style="${yfti} page-break-inside: avoid; background-color: ${bg};">${cells}</tr>`;
    })
    .join('');

  const wordHtml = `
    <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
    <head>
      <meta charset="utf-8">
      <title>${title}</title>
      <!--[if gte mso 9]>
      <xml>
        <w:WordDocument>
          <w:View>Print</w:View>
          <w:Zoom>100</w:Zoom>
          <w:DoNotOptimizeForBrowser/>
        </w:WordDocument>
      </xml>
      <![endif]-->
      <style>
        @page Section1 {
          size: ${resolvedOrientation === 'landscape' ? '11.0in 8.5in' : '8.5in 11.0in'};
          mso-page-orientation: ${resolvedOrientation};
          margin: ${sizing.wordMargin};
        }
        div.Section1 { page: Section1; }
        body {
          font-family: Calibri, 'Segoe UI', Arial, sans-serif;
          color: #0f172a;
          margin: 0;
          padding: 0;
        }
        h1 {
          font-size: 15pt;
          font-weight: 800;
          color: #0f172a;
          margin: 0 0 2pt 0;
          text-transform: uppercase;
        }
        p {
          margin: 0;
          font-size: 9pt;
          color: #64748b;
        }
        table.report-table {
          width: 100% !important;
          border-collapse: collapse !important;
          table-layout: fixed !important;
          mso-table-layout-alt: fixed !important;
          border: 1.5pt solid #0f172a;
          margin-top: 10pt;
        }
      </style>
    </head>
    <body>
      <div class="Section1">
        <!-- Official Header -->
        <div style="border-bottom: 2pt solid #0284c7; padding-bottom: 8pt; margin-bottom: 10pt;">
          <table style="width: 100%;">
            <tr>
              <td style="vertical-align: middle;">
                <div style="font-size: 8pt; font-weight: bold; color: #0284c7; text-transform: uppercase; letter-spacing: 0.8pt;">APATMA PROPERTY MANAGEMENT SYSTEM</div>
                <h1>${title}</h1>
                ${subtitle ? `<p style="font-weight: 600; color: #475569;">${subtitle}</p>` : ''}
                ${propertyName ? `<p style="color: #64748b; font-size: 8.5pt; margin-top: 2pt;">Property: <strong>${propertyName}</strong></p>` : ''}
              </td>
              <td style="text-align: right; vertical-align: top;">
                <div style="font-size: 8pt; color: #94a3b8;">Generated On</div>
                <div style="font-size: 9.5pt; font-weight: bold; color: #334155;">${timestamp}</div>
                <div style="font-size: 7.5pt; color: #94a3b8; margin-top: 2pt;">Record Count: ${data.length} Rows</div>
              </td>
            </tr>
          </table>
        </div>

        ${summaryHtml}

        <!-- Data Table (Fits strictly to 100% printable width) -->
        <table class="report-table">
          <colgroup>
            ${colWidths.map((w) => `<col width="${w}" style="width: ${w};" />`).join('')}
          </colgroup>
          <thead>
            <tr style="mso-yfti-firstrow: yes; mso-yfti-tblheader: yes;">${headersHtml}</tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>

        <!-- Footer Notes -->
        ${
          footerNotes
            ? `<div style="margin-top: 18pt; padding-top: 8pt; border-top: 0.75pt solid #e2e8f0; font-size: 7.5pt; color: #94a3b8;">${footerNotes}</div>`
            : `<div style="margin-top: 18pt; padding-top: 8pt; border-top: 0.75pt solid #e2e8f0; font-size: 7.5pt; color: #94a3b8; text-align: center;">Generated automatically by Apatma Property Management & Tenant Portal • Official Document</div>`
        }
      </div>
    </body>
    </html>
  `;

  const blob = new Blob([wordHtml], { type: 'application/msword;charset=utf-8;' });
  downloadBlob(blob, `${sanitizeFilename(filename || title)}.doc`);
}

/**
 * 3. EXPORT TO PDF
 * High-speed, direct client-side PDF generator using jsPDF & AutoTable.
 * Downloads the .pdf file DIRECTLY to the user's disk without opening any blank tabs or windows.
 * Embeds high-resolution visual charts when available.
 */
export async function exportToPDF<T = any>(options: ExportReportOptions<T>): Promise<void> {
  const {
    title,
    subtitle,
    propertyName,
    dateRange,
    columns,
    data,
    footerNotes,
    filename,
    getChartExport,
  } = options;

  let chartDataUrl = options.chartImageDataUrl;
  if (!chartDataUrl && getChartExport) {
    try {
      const res = await getChartExport();
      if (res?.dataUrl) chartDataUrl = res.dataUrl;
    } catch (e) {
      console.warn('PDF chart render failed:', e);
    }
  }

  const summaryCards = options.summaryCards || options.summaryMetrics || [];
  const timestamp = dateRange || new Date().toLocaleString();
  const numCols = columns.length;
  const orientation = options.orientation || (numCols >= 7 ? 'landscape' : 'portrait');

  // Create new PDF instance
  const doc = new jsPDF({
    orientation,
    unit: 'pt',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = numCols > 14 ? 14 : numCols >= 8 ? 20 : 28;

  // Header Title & Brand
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(2, 132, 199); // Sky-600
  doc.text('APATMA PROPERTY MANAGEMENT SYSTEM', margin, margin + 4);

  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42); // Slate-900
  doc.text(title.toUpperCase(), margin, margin + 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105); // Slate-600
  let headerY = margin + 30;
  const subParts: string[] = [];
  if (propertyName) subParts.push(`Property: ${propertyName}`);
  if (subtitle) subParts.push(subtitle);
  if (subParts.length > 0) {
    doc.text(subParts.join('  •  '), margin, headerY);
    headerY += 12;
  }

  // Meta info on the right
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Generated: ${timestamp}  |  ${data.length} records`,
    pageWidth - margin,
    margin + 18,
    { align: 'right' }
  );

  // Accent divider line
  doc.setDrawColor(2, 132, 199);
  doc.setLineWidth(1.5);
  doc.line(margin, headerY, pageWidth - margin, headerY);
  headerY += 8;

  // Summary KPI Cards (if any)
  if (summaryCards.length > 0) {
    const cardGap = 8;
    const totalGap = (summaryCards.length - 1) * cardGap;
    const cardWidth = (pageWidth - margin * 2 - totalGap) / summaryCards.length;
    const cardHeight = 30;

    summaryCards.forEach((c, idx) => {
      const cardX = margin + idx * (cardWidth + cardGap);
      doc.setFillColor(c.highlight ? 240 : 248, c.highlight ? 249 : 250, c.highlight ? 255 : 252);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.5);
      doc.roundedRect(cardX, headerY, cardWidth, cardHeight, 3, 3, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(100, 116, 139);
      doc.text(c.label.toUpperCase(), cardX + 6, headerY + 10);

      doc.setFontSize(10);
      doc.setTextColor(c.highlight ? 3 : 15, c.highlight ? 105 : 23, c.highlight ? 161 : 42);
      doc.text(String(c.value), cardX + 6, headerY + 23);
    });

    headerY += cardHeight + 8;
  }

  // Embed High-Resolution Executive Charts into PDF (if available)
  if (chartDataUrl) {
    const chartAspect = 1600 / 1040;
    const availWidth = pageWidth - margin * 2;
    const chartH = availWidth / chartAspect;

    if (headerY + chartH + 20 < pageHeight - margin) {
      doc.addImage(chartDataUrl, 'PNG', margin, headerY, availWidth, chartH);
      headerY += chartH + 14;
    } else {
      // Put chart on current page, then start tabular data on next page
      const fitH = pageHeight - margin - headerY - 15;
      const fitW = fitH * chartAspect;
      const cX = margin + Math.max(0, (availWidth - fitW) / 2);
      doc.addImage(chartDataUrl, 'PNG', cX, headerY, Math.min(availWidth, fitW), fitH);
      doc.addPage();
      headerY = margin + 15;
    }
  }

  // Column definitions for autoTable
  const head = [columns.map((col) => col.header)];
  const body = data.map((row, rowIdx) =>
    columns.map((col) => {
      let rawVal: unknown;
      if (col.accessor) rawVal = col.accessor(row, rowIdx);
      else if (col.key && typeof row === 'object' && row !== null) rawVal = (row as any)[col.key];
      else rawVal = '';
      const str = formatCellValue(rawVal, col.format);
      return str !== '' ? str : '-';
    })
  );

  // Dynamic typography and cell padding based on column count
  const fontSize = numCols > 14 ? 5.5 : numCols >= 8 ? 7 : 8.5;
  const cellPadding = numCols > 14 ? 1.5 : numCols >= 8 ? 2.5 : 4;

  const columnStyles: Record<number, any> = {};
  columns.forEach((col, idx) => {
    columnStyles[idx] = {
      halign: col.align || 'left',
      cellPadding,
    };
  });

  autoTable(doc, {
    head,
    body,
    startY: headerY,
    margin: { left: margin, right: margin, top: margin, bottom: margin + 15 },
    theme: 'grid',
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize,
      halign: 'left',
      cellPadding: cellPadding + 1,
      lineColor: [51, 65, 85],
      lineWidth: 0.5,
    },
    styles: {
      fontSize,
      cellPadding,
      font: 'helvetica',
      textColor: [30, 41, 59],
      lineColor: [203, 213, 225],
      lineWidth: 0.5,
      overflow: 'linebreak',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles,
    didDrawPage: (data) => {
      // Clean footer on every page
      doc.setFontSize(6.5);
      doc.setTextColor(148, 163, 184);
      doc.text(
        footerNotes || 'Official Apatma Property Report',
        margin,
        pageHeight - margin / 2
      );
      doc.text(
        `Page ${data.pageNumber}`,
        pageWidth - margin,
        pageHeight - margin / 2,
        { align: 'right' }
      );
    },
  });

  // Direct fast download to disk! NO window.open, NO blank page!
  doc.save(`${sanitizeFilename(filename || title)}.pdf`);
}

/**
 * 4. GENERATE SHAREABLE TEXT SUMMARY
 */
export function generateShareSummary<T = any>(options: ExportReportOptions<T>): string {
  const { title, subtitle, propertyName, data, columns } = options;
  const summaryCards = options.summaryCards || options.summaryMetrics || [];

  const lines: string[] = [];
  lines.push(`📊 *${title.toUpperCase()}*`);
  if (propertyName) lines.push(`🏢 Property: *${propertyName}*`);
  if (subtitle) lines.push(`📅 Period: ${subtitle}`);
  lines.push(`🕒 Generated: ${new Date().toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' })}`);
  lines.push('──────────────────────────────');

  if (summaryCards.length > 0) {
    summaryCards.forEach((c) => {
      lines.push(`• *${c.label}*: ${c.value}`);
    });
    lines.push('──────────────────────────────');
  }

  lines.push(`📋 *Total Records: ${data.length}*`);

  // Include sample of first 5 records
  if (data.length > 0) {
    lines.push('');
    lines.push('Top Entries:');
    const previewCount = Math.min(5, data.length);
    for (let i = 0; i < previewCount; i++) {
      const row = data[i];
      const primaryCol = columns[0];
      const secondaryCol = columns[1];
      const thirdCol = columns.find((c) => c.align === 'right') || columns[2];

      const pVal = primaryCol?.accessor ? primaryCol.accessor(row, i) : primaryCol?.key ? (row as any)[primaryCol.key] : '';
      const sVal = secondaryCol?.accessor ? secondaryCol.accessor(row, i) : secondaryCol?.key ? (row as any)[secondaryCol.key] : '';
      const tVal = thirdCol?.accessor ? thirdCol.accessor(row, i) : thirdCol?.key ? (row as any)[thirdCol.key] : '';

      lines.push(`${i + 1}. ${pVal} ${sVal ? `(${sVal})` : ''} - ${tVal || ''}`);
    }
    if (data.length > 5) {
      lines.push(`...and ${data.length - 5} more records.`);
    }
  }

  lines.push('');
  lines.push(`_Shared via Apatma Property Portal_`);

  return lines.join('\n');
}

/**
 * 5. SHARE REPORT VIA WEB SHARE API
 */
export async function shareReport<T = any>(
  options: ExportReportOptions<T>
): Promise<{ shared: boolean; method: string }> {
  const summaryText = generateShareSummary(options);
  const shareTitle = `${options.propertyName ? `${options.propertyName} - ` : ''}${options.title}`;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      // Try sharing with CSV file attachment if browser supports file sharing
      const csvContent = '\uFEFF' + generateRawCSV(options);
      const csvFile = new File([csvContent], `${sanitizeFilename(options.filename || options.title)}.csv`, {
        type: 'text/csv',
      });

      if (navigator.canShare && navigator.canShare({ files: [csvFile] })) {
        await navigator.share({
          title: shareTitle,
          text: summaryText,
          files: [csvFile],
        });
        return { shared: true, method: 'native_files' };
      }

      // Fallback: Native text share
      await navigator.share({
        title: shareTitle,
        text: summaryText,
        url: window.location.href,
      });
      return { shared: true, method: 'native_text' };
    } catch (err: any) {
      if (err.name === 'AbortError') {
        return { shared: false, method: 'aborted' };
      }
      return { shared: false, method: 'fallback_needed' };
    }
  }

  return { shared: false, method: 'not_supported' };
}

/**
 * Helper to generate raw CSV string
 */
function generateRawCSV<T = any>(options: ExportReportOptions<T>): string {
  const lines: string[] = [];
  lines.push(`"${options.title.replace(/"/g, '""')}"`);
  lines.push(options.columns.map((c) => `"${c.header.replace(/"/g, '""')}"`).join(','));
  options.data.forEach((row, i) => {
    const vals = options.columns.map((col) => {
      const v = col.accessor ? col.accessor(row, i) : col.key ? (row as any)[col.key] : '';
      return `"${formatCellValue(v, col.format).replace(/"/g, '""')}"`;
    });
    lines.push(vals.join(','));
  });
  return lines.join('\r\n');
}

/**
 * Helper to trigger fast direct file download to disk
 */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  setTimeout(() => {
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, 300);
}
