import type {
  CustomReportResult,
  ReportSectionToggles,
} from './moneyReportUtils'

function formatPlainINR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.abs(amount) : 0
  return `INR ${safe.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

/**
 * Generates and downloads a crisp A4 PDF report using lazy-loaded `jspdf` + `jspdf-autotable`
 * (named `autoTable` import). Formats currency as `INR 1,234.50` so fonts never render garbled glyphs.
 */
export async function downloadDirectReportPdf(
  report: CustomReportResult,
  startDate: string,
  endDate: string,
  sections: ReportSectionToggles,
): Promise<void> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ])

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  let cursorY = 16

  doc.setFontSize(18)
  doc.setTextColor(15, 23, 42)
  doc.text('LifeOS Money Manager Report', 14, cursorY)
  cursorY += 7

  doc.setFontSize(10)
  doc.setTextColor(71, 85, 105)
  doc.text(
    `Range: ${startDate} to ${endDate}  |  Generated: ${new Date().toLocaleString('en-IN')}`,
    14,
    cursorY,
  )
  cursorY += 8

  if (sections.kpis) {
    autoTable(doc, {
      startY: cursorY,
      head: [['Metric', 'Value']],
      body: [
        ['Total Spent', formatPlainINR(report.totalSpent)],
        ['Total Credits', formatPlainINR(report.totalCredits)],
        [
          'Net Flow',
          `${report.netFlow < 0 ? '-' : ''}${formatPlainINR(report.netFlow)}`,
        ],
        ['Transactions', String(report.txCount)],
        ['Daily Average', formatPlainINR(report.dailyAverage)],
        [
          'Largest Expense',
          report.largestExpense
            ? `${report.largestExpense.description} (${formatPlainINR(
                report.largestExpense.amount,
              )})`
            : 'None',
        ],
      ],
      theme: 'grid',
      headStyles: { fillColor: [16, 185, 129], textColor: [2, 6, 23] },
      styles: { fontSize: 9 },
    })
    cursorY = (doc as unknown as { lastAutoTable?: { finalY: number } })
      .lastAutoTable?.finalY
      ? (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable
          .finalY + 8
      : cursorY + 40
  }

  if (sections.categoryBreakdown && report.categoryBreakdown.length > 0) {
    doc.setFontSize(12)
    doc.setTextColor(15, 23, 42)
    doc.text('Category Breakdown', 14, cursorY)
    cursorY += 3

    autoTable(doc, {
      startY: cursorY,
      head: [['Category', 'Count', 'Share', 'Amount']],
      body: report.categoryBreakdown.map((c) => [
        c.category,
        String(c.count),
        `${c.percent.toFixed(1)}%`,
        formatPlainINR(c.amount),
      ]),
      theme: 'striped',
      headStyles: { fillColor: [17, 24, 39] },
      styles: { fontSize: 9 },
    })
    cursorY = (doc as unknown as { lastAutoTable?: { finalY: number } })
      .lastAutoTable?.finalY
      ? (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable
          .finalY + 8
      : cursorY + 35
  }

  if (sections.topExpenses && report.topExpenses.length > 0) {
    doc.setFontSize(12)
    doc.setTextColor(15, 23, 42)
    doc.text(`Top ${report.topExpenses.length} Expenses`, 14, cursorY)
    cursorY += 3

    autoTable(doc, {
      startY: cursorY,
      head: [['Date', 'Description', 'Category', 'Amount']],
      body: report.topExpenses.map((tx) => [
        tx.date,
        tx.description.slice(0, 52),
        tx.category,
        formatPlainINR(tx.amount),
      ]),
      theme: 'striped',
      headStyles: { fillColor: [17, 24, 39] },
      styles: { fontSize: 8.5 },
    })
    cursorY = (doc as unknown as { lastAutoTable?: { finalY: number } })
      .lastAutoTable?.finalY
      ? (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable
          .finalY + 8
      : cursorY + 35
  }

  if (sections.dailyTimeline && report.dailyTimeline.length > 0) {
    doc.setFontSize(12)
    doc.setTextColor(15, 23, 42)
    doc.text('Daily Spend Timeline', 14, cursorY)
    cursorY += 3

    autoTable(doc, {
      startY: cursorY,
      head: [['Date', 'Tx Count', 'Debits', 'Credits']],
      body: report.dailyTimeline.map((d) => [
        d.date,
        String(d.count),
        formatPlainINR(d.debitTotal),
        formatPlainINR(d.creditTotal),
      ]),
      theme: 'striped',
      headStyles: { fillColor: [17, 24, 39] },
      styles: { fontSize: 8.5 },
      columnStyles: {
        2: { halign: 'right' },
        3: { halign: 'right' },
      },
    })
    cursorY = (doc as unknown as { lastAutoTable?: { finalY: number } })
      .lastAutoTable?.finalY
      ? (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable
          .finalY + 8
      : cursorY + 35
  }

  if (sections.fullLedger && report.rows.length > 0) {
    doc.setFontSize(12)
    doc.setTextColor(15, 23, 42)
    doc.text('Full Transaction Ledger', 14, cursorY)
    cursorY += 3

    autoTable(doc, {
      startY: cursorY,
      head: [['Date', 'Ref / UTR', 'Remarks', 'Category', 'Type', 'Amount']],
      body: report.rows.map((tx) => [
        tx.date,
        tx.refId ?? '',
        tx.description.slice(0, 44),
        tx.category,
        tx.type,
        formatPlainINR(tx.amount),
      ]),
      theme: 'grid',
      headStyles: { fillColor: [17, 24, 39] },
      styles: { fontSize: 7.5, cellPadding: 1.8 },
      columnStyles: {
        5: { halign: 'right' },
      },
    })
  }

  doc.save(`lifeos-report-${startDate}-to-${endDate}.pdf`)
}
