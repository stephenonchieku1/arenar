/**
 * Apatma High-Resolution Canvas Chart Generator
 * Generates pixel-perfect, 2x Retina executive chart graphics client-side
 * for direct export alongside CSV and embedding into PDF reports.
 */

export interface AnalyticsChartExportData {
  title: string;
  propertyName: string;
  scopeLabel: string;
  year: number;
  totalBilled: number;
  totalCollected: number;
  collectionEfficiency: number;
  physicalOccupancyRate: number;
  occupiedUnitsCount: number;
  totalUnitsCount: number;
  totalCumulativeArrears: number;
  monthlyTrends: Array<{
    monthName: string;
    billed: number;
    collected: number;
    efficiency: number;
  }>;
  categories: Array<{
    key?: string;
    label: string;
    billed: number;
    collected: number;
    color?: string;
  }>;
}

const CATEGORY_COLORS: Record<string, string> = {
  rent: '#7c3aed', // Purple 600
  water: '#0ea5e9', // Sky-500
  electricity: '#f59e0b', // Amber-500
  garbage: '#10b981', // Emerald-500
  service: '#8b5cf6', // Violet-500
  security: '#6366f1', // Indigo-500
  parking: '#06b6d4', // Cyan-500
  default: '#64748b', // Slate-500
};

function formatCurrencyShort(val: number): string {
  if (val >= 1000000) {
    return `KES ${(val / 1000000).toFixed(1)}M`;
  }
  if (val >= 1000) {
    return `KES ${(val / 1000).toFixed(0)}k`;
  }
  return `KES ${Math.round(val).toLocaleString()}`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number | { tl: number; tr: number; br: number; bl: number }
) {
  let tl = 0,
    tr = 0,
    br = 0,
    bl = 0;
  if (typeof radius === 'number') {
    tl = tr = br = bl = radius;
  } else {
    tl = radius.tl || 0;
    tr = radius.tr || 0;
    br = radius.br || 0;
    bl = radius.bl || 0;
  }

  ctx.beginPath();
  ctx.moveTo(x + tl, y);
  ctx.lineTo(x + width - tr, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + tr);
  ctx.lineTo(x + width, y + height - br);
  ctx.quadraticCurveTo(x + width, y + height, x + width - br, y + height);
  ctx.lineTo(x + bl, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - bl);
  ctx.lineTo(x, y + tl);
  ctx.quadraticCurveTo(x, y, x + tl, y);
  ctx.closePath();
}

/**
 * Renders the full executive chart dashboard to an HTML5 Canvas and exports Blob & DataURL
 */
export async function renderAnalyticsChartsToCanvas(
  data: AnalyticsChartExportData
): Promise<{ blob: Blob; dataUrl: string; filename: string }> {
  if (typeof window === 'undefined') {
    throw new Error('Canvas chart generation must run client-side in the browser');
  }

  // Logical dimensions (1600 x 1020)
  const W = 1600;
  const H = 1040;
  const SCALE = 2; // 2x Retina resolution

  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Failed to create 2D canvas context');
  }

  // Scale all drawing operations by 2 for ultra-sharp Retina rendering
  ctx.scale(SCALE, SCALE);

  // Background Fill
  ctx.fillStyle = '#f8fafc'; // Slate-50
  ctx.fillRect(0, 0, W, H);

  // -------------------------------------------------------------------------
  // 1. TOP HEADER CARD
  // -------------------------------------------------------------------------
  const headerX = 40;
  const headerY = 30;
  const headerW = W - 80;
  const headerH = 100;

  drawRoundedRect(ctx, headerX, headerY, headerW, headerH, 14);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Top Tag
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#0284c7';
  ctx.textAlign = 'left';
  ctx.fillText('APATMA PROPERTY MANAGEMENT SYSTEM • EXECUTIVE REPORT', headerX + 28, headerY + 30);

  // Main Report Title
  ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#0f172a';
  ctx.fillText(data.title.toUpperCase(), headerX + 28, headerY + 58);

  // Subtitle / Scope
  ctx.font = '13px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#64748b';
  ctx.fillText(
    `Property: ${data.propertyName}   •   Period Scope: ${data.scopeLabel}   •   Fiscal Year: ${data.year}`,
    headerX + 28,
    headerY + 82
  );

  // Header Right Metadata
  ctx.textAlign = 'right';
  ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#0284c7';
  ctx.fillText('OFFICIAL ANALYTICS EXPORT', headerX + headerW - 28, headerY + 34);

  const genDate = new Date().toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  ctx.font = '12px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#64748b';
  ctx.fillText(`Generated: ${genDate}`, headerX + headerW - 28, headerY + 56);
  ctx.fillText('Charts & Financial Metrics', headerX + headerW - 28, headerY + 76);
  ctx.textAlign = 'left';

  // -------------------------------------------------------------------------
  // 2. EXECUTIVE KPI CARDS ROW (5 CARDS)
  // -------------------------------------------------------------------------
  const kpis = [
    {
      label: 'TOTAL INVOICED',
      val: `KES ${Math.round(data.totalBilled).toLocaleString()}`,
      sub: `${data.year} Total Billings`,
      color: '#0f172a',
    },
    {
      label: 'TOTAL COLLECTED',
      val: `KES ${Math.round(data.totalCollected).toLocaleString()}`,
      sub: `${data.year} Net Collections`,
      color: '#0284c7', // Brand Sky-600
    },
    {
      label: 'COLLECTION EFFICIENCY',
      val: `${data.collectionEfficiency.toFixed(1)}%`,
      sub: 'Collections / Invoiced',
      color: '#0f172a',
    },
    {
      label: 'PHYSICAL OCCUPANCY',
      val: `${data.physicalOccupancyRate.toFixed(1)}%`,
      sub: `${data.occupiedUnitsCount} of ${data.totalUnitsCount} Units Occupied`,
      color: '#0f172a',
    },
    {
      label: 'OUTSTANDING ARREARS',
      val: `KES ${Math.round(data.totalCumulativeArrears).toLocaleString()}`,
      sub: 'Total Unpaid Balances',
      color: '#0f172a',
    },
  ];

  const kpiY = 145;
  const kpiGap = 16;
  const kpiW = (headerW - kpiGap * 4) / 5;
  const kpiH = 85;

  kpis.forEach((kpi, idx) => {
    const kX = headerX + idx * (kpiW + kpiGap);
    drawRoundedRect(ctx, kX, kpiY, kpiW, kpiH, 12);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#64748b';
    ctx.fillText(kpi.label, kX + 18, kpiY + 26);

    ctx.font = 'bold 19px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = kpi.color;
    ctx.fillText(kpi.val, kX + 18, kpiY + 52);

    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(kpi.sub, kX + 18, kpiY + 72);
  });

  // -------------------------------------------------------------------------
  // 3. MAIN VISUAL CHARTS AREA
  // -------------------------------------------------------------------------
  const mainY = 246;
  const mainH = 720;

  // LEFT COLUMN: Monthly Collections & Invoices Dual Bar Chart (Width: 970px)
  const chartW = 970;
  const chartX = headerX;

  drawRoundedRect(ctx, chartX, mainY, chartW, mainH, 14);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Bar Chart Header
  ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#0f172a';
  ctx.fillText(`Monthly Collections & Invoices (${data.year})`, chartX + 28, mainY + 36);

  ctx.font = '12px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#64748b';
  ctx.fillText('Comparison of invoiced billing and actual collected payments', chartX + 28, mainY + 56);

  // Bar Chart Legend (Top Right)
  const legRightX = chartX + chartW - 28;
  ctx.textAlign = 'right';

  // Collected legend
  ctx.font = '12px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#334155';
  ctx.fillText('Collected', legRightX, mainY + 44);
  ctx.fillStyle = '#0284c7';
  drawRoundedRect(ctx, legRightX - 68, mainY + 33, 12, 12, 3);
  ctx.fill();

  // Invoiced legend
  ctx.fillStyle = '#334155';
  ctx.fillText('Invoiced', legRightX - 85, mainY + 44);
  ctx.fillStyle = '#cbd5e1';
  drawRoundedRect(ctx, legRightX - 146, mainY + 33, 12, 12, 3);
  ctx.fill();
  ctx.textAlign = 'left';

  // Plot Dimensions
  const plotLeft = chartX + 90;
  const plotRight = chartX + chartW - 35;
  const plotTop = mainY + 95;
  const plotBottom = mainY + mainH - 65;
  const plotH = plotBottom - plotTop;
  const plotW = plotRight - plotLeft;

  // Determine Max Bar Value
  let maxBarVal = 1000;
  data.monthlyTrends.forEach((m) => {
    if (m.billed > maxBarVal) maxBarVal = m.billed;
    if (m.collected > maxBarVal) maxBarVal = m.collected;
  });
  // Round max value to clean increments
  maxBarVal = Math.ceil(maxBarVal / 100000) * 100000;
  if (maxBarVal <= 0) maxBarVal = 100000;

  // Draw 5 horizontal reference grid lines
  const gridSteps = 4;
  for (let s = 0; s <= gridSteps; s++) {
    const frac = s / gridSteps;
    const lineY = plotBottom - frac * plotH;
    const valAtLine = frac * maxBarVal;

    ctx.beginPath();
    ctx.strokeStyle = s === 0 ? '#cbd5e1' : '#f1f5f9';
    ctx.lineWidth = s === 0 ? 1.5 : 1;
    ctx.moveTo(plotLeft, lineY);
    ctx.lineTo(plotRight, lineY);
    ctx.stroke();

    // Axis Label
    ctx.textAlign = 'right';
    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(formatCurrencyShort(valAtLine), plotLeft - 12, lineY + 4);
  }
  ctx.textAlign = 'left';

  // Draw 12 Monthly Bar Groups
  const numMonths = Math.max(1, data.monthlyTrends.length);
  const slotW = plotW / numMonths;
  const barW = Math.min(26, slotW * 0.36);
  const barGap = 4;

  data.monthlyTrends.forEach((m, idx) => {
    const slotCenterX = plotLeft + idx * slotW + slotW / 2;
    const billedH = Math.max(3, (m.billed / maxBarVal) * plotH);
    const collectedH = Math.max(3, (m.collected / maxBarVal) * plotH);

    const bX = slotCenterX - barW - barGap / 2;
    const cX = slotCenterX + barGap / 2;

    const bY = plotBottom - billedH;
    const cY = plotBottom - collectedH;

    // Draw Invoiced Bar (Slate-300 #cbd5e1)
    drawRoundedRect(ctx, bX, bY, barW, billedH, { tl: 4, tr: 4, bl: 0, br: 0 });
    ctx.fillStyle = '#cbd5e1';
    ctx.fill();

    // Draw Collected Bar (Sky-600 #0284c7)
    drawRoundedRect(ctx, cX, cY, barW, collectedH, { tl: 4, tr: 4, bl: 0, br: 0 });
    ctx.fillStyle = '#0284c7';
    ctx.fill();

    // Collection Efficiency Percentage Tag above bars
    if (m.billed > 0) {
      ctx.textAlign = 'center';
      ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = '#64748b';
      const tagY = Math.min(bY, cY) - 6;
      ctx.fillText(`${m.efficiency.toFixed(0)}%`, slotCenterX, tagY);
    }

    // Month Name below baseline
    ctx.textAlign = 'center';
    ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#475569';
    ctx.fillText(m.monthName, slotCenterX, plotBottom + 20);
  });
  ctx.textAlign = 'left';

  // -------------------------------------------------------------------------
  // RIGHT COLUMN: Revenue & Utilities Distribution Donut Chart (Width: 520px)
  // -------------------------------------------------------------------------
  const donutCardX = chartX + chartW + 20;
  const donutCardW = headerW - chartW - 20;

  drawRoundedRect(ctx, donutCardX, mainY, donutCardW, mainH, 14);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Donut Header
  ctx.font = 'bold 16px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#0f172a';
  ctx.fillText('Revenue & Utilities', donutCardX + 28, mainY + 36);

  ctx.font = '12px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#64748b';
  ctx.fillText('Billing distribution by channel', donutCardX + 28, mainY + 56);

  // Donut Geometry
  const donutCenterX = donutCardX + donutCardW / 2;
  const donutCenterY = mainY + 185;
  const outerR = 95;
  const innerR = 64;

  const totalCatBilled = data.categories.reduce((acc, c) => acc + (c.billed || 0), 0);

  // Background Track Circle
  ctx.beginPath();
  ctx.arc(donutCenterX, donutCenterY, outerR, 0, Math.PI * 2);
  ctx.arc(donutCenterX, donutCenterY, innerR, Math.PI * 2, 0, true);
  ctx.closePath();
  ctx.fillStyle = '#f1f5f9';
  ctx.fill();

  // Slices
  let startAngle = -Math.PI / 2; // Start from top (12 o'clock)
  data.categories.forEach((cat, idx) => {
    if (cat.billed <= 0 || totalCatBilled <= 0) return;
    const sliceAngle = (cat.billed / totalCatBilled) * (Math.PI * 2);
    const endAngle = startAngle + sliceAngle;

    const sliceColor =
      cat.color ||
      CATEGORY_COLORS[cat.key?.toLowerCase() || ''] ||
      Object.values(CATEGORY_COLORS)[idx % Object.keys(CATEGORY_COLORS).length];

    ctx.beginPath();
    ctx.arc(donutCenterX, donutCenterY, outerR, startAngle, endAngle);
    ctx.arc(donutCenterX, donutCenterY, innerR, endAngle, startAngle, true);
    ctx.closePath();
    ctx.fillStyle = sliceColor;
    ctx.fill();

    startAngle = endAngle;
  });

  // Donut Center Text
  ctx.textAlign = 'center';
  ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#64748b';
  ctx.fillText('TOTAL INVOICED', donutCenterX, donutCenterY - 10);

  ctx.font = 'bold 18px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#0f172a';
  ctx.fillText(`KES ${Math.round(totalCatBilled).toLocaleString()}`, donutCenterX, donutCenterY + 14);

  ctx.font = '11px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText(`${data.categories.length} Categories`, donutCenterX, donutCenterY + 32);
  ctx.textAlign = 'left';

  // Category Breakdown Rows Below Donut
  const listStartY = mainY + 315;
  const maxRows = Math.min(7, data.categories.length);
  const rowH = 50;

  data.categories.slice(0, maxRows).forEach((cat, idx) => {
    const rowY = listStartY + idx * rowH;
    const rowW = donutCardW - 56;
    const catShare = totalCatBilled > 0 ? (cat.billed / totalCatBilled) * 100 : 0;
    const catColor =
      cat.color ||
      CATEGORY_COLORS[cat.key?.toLowerCase() || ''] ||
      Object.values(CATEGORY_COLORS)[idx % Object.keys(CATEGORY_COLORS).length];

    // Color dot
    ctx.beginPath();
    ctx.arc(donutCardX + 34, rowY + 12, 5, 0, Math.PI * 2);
    ctx.fillStyle = catColor;
    ctx.fill();

    // Category Name
    ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#1e293b';
    ctx.fillText(cat.label, donutCardX + 48, rowY + 16);

    // Amounts & Share (Right Aligned)
    ctx.textAlign = 'right';
    ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#0f172a';
    ctx.fillText(`KES ${Math.round(cat.billed).toLocaleString()}`, donutCardX + donutCardW - 28, rowY + 16);

    ctx.font = '11px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#64748b';
    ctx.fillText(`${catShare.toFixed(1)}%`, donutCardX + donutCardW - 28, rowY + 34);
    ctx.textAlign = 'left';

    // Mini Track Bar
    const trackX = donutCardX + 48;
    const trackY = rowY + 25;
    const trackW = donutCardW - 130;
    drawRoundedRect(ctx, trackX, trackY, trackW, 5, 2.5);
    ctx.fillStyle = '#f1f5f9';
    ctx.fill();

    const fillW = Math.max(3, (catShare / 100) * trackW);
    drawRoundedRect(ctx, trackX, trackY, fillW, 5, 2.5);
    ctx.fillStyle = catColor;
    ctx.fill();
  });

  // -------------------------------------------------------------------------
  // 4. FOOTER NOTE
  // -------------------------------------------------------------------------
  ctx.textAlign = 'center';
  ctx.font = '11px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#94a3b8';
  ctx.fillText(
    'Generated automatically by Apatma Property Management & Tenant Portal • Official Analytics & Financial Charts Document',
    W / 2,
    H - 22
  );
  ctx.textAlign = 'left';

  // -------------------------------------------------------------------------
  // 5. EXPORT BLOB & DATA URL
  // -------------------------------------------------------------------------
  const filename = `Financial_Analytics_Charts_${data.propertyName.replace(/\s+/g, '_')}_${data.year}.png`;
  const dataUrl = canvas.toDataURL('image/png');

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('Canvas toBlob conversion failed'));
    }, 'image/png');
  });

  return { blob, dataUrl, filename };
}
