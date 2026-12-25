import assert from 'node:assert/strict'
import { createServer } from 'vite'

const server = await createServer({ logLevel: 'error' })

try {
  const { previewBankCsv } = await server.ssrLoadModule('/src/utils/bankCsvParser.ts')
  const {
    computeMoneyStats,
    computeSpendingBreakdown,
    deduplicateTransactions,
    roundINR,
    toPaise,
  } = await server.ssrLoadModule('/src/utils/moneyCalculations.ts')
  const {
    applyClarification,
    extractCounterpartyName,
    undoClarification,
  } = await server.ssrLoadModule('/src/utils/miscClarifier.ts')
  const {
    buildMoneyGenerationConfig,
    FALLBACK_GEMINI_MODEL,
    REQUEST_TIMEOUT_MS,
  } = await server.ssrLoadModule('/src/services/moneyChatService.ts')
  const { buildReportCsv, computeCustomReport } = await server.ssrLoadModule(
    '/src/utils/moneyReportUtils.ts',
  )
  const {
    computeAdaptiveYTolerance,
    hasPdfMagicHeader,
    reconstructStatementCsvFromItems,
  } = await server.ssrLoadModule('/src/utils/pdfStatementParser.ts')

  const rules = { 'hari fuel station': 'Fuel & Travel' }

  // 1. Bank statement CSV with quoted commas, Withdrawal/Deposit/Closing Balance/Chq Ref No, summary rows, and bank codes
  const bankCsv = [
    'Date,Narration,Chq/Ref No,Withdrawal Amt,Deposit Amt,Closing Balance',
    '2026-12-20,"Opening Balance",,,,15000.00',
    '2026-12-20,"UPI/DR/435512345678/Hari Fuel Station, Hyd",435512345678,300.10,,14699.90',
    '2026-12-21,"UPI/DR/435599999999/Tea, Samosa & Snacks",435599999999,50.20,,14649.70',
    '2026-12-21,"NEFT/CR/Salary Refund",999000111222,,5000.00,19649.70',
    '2026-12-22,"SL32V987654 SWEEP",,,0,19649.70',
    '2026-12-22,"SEMTX12345 METADATA",,,0,19649.70',
    '2026-12-22,"SKWBAL0001",,,,19649.70',
    '2026-12-23,"MacBook Purchase",888777666555,75000.00,,10000.00',
    '2026-12-23,"Closing Balance",,,,10000.00',
  ].join('\n')

  const firstImport = previewBankCsv(bankCsv, rules, [], '2026-12-23')
  assert.equal(firstImport.toImport.length, 3, 'Should import only 3 debit rows')
  assert.equal(firstImport.skippedCredits, 1, 'Should skip 1 CR/Deposit row')
  assert.equal(firstImport.totalImportSum, 75350.3, 'Sum must ignore Closing Balance, CR, and Ref No')
  assert.equal(firstImport.flaggedHighValue.length, 1, 'Row > ₹50,000 must be flagged')
  assert.equal(firstImport.toImport[0].category, 'Fuel & Travel', 'Rule must match quoted merchant')
  assert.equal(firstImport.toImport[0].refId, '435512345678', '12-digit UTR must be captured as refId')

  // 2. Duplicate CSV import produces 0 extra rows
  const secondImport = previewBankCsv(bankCsv, rules, firstImport.toImport, '2026-12-23')
  assert.equal(secondImport.toImport.length, 0, 'Re-importing same CSV must yield 0 new rows')
  assert.equal(secondImport.skippedDuplicates, 3, 'All 3 debit rows must be skipped as duplicates')

  // 3. Single Amount + DR/CR column format
  const singleAmtCsv = [
    'Date,Description,Amount,DR/CR',
    '2026-12-22,Canteen Tiffin,100.00,DR',
    '2026-12-22,Scholarship Stipend,2500.00,CR',
  ].join('\n')
  const singleResult = previewBankCsv(singleAmtCsv, rules, [], '2026-12-22')
  assert.equal(singleResult.toImport.length, 1, 'DR/CR format must import only DR')
  assert.equal(singleResult.skippedCredits, 1, 'CR row must be skipped')
  assert.equal(singleResult.totalImportSum, 100, 'Only DR amount summed')

  // 4. Deduplication helper & exact paise math
  const { unique, duplicates } = deduplicateTransactions([
    ...firstImport.toImport,
    { ...firstImport.toImport[0], id: 'dup-id-copy' },
  ])
  assert.equal(unique.length, 3)
  assert.equal(duplicates.length, 1)
  assert.equal(roundINR(0.1 + 0.2), 0.3, 'Paise math must avoid 0.30000000000000004 drift')

  // 5. Remaining Budget strictly subtracts ONLY budgeted categories
  const stats = computeMoneyStats(
    [
      {
        id: 't1',
        date: '2026-12-24',
        time: '09:00',
        description: 'Tiffin',
        merchantKey: 'tiffin',
        amount: 200,
        type: 'expense',
        category: 'Food & Snacks',
        notes: '',
        source: 'manual',
        createdAt: '2026-12-24T09:00:00Z',
      },
      {
        id: 't2',
        date: '2026-12-24',
        time: '10:00',
        description: 'Phone Recharge',
        merchantKey: 'phone recharge',
        amount: 500,
        type: 'expense',
        category: 'Miscellaneous', // UNBUDGETED category!
        notes: '',
        source: 'manual',
        createdAt: '2026-12-24T10:00:00Z',
      },
      {
        id: 't3',
        date: '2026-12-24',
        time: '11:00',
        description: 'Borrowed from Nani',
        merchantKey: 'nani',
        amount: 900,
        type: 'borrowed',
        category: 'Udhaar',
        person: 'Nani',
        notes: '',
        settled: false,
        source: 'manual',
        createdAt: '2026-12-24T11:00:00Z',
      },
    ],
    { 'Food & Snacks': 1000 },
    '2026-12',
  )
  assert.equal(stats.spentThisMonth, 700, 'Month spend includes budgeted + unbudgeted expenses, excludes Udhaar')
  assert.equal(stats.spentInBudgetedCategories, 200, 'Budgeted spend only counts Food & Snacks')
  assert.equal(stats.unbudgetedSpend, 500, 'Unbudgeted spend tracked separately')
  assert.equal(stats.remainingBudget, 800, 'Remaining budget must be 1000 - 200 = 800 (NOT 300)')

  // 6. Gemini generationConfig & fallback constants
  const genConfig = buildMoneyGenerationConfig(true)
  assert.equal(genConfig.responseMimeType, 'application/json')
  assert.equal(genConfig.maxOutputTokens, 1024)
  assert.equal(genConfig.thinkingConfig.thinkingLevel, 'LOW')
  assert.equal('thinkingBudget' in genConfig.thinkingConfig, false)
  assert.equal(REQUEST_TIMEOUT_MS, 45_000)
  assert.equal(FALLBACK_GEMINI_MODEL, 'gemini-3.5-flash-lite')

  // 7. Union Bank regression test: 5-column header paired with 6-column data rows (extra Ref/Tran ID at index 1)
  const unionBankCsv = [
    'Date,Transaction Remarks,Debit Amount (INR),Credit Amount (INR),Balance (INR)',
    '2026-11-18,S98123456,"UPIAR/432311223344/DR/HARI FUEL STATION, HYD",350.25,,14649.75',
    '2026-11-18,S98123457,"UPIAR/432399887766/DR/TIFFIN CENTER",1,234.50,,13415.25'.replace('1,234.50', '"1,234.50"'),
    '2026-11-19,S98123458,"UPIAR/432355443322/CR/REFUND FROM FRIEND",,500.00,13915.25',
    '2026-11-19,,"Closing Balance",,,13915.25',
  ].join('\n')

  const ubPreview = previewBankCsv(unionBankCsv, rules, [], '2026-12-24')
  assert.ok(ubPreview.realignedNotice, 'Must report auto-realignment notice for 5-col header + 6-col rows')
  assert.equal(ubPreview.toImport.length, 2, 'Union Bank must import ONLY the 2 DR debit rows')
  assert.equal(ubPreview.skippedCredits, 1, 'Union Bank CR row must be counted separately as credit')
  assert.equal(ubPreview.skippedSummaryRows, 1, 'Closing Balance row must be skipped')
  assert.equal(ubPreview.totalImportSum, 1584.75, 'Exact paise sum: 350.25 + 1234.50 = 1584.75')
  assert.equal(ubPreview.toImport[0].refId, '432311223344', 'Ref ID / UTR extracted cleanly')
  assert.equal(ubPreview.toImport[0].category, 'Fuel & Travel', 'Rule matched after realignment')
  assert.deepEqual(ubPreview.importedMonths, ['2026-11'], 'Imported months detected for cross-month notice')
  assert.equal(ubPreview.sampleRows.length, 3, 'Must expose first 3 parsed rows for visual preview')

  // 8. Ref ID auto-mapping test ("Transaction Id")
  const txIdCsv = [
    'Date,Transaction Id,Transaction Remarks,Debit,Credit,Balance',
    '2026-12-10,T99887766,Campus Xerox Printout,45.00,,1000.00',
  ].join('\n')
  const txIdPreview = previewBankCsv(txIdCsv, rules, [], '2026-12-24')
  assert.equal(txIdPreview.columnIndices.refIdx, 1, 'Transaction Id header must auto-map to Ref ID dropdown')
  assert.equal(txIdPreview.toImport[0].refId, 'T99887766')

  // 9. Custom Date-Range Report Generator test (inclusive dates, category/type filters, exact paise, CSV escaping)
  const reportInput = [
    {
      id: 'r1',
      date: '2026-12-01',
      time: '09:00',
      description: 'Tea, "Ginger" & Bun',
      merchantKey: 'tea',
      amount: 40.1,
      type: 'expense',
      category: 'Food & Snacks',
      notes: '',
      source: 'manual',
      createdAt: '2026-12-01T09:00:00Z',
    },
    {
      id: 'r2',
      date: '2026-12-15',
      time: '12:00',
      description: 'Petrol Refill',
      merchantKey: 'petrol',
      amount: 300.2,
      type: 'expense',
      category: 'Fuel & Travel',
      notes: '',
      source: 'manual',
      createdAt: '2026-12-15T12:00:00Z',
    },
    {
      id: 'r3',
      date: '2026-12-20',
      time: '18:00',
      description: 'Out of range expense',
      merchantKey: 'out',
      amount: 999,
      type: 'expense',
      category: 'Food & Snacks',
      notes: '',
      source: 'manual',
      createdAt: '2026-12-20T18:00:00Z',
    },
    {
      id: 'r4',
      date: '2026-12-10',
      time: '14:00',
      description: 'Refund Credit',
      merchantKey: 'refund',
      amount: 100,
      type: 'credit',
      category: 'Miscellaneous',
      notes: '',
      source: 'manual',
      createdAt: '2026-12-10T14:00:00Z',
    },
  ]
  const customReport = computeCustomReport(reportInput, {
    startDate: '2026-12-01',
    endDate: '2026-12-15',
    selectedCategories: [],
    typeFilter: 'debits-only',
    searchQuery: '',
    sortBy: 'newest',
    topCount: 5,
  })
  assert.equal(customReport.txCount, 2, 'Inclusive start/end must include Dec 1 and Dec 15 only')
  assert.equal(customReport.totalSpent, 340.3, 'Exact paise sum: 40.10 + 300.20 = 340.30')
  const reportCsv = buildReportCsv(customReport, '2026-12-01', '2026-12-15')
  assert.ok(reportCsv.includes('"Tea, ""Ginger"" & Bun"'), 'RFC-4180 escaping must double-quote embedded quotes & commas')

  // 10. PDF row reconstruction helper test (mock x,y tokens: Union Bank, Transaction Id, 2-line wrapped UPIAR, footer, CR excluded)
  const pdfPages = [
    [
      // Header row at y=760
      { str: 'Date', x: 40, y: 760 },
      { str: 'Transaction Id', x: 100, y: 760 },
      { str: 'Remarks', x: 190, y: 760 },
      { str: 'Debit', x: 380, y: 760 },
      { str: 'Credit', x: 450, y: 760 },
      { str: 'Balance', x: 520, y: 760 },
      // Tx 1 (wrapped 2-line narration!)
      { str: '12-11-2026', x: 40, y: 730 },
      { str: 'S77112233', x: 100, y: 730 },
      { str: 'UPIAR/432111223344/DR/HARI', x: 190, y: 730 },
      { str: '250.50', x: 380, y: 730 },
      { str: '9749.50', x: 520, y: 730 },
      // Wrapped continuation line at y=718 (no date, no amount)
      { str: 'FUEL STATION HYD', x: 190, y: 718 },
      // Tx 2 (CR row)
      { str: '13-11-2026', x: 40, y: 690 },
      { str: 'S77112234', x: 100, y: 690 },
      { str: 'UPIAR/432199887766/CR/CASHBACK', x: 190, y: 690 },
      { str: '500.00', x: 450, y: 690 },
      { str: '10249.50', x: 520, y: 690 },
      // Repeated page footer
      { str: 'Page 1 of 2', x: 260, y: 40 },
    ],
  ]
  const pdfResult = reconstructStatementCsvFromItems(pdfPages)
  assert.equal(pdfResult.status, 'ok', 'Text-based PDF tokens must reconstruct cleanly')
  assert.equal(pdfResult.rowCount, 2, 'Should keep 2 transaction rows and strip footer')
  const pdfPreview = previewBankCsv(pdfResult.csvText, rules, [], '2026-12-24')
  assert.equal(pdfPreview.toImport.length, 1, 'PDF CR row must be excluded, only 1 DR imported')
  assert.equal(pdfPreview.skippedCredits, 1, 'PDF CR row counted as Credit (CR)')
  assert.equal(pdfPreview.totalImportSum, 250.5, 'Exact paise DR total')
  assert.equal(pdfPreview.toImport[0].category, 'Fuel & Travel', 'Wrapped 2nd line stitched so rule matches HARI FUEL STATION')
  assert.equal(pdfPreview.columnIndices.refIdx, 1, 'PDF Transaction Id auto-mapped to Ref ID')

  // 11. Same-day, same-amount, identical remarks with DIFFERENT alphanumeric Ref IDs (Union Bank S-prefixed IDs)
  const sameAmtDiffRefCsv = [
    'Date,Transaction Id,Transaction Remarks,Debit,Credit,Balance',
    '2026-11-18,S2802797229,UPIAR/DR/CHAI SHOP HYD,20.00,,1000.00',
    '2026-11-18,S2952395292,UPIAR/DR/CHAI SHOP HYD,20.00,,980.00',
  ].join('\n')
  const diffRefImport = previewBankCsv(sameAmtDiffRefCsv, rules, [], '2026-12-24')
  assert.equal(diffRefImport.toImport.length, 2, 'Different Ref IDs on same date/amount/remarks must BOTH import')
  assert.equal(diffRefImport.skippedDuplicates, 0, 'Must NOT falsely flag distinct Ref IDs as duplicates')
  assert.equal(diffRefImport.totalImportSum, 40, 'Exact sum of both rows')

  // Verify deduplicateTransactions also keeps both distinct Ref IDs
  const diffRefDedup = deduplicateTransactions(diffRefImport.toImport)
  assert.equal(diffRefDedup.unique.length, 2, 'deduplicateTransactions must keep both distinct Ref IDs')
  assert.equal(diffRefDedup.duplicates.length, 0)

  // 12. Re-uploading the exact same Ref ID IS flagged duplicate with exact match reason & month
  const reuploadDiffRef = previewBankCsv(
    sameAmtDiffRefCsv,
    rules,
    diffRefImport.toImport,
    '2026-12-24',
  )
  assert.equal(reuploadDiffRef.toImport.length, 0, 'Re-uploading same Ref IDs must import 0 rows')
  assert.equal(reuploadDiffRef.skippedDuplicates, 2, 'Both rows must be flagged duplicates')
  assert.equal(reuploadDiffRef.duplicateMatches.length, 2)
  assert.equal(
    reuploadDiffRef.duplicateMatches[0].matchRule,
    'Matched by Ref ID',
    'Exact Ref ID match must report Matched by Ref ID',
  )
  assert.deepEqual(reuploadDiffRef.duplicateMonths, ['2026-11'])
  assert.equal(
    reuploadDiffRef.sampleRows[0].duplicateInfo?.matchRule,
    'Matched by Ref ID',
    'Sample row must carry duplicate match reason',
  )
  assert.equal(reuploadDiffRef.sampleRows[0].duplicateInfo?.existingRefId, 'S2802797229')

  // 13. Cloud-synced existing row missing refId (and with custom user notes) still matches via fallback rule
  const existingWithoutRef = [
    {
      ...diffRefImport.toImport[0],
      refId: undefined,
      notes: 'Morning chai with friends',
    },
  ]
  const fallbackMatch = previewBankCsv(
    [
      'Date,Transaction Id,Transaction Remarks,Debit,Credit,Balance',
      '2026-11-18,S2802797229,UPIAR/DR/CHAI SHOP HYD,20.00,,1000.00',
    ].join('\n'),
    rules,
    existingWithoutRef,
    '2026-12-24',
  )
  assert.equal(fallbackMatch.skippedDuplicates, 1, 'Existing row missing refId must still dedup via fallback')
  assert.equal(
    fallbackMatch.duplicateMatches[0].matchRule,
    'Matched by Date + Amount + Remarks',
    'Fallback match must report exact match rule',
  )

  // 14. Adaptive Y-tolerance & right-aligned numeric tokens (x + width falls inside Debit/Credit/Balance)
  const yTol = computeAdaptiveYTolerance([
    { str: 'A', x: 10, y: 100, height: 10 },
    { str: 'B', x: 20, y: 100, height: 10 },
    { str: 'C', x: 30, y: 100, height: 10 },
  ])
  assert.equal(yTol, 5.5, 'Adaptive Y-tolerance = clamp(10 * 0.55, 2, 6) = 5.5')

  const rightAlignedPages = [
    [
      { str: 'Date', x: 40, y: 760, width: 30, height: 10 },
      { str: 'Remarks', x: 120, y: 760, width: 60, height: 10 },
      { str: 'Debit', x: 350, y: 760, width: 40, height: 10 },
      { str: 'Credit', x: 430, y: 760, width: 40, height: 10 },
      { str: 'Balance', x: 500, y: 760, width: 50, height: 10 },
      // Tx on page 1 with slight Y jitter (4.0 px <= 5.5 adaptive tolerance) and right-aligned Debit!
      { str: '14-11-2026', x: 40, y: 730, width: 55, height: 10 },
      { str: 'UPIAR/432200112233/DR/TIFFIN', x: 120, y: 726.5, width: 150, height: 10 },
      // Starts at x=300 (inside Remarks left edge!) but right edge x+width = 390 aligns strictly with Debit (350..390)
      { str: '1,250.00', x: 300, y: 728, width: 90, height: 10 },
      { str: '8,750.00', x: 495, y: 728, width: 55, height: 10 },
    ],
    [
      // 15. Page 2 OMITS the header row — must reuse page 1 X-bounds + strip footer & Closing Balance
      { str: '15-11-2026', x: 40, y: 730, width: 55, height: 10 },
      { str: 'UPIAR/432200112244/DR/PETROL PUMP', x: 120, y: 730, width: 160, height: 10 },
      { str: '300.50', x: 350, y: 730, width: 40, height: 10 },
      { str: '8,449.50', x: 500, y: 730, width: 50, height: 10 },
      { str: 'Closing Balance 8,449.50', x: 40, y: 680, width: 200, height: 10 },
      { str: 'Page 2 of 2', x: 260, y: 40, width: 60, height: 10 },
    ],
  ]
  const multiPageRes = reconstructStatementCsvFromItems(rightAlignedPages)
  assert.equal(multiPageRes.status, 'ok')
  assert.equal(multiPageRes.rowCount, 2, 'Page 2 headerless row kept; Closing Balance & Page 2 of 2 stripped')
  const multiPagePreview = previewBankCsv(multiPageRes.csvText, rules, [], '2026-12-25')
  assert.equal(multiPagePreview.toImport.length, 2, 'Both page 1 and page 2 DR debits imported')
  assert.equal(multiPagePreview.totalImportSum, 1550.5, 'Exact paise sum across 2 pages: 1250.00 + 300.50')

  // 16. Single Amount + Dr/Cr column format and DD MMM YYYY date parsing
  const singleAmtPdfPages = [
    [
      { str: 'Date', x: 40, y: 760, width: 30, height: 9 },
      { str: 'Narration', x: 120, y: 760, width: 55, height: 9 },
      { str: 'Amount', x: 360, y: 760, width: 45, height: 9 },
      { str: 'Dr/Cr', x: 440, y: 760, width: 30, height: 9 },
      { str: 'Balance', x: 500, y: 760, width: 50, height: 9 },
      { str: '14 Nov 2026', x: 40, y: 730, width: 60, height: 9 },
      { str: 'METRO TICKET', x: 120, y: 730, width: 80, height: 9 },
      { str: '65.00', x: 375, y: 730, width: 30, height: 9 },
      { str: 'Dr', x: 442, y: 730, width: 15, height: 9 },
      { str: '5,000.00', x: 505, y: 730, width: 45, height: 9 },
      { str: '15 Nov 2026', x: 40, y: 705, width: 60, height: 9 },
      { str: 'SCHOLARSHIP REFUND', x: 120, y: 705, width: 110, height: 9 },
      { str: '1,200.00', x: 365, y: 705, width: 40, height: 9 },
      { str: 'Cr', x: 442, y: 705, width: 15, height: 9 },
      { str: '6,200.00', x: 505, y: 705, width: 45, height: 9 },
    ],
  ]
  const singlePdfRes = reconstructStatementCsvFromItems(singleAmtPdfPages)
  assert.equal(singlePdfRes.status, 'ok')
  const singlePdfPreview = previewBankCsv(singlePdfRes.csvText, rules, [], '2026-12-25')
  assert.equal(singlePdfPreview.toImport.length, 1, 'Amount + Dr/Cr must import only Dr')
  assert.equal(singlePdfPreview.skippedCredits, 1, 'Cr row skipped')
  assert.equal(singlePdfPreview.toImport[0].date, '2026-11-14', 'DD MMM YYYY parsed cleanly')
  assert.equal(singlePdfPreview.toImport[0].amount, 65)

  // 17. Text-extracted PDF with >= 40 chars but no structured statement table returns status 'no-rows' with rawLines
  const noRowsRes = reconstructStatementCsvFromItems([
    [
      { str: 'This is a welcome brochure letter sent by your bank branch with details.', x: 40, y: 720, width: 250, height: 10 },
    ],
  ])
  assert.equal(noRowsRes.status, 'no-rows', 'Non-table text PDF must return no-rows diagnostic status')
  assert.ok(noRowsRes.rawLines.length >= 1, 'Must expose extracted raw lines for inspection')

  // 18. %PDF- magic-byte check rejects renamed non-PDF files and accepts valid PDFs
  assert.equal(
    hasPdfMagicHeader(new TextEncoder().encode('%PDF-1.7\n')),
    true,
    'Valid %PDF- header must pass',
  )
  assert.equal(
    hasPdfMagicHeader(new TextEncoder().encode('<!DOCTYPE html>')),
    false,
    'Renamed HTML/non-PDF must be rejected',
  )
  assert.equal(
    hasPdfMagicHeader(new Uint8Array([0x50, 0x4b, 0x03, 0x04])),
    false,
    'Renamed ZIP/XLSX must be rejected',
  )

  // 19. extractCounterpartyName on Union Bank UPIAR /DR/ and /CR/ remarks
  assert.equal(
    extractCounterpartyName('UPIAR/432311223344/DR/RAVI KUMAR/SBIN0001234'),
    'Ravi Kumar',
  )
  assert.equal(
    extractCounterpartyName('UPIAR/432399887766/CR/SRINIVAS/UBIN0551234'),
    'Srinivas',
  )
  assert.equal(
    extractCounterpartyName('IMPS/P2A/998877665544/HOSTEL MESS FEES'),
    'Hostel Mess Fees',
  )

  // 20. Clarifying a Debit as Lend removes it from Personal Spend & Pie Chart total; Undo restores both
  const miscDebit = {
    id: 'm1',
    date: '2026-12-20',
    time: '12:00',
    description: 'UPIAR/432311223399/DR/RAVI',
    merchantKey: 'ravi',
    amount: 450.5,
    type: 'expense',
    category: 'Miscellaneous',
    notes: 'Sent to Ravi',
    refId: '432311223399',
    source: 'csv',
    createdAt: '2026-12-20T12:00:00Z',
  }
  const miscCredit = {
    id: 'm2',
    date: '2026-12-21',
    time: '15:00',
    description: 'UPIAR/432355667788/CR/KIRAN',
    merchantKey: 'kiran',
    amount: 300,
    type: 'credit',
    category: 'Miscellaneous',
    notes: '',
    refId: '432355667788',
    source: 'csv',
    createdAt: '2026-12-21T15:00:00Z',
  }
  const miscSplitTarget = {
    id: 'm3',
    date: '2026-12-22',
    time: '20:00',
    description: 'UPIAR/432344556677/DR/DINNER BILL',
    merchantKey: 'dinner bill',
    amount: 600,
    type: 'expense',
    category: 'Miscellaneous',
    notes: '',
    refId: '432344556677',
    source: 'csv',
    createdAt: '2026-12-22T20:00:00Z',
  }
  const collegeTx = {
    id: 'm4',
    date: '2026-12-23',
    time: '10:00',
    description: 'HOSTEL FEE',
    merchantKey: 'hostel fee',
    amount: 1500.25,
    type: 'expense',
    category: 'College / Hostel',
    notes: '',
    source: 'csv',
    createdAt: '2026-12-23T10:00:00Z',
  }
  const rechargeTx = {
    id: 'm5',
    date: '2026-12-23',
    time: '11:00',
    description: 'JIO RECHARGE',
    merchantKey: 'jio recharge',
    amount: 299.75,
    type: 'expense',
    category: 'Bills / Recharge',
    notes: '',
    source: 'csv',
    createdAt: '2026-12-23T11:00:00Z',
  }
  const baseClarifyList = [miscDebit, miscCredit, miscSplitTarget, collegeTx, rechargeTx]

  const beforeStats = computeMoneyStats(baseClarifyList, {}, '2026-12')
  const beforeBreak = computeSpendingBreakdown(baseClarifyList, true)
  assert.equal(beforeBreak.personalSpend, beforeStats.spentThisMonth, 'Pie chart total must equal computeMoneyStats exact paise before clarification')
  assert.equal(beforeBreak.personalSpendPaise, beforeBreak.categories.reduce((s, c) => s + c.paise, 0))

  const lendRes = applyClarification(baseClarifyList, {
    transactionId: 'm1',
    kind: 'lend',
    category: 'Udhaar',
    counterpartyName: 'Ravi',
    reviewStatus: 'clarified',
  })
  assert.equal(lendRes.error, undefined)
  const lentRow = lendRes.nextTransactions.find((t) => t.id === 'm1')
  assert.equal(lentRow.type, 'lent')
  assert.equal(lentRow.linkedUdhaarId, 'm1')
  const afterLendBreak = computeSpendingBreakdown(lendRes.nextTransactions, true)
  assert.equal(afterLendBreak.personalSpend, 2400, 'Lending 450.50 drops Personal Spend from 2850.50 to 2400.00')
  assert.equal(afterLendBreak.udhaarGiven, 450.5)

  // Undo restores original expense & removes Udhaar link cleanly
  const undone = undoClarification(lendRes.nextTransactions, lendRes.undoEntry)
  assert.equal(computeSpendingBreakdown(undone, true).personalSpend, 2850.5)
  assert.equal(undone.find((t) => t.id === 'm1').type, 'expense')
  assert.equal(undone.find((t) => t.id === 'm1').linkedUdhaarId, undefined)

  // 21. Clarifying a Credit as Borrow adds to Udhaar Taken without inflating spending or income
  const borrowRes = applyClarification(lendRes.nextTransactions, {
    transactionId: 'm2',
    kind: 'borrow',
    category: 'Udhaar',
    counterpartyName: 'Kiran',
    reviewStatus: 'clarified',
  })
  const afterBorrowBreak = computeSpendingBreakdown(borrowRes.nextTransactions, true)
  assert.equal(afterBorrowBreak.personalSpend, 2400, 'Borrow must NOT inflate Personal Spend')
  assert.equal(afterBorrowBreak.udhaarTakenOrRepaid, 300, 'Borrow must appear in Udhaar Taken')
  assert.equal(
    computeMoneyStats(borrowRes.nextTransactions, {}, '2026-12').creditTotalThisMonth,
    0,
    'Borrow must NOT inflate Credit/Income total',
  )

  // 22. Splitting ₹600.00 into ₹200.00 Food + ₹400.00 Lend conserves 60000 paise & preserves original Ref ID dedup
  const splitRes = applyClarification(borrowRes.nextTransactions, {
    transactionId: 'm3',
    kind: 'expense',
    category: 'Miscellaneous',
    counterpartyName: 'Ravi',
    splitParts: [
      { amount: 200, kind: 'expense', category: 'Food' },
      { amount: 400, kind: 'lend', category: 'Udhaar', person: 'Ravi' },
    ],
  })
  assert.equal(splitRes.error, undefined)
  const splitChildren = splitRes.nextTransactions.filter((t) => t.splitGroupId)
  assert.equal(splitChildren.length, 2)
  assert.equal(
    splitChildren.reduce((s, t) => s + toPaise(t.amount), 0),
    60000,
    'Split transaction must strictly conserve 60000 paise',
  )
  assert.equal(splitChildren[0].refId, '432344556677', 'First split child keeps original Ref ID for CSV dedup')

  // 23. Final Pie Chart bucket aggregation equals computeMoneyStats total spent (exact paise)
  const finalStats = computeMoneyStats(splitRes.nextTransactions, {}, '2026-12')
  const finalBreak = computeSpendingBreakdown(splitRes.nextTransactions, true)
  assert.equal(finalBreak.personalSpend, finalStats.spentThisMonth, 'Final Pie Chart matches computeMoneyStats')
  assert.equal(finalBreak.personalSpend, 2000, '200 Food + 1500.25 College/Hostel + 299.75 Bills/Recharge = 2000.00')
  assert.equal(
    finalBreak.categories.reduce((s, c) => s + c.paise, 0),
    200000,
    'Sum of category slice paise strictly equals Personal Spend paise',
  )

  console.log('ALL MONEY MANAGER VERIFICATION CHECKS PASSED (23/23)!')
} finally {
  await server.close()
}
