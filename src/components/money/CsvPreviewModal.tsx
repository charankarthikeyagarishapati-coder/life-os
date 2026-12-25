import { useState } from 'react'
import {
  AlertTriangle,
  BarChart3,
  Check,
  ChevronDown,
  ChevronRight,
  FileSpreadsheet,
  Info,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react'
import { formatDisplayMonth, formatINR } from '../../data/moneyConstants'
import {
  HIGH_VALUE_THRESHOLD_INR,
  type CsvColumnOverride,
  type CsvImportPreview,
} from '../../utils/bankCsvParser'

interface CsvPreviewModalProps {
  preview: CsvImportPreview
  currentDashboardMonth: string
  onRemapColumns: (override: CsvColumnOverride) => void
  onConfirm: (
    switchToMonth: string | null,
    updateExistingDuplicates: boolean,
  ) => void
  onViewMonthTransactions: (monthIso: string) => void
  onOpenMonthReport: (monthIso: string) => void
  onCancel: () => void
}

export function CsvPreviewModal({
  preview,
  currentDashboardMonth,
  onRemapColumns,
  onConfirm,
  onViewMonthTransactions,
  onOpenMonthReport,
  onCancel,
}: CsvPreviewModalProps) {
  const [confirmHighValue, setConfirmHighValue] = useState(false)
  const [showMapper, setShowMapper] = useState(false)
  const [showDuplicates, setShowDuplicates] = useState(false)
  const [updateExistingDuplicates, setUpdateExistingDuplicates] = useState(false)

  const latestImportedMonth =
    preview.importedMonths[preview.importedMonths.length - 1] ?? null
  const primaryDuplicateMonth =
    preview.duplicateMonths[preview.duplicateMonths.length - 1] ?? null
  const isDifferentMonth =
    latestImportedMonth !== null &&
    !preview.importedMonths.includes(currentDashboardMonth)
  const allMatchedExisting =
    preview.toImport.length === 0 && preview.skippedDuplicates > 0

  const [switchMonthOnSave, setSwitchMonthOnSave] = useState(true)

  const hasHighValue = preview.flaggedHighValue.length > 0
  const hasActionableUpdate =
    updateExistingDuplicates && preview.skippedDuplicates > 0
  const canCommit =
    (preview.toImport.length > 0 || hasActionableUpdate) &&
    (!hasHighValue || confirmHighValue)

  const idx = preview.columnIndices

  const handleOverride = (key: keyof CsvColumnOverride, value: string) => {
    const parsed = Number(value)
    onRemapColumns({
      dateIdx: idx.dateIdx,
      descIdx: idx.descIdx,
      debitIdx: idx.debitIdx,
      creditIdx: idx.creditIdx,
      balanceIdx: idx.balanceIdx,
      refIdx: idx.refIdx,
      [key]: parsed,
    })
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Verify CSV Import Before Saving"
      onClick={onCancel}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[#263042] bg-[#11161f] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1e2634] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              Verify CSV Import Before Saving
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel import"
            className="rounded-md p-1 text-slate-400 hover:bg-[#1a2230] hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          {/* Auto-Realignment Notice */}
          {preview.realignedNotice && (
            <div className="flex items-start gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-emerald-200">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>{preview.realignedNotice}</span>
            </div>
          )}

          {/* 4 Separate Clear Status Cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3">
              <p className="text-[11px] font-medium text-emerald-200">
                Valid Debits
              </p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums text-white">
                {preview.toImport.length}
              </p>
              <p className="text-[11px] font-medium tabular-nums text-emerald-300">
                {formatINR(preview.totalImportSum)}
              </p>
            </div>
            <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-3">
              <p className="text-[11px] font-medium text-sky-200">
                Credits (CR)
              </p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums text-white">
                {preview.skippedCredits}
              </p>
              <p className="text-[11px] text-sky-300/80">Excluded</p>
            </div>
            <div className="rounded-lg border border-[#1e2634] bg-[#0d1118] p-3">
              <p className="text-[11px] font-medium text-slate-400">
                Duplicates
              </p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums text-slate-100">
                {preview.skippedDuplicates}
              </p>
              <p className="text-[11px] text-slate-500">Skipped</p>
            </div>
            <div className="rounded-lg border border-[#1e2634] bg-[#0d1118] p-3">
              <p className="text-[11px] font-medium text-slate-400">
                Summary / Invalid
              </p>
              <p className="mt-0.5 text-lg font-semibold tabular-nums text-slate-100">
                {preview.skippedSummaryRows}
              </p>
              <p className="text-[11px] text-slate-500">Skipped</p>
            </div>
          </div>

          {/* All-Duplicates Blue Info Banner (no dead-end disabled screen) */}
          {allMatchedExisting && primaryDuplicateMonth && (
            <div className="space-y-3 rounded-lg border border-sky-500/40 bg-sky-500/10 p-3.5 text-sky-100">
              <div className="flex items-start gap-2.5">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                <div className="space-y-1">
                  <p className="font-semibold text-sky-100">
                    All {preview.skippedDuplicates} debit row
                    {preview.skippedDuplicates === 1 ? '' : 's'} match transactions already saved in{' '}
                    {preview.duplicateMonths.length === 1
                      ? primaryDuplicateMonth
                      : preview.duplicateMonths.join(', ')}
                    .
                  </p>
                  <p className="text-[11px] text-sky-200/80">
                    Nothing new needs to be added unless you want to refresh existing matched rows below.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pl-6">
                <button
                  type="button"
                  onClick={() => onViewMonthTransactions(primaryDuplicateMonth)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-500 px-3 py-1.5 text-[11px] font-semibold text-slate-950 transition-colors hover:bg-sky-400"
                >
                  View {primaryDuplicateMonth} Transactions
                </button>
                <button
                  type="button"
                  onClick={() => onOpenMonthReport(primaryDuplicateMonth)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-3 py-1.5 text-[11px] font-medium text-sky-100 transition-colors hover:bg-sky-500/25"
                >
                  <BarChart3 className="h-3.5 w-3.5" />
                  Open {primaryDuplicateMonth} Report
                </button>
              </div>
            </div>
          )}

          {/* Different-Month Notice */}
          {isDifferentMonth && latestImportedMonth && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-amber-100">
              <span>
                These rows are from{' '}
                <strong>{formatDisplayMonth(latestImportedMonth)}</strong> (you are
                currently viewing {formatDisplayMonth(currentDashboardMonth)}).
              </span>
              <label className="flex cursor-pointer items-center gap-2 font-medium text-amber-200">
                <input
                  type="checkbox"
                  checked={switchMonthOnSave}
                  onChange={(e) => setSwitchMonthOnSave(e.target.checked)}
                  className="h-3.5 w-3.5 accent-amber-400"
                />
                Jump to {latestImportedMonth} after import
              </label>
            </div>
          )}

          {/* Editable Column Mapping Dropdowns */}
          {preview.headers.length > 0 && (
            <div className="space-y-2.5 rounded-lg border border-[#1e2634] bg-[#0d1118] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 font-semibold text-slate-200">
                  <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-400" />
                  Column Mapping
                </p>
                <button
                  type="button"
                  onClick={() => setShowMapper((prev) => !prev)}
                  className="text-[11px] font-medium text-emerald-400 hover:text-emerald-300"
                >
                  {showMapper ? 'Hide dropdowns' : 'Adjust columns'}
                </button>
              </div>

              {showMapper ? (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {(
                    [
                      { key: 'dateIdx', label: 'Date', value: idx.dateIdx },
                      { key: 'refIdx', label: 'Ref ID', value: idx.refIdx },
                      { key: 'descIdx', label: 'Remarks', value: idx.descIdx },
                      { key: 'debitIdx', label: 'Debit (₹)', value: idx.debitIdx },
                      { key: 'creditIdx', label: 'Credit (CR)', value: idx.creditIdx },
                      { key: 'balanceIdx', label: 'Balance (Ignored)', value: idx.balanceIdx },
                    ] as const
                  ).map((field) => (
                    <label key={field.key} className="space-y-1">
                      <span className="block text-[10px] font-medium text-slate-400">
                        {field.label}
                      </span>
                      <select
                        value={field.value}
                        onChange={(e) => handleOverride(field.key, e.target.value)}
                        className="w-full rounded-md border border-[#263042] bg-[#11161f] px-2 py-1 text-[11px] text-slate-100 focus:border-emerald-500/50 focus:outline-none"
                      >
                        <option value={-1}>— None —</option>
                        {preview.headers.map((h, i) => (
                          <option key={`${h}-${i}`} value={i}>
                            [{i}] {h}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  {preview.mapping.dateCol && (
                    <span className="rounded border border-[#263042] bg-[#11161f] px-2 py-0.5 text-slate-200">
                      Date: <strong>{preview.mapping.dateCol}</strong>
                    </span>
                  )}
                  {preview.mapping.ignoredRefCol && (
                    <span className="rounded border border-[#263042] bg-[#11161f] px-2 py-0.5 text-slate-300">
                      Ref: <strong>{preview.mapping.ignoredRefCol}</strong>
                    </span>
                  )}
                  {preview.mapping.descCol && (
                    <span className="rounded border border-[#263042] bg-[#11161f] px-2 py-0.5 text-slate-200">
                      Remarks: <strong>{preview.mapping.descCol}</strong>
                    </span>
                  )}
                  {(preview.mapping.debitCol || preview.mapping.amountCol) && (
                    <span className="rounded border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-emerald-200">
                      Debit: <strong>{preview.mapping.debitCol ?? preview.mapping.amountCol}</strong>
                    </span>
                  )}
                  {preview.mapping.creditCol && (
                    <span className="rounded border border-slate-600 bg-slate-800/60 px-2 py-0.5 text-slate-300 line-through">
                      Credit: {preview.mapping.creditCol}
                    </span>
                  )}
                  {preview.mapping.ignoredBalanceCol && (
                    <span className="rounded border border-slate-600 bg-slate-800/60 px-2 py-0.5 text-slate-300 line-through">
                      Balance: {preview.mapping.ignoredBalanceCol}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* High-Value Warning (> ₹50,000) */}
          {hasHighValue && (
            <div className="space-y-2 rounded-lg border border-amber-500/45 bg-amber-500/10 p-3.5 text-amber-100">
              <p className="flex items-center gap-2 font-semibold text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {preview.flaggedHighValue.length} high-value row(s) above{' '}
                {formatINR(HIGH_VALUE_THRESHOLD_INR)} detected
              </p>
              <label className="flex cursor-pointer items-center gap-2 font-medium text-amber-100">
                <input
                  type="checkbox"
                  checked={confirmHighValue}
                  onChange={(e) => setConfirmHighValue(e.target.checked)}
                  className="h-3.5 w-3.5 accent-amber-400"
                />
                I verified these high-value debit amounts are real expenses.
              </label>
            </div>
          )}

          {/* Compact First 3 Parsed Rows Table */}
          {preview.sampleRows.length > 0 && (
            <div className="space-y-1.5">
              <p className="font-semibold text-slate-300">
                First {preview.sampleRows.length} Parsed Row(s)
              </p>
              <div className="overflow-x-auto rounded-lg border border-[#1e2634]">
                <table className="w-full text-left text-[11px]">
                  <thead className="border-b border-[#1e2634] bg-[#0d1118] text-slate-400">
                    <tr>
                      <th className="px-3 py-2 whitespace-nowrap">Date</th>
                      <th className="px-3 py-2 whitespace-nowrap">Ref ID</th>
                      <th className="px-3 py-2">Remarks</th>
                      <th className="px-3 py-2 text-right whitespace-nowrap">
                        Debit ₹
                      </th>
                      <th className="px-3 py-2 text-right whitespace-nowrap">
                        Credit ₹
                      </th>
                      <th className="px-3 py-2 whitespace-nowrap">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1e2634] bg-[#11161f]">
                    {preview.sampleRows.map((row, i) => (
                      <tr key={`${row.date}-${row.refId}-${i}`}>
                        <td className="whitespace-nowrap px-3 py-2 text-slate-300">
                          {row.date}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 font-mono text-[10px] text-slate-400">
                          {row.refId || '—'}
                        </td>
                        <td className="max-w-[210px] truncate px-3 py-2 font-medium text-slate-100">
                          {row.remarks}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums text-emerald-300">
                          {row.debit !== null ? formatINR(row.debit) : '—'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums text-sky-300">
                          {row.credit !== null ? formatINR(row.credit) : '—'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 align-top">
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-medium ${
                              row.status === 'Valid Debit'
                                ? 'bg-emerald-500/15 text-emerald-300'
                                : row.status === 'Credit (CR)'
                                  ? 'bg-sky-500/15 text-sky-300'
                                  : row.status === 'Duplicate'
                                    ? 'bg-amber-500/15 text-amber-200'
                                    : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {row.status}
                          </span>
                          {row.status === 'Duplicate' && row.duplicateInfo && (
                            <p className="mt-1 max-w-[200px] whitespace-normal text-[10px] leading-snug text-slate-400">
                              <span className="font-medium text-amber-200/90">
                                {row.duplicateInfo.matchRule}
                              </span>
                              <br />
                              {row.duplicateInfo.existingDate} ·{' '}
                              {row.duplicateInfo.existingMerchant.slice(0, 26)} ·{' '}
                              {formatINR(row.duplicateInfo.existingAmount)}
                              {row.duplicateInfo.existingRefId
                                ? ` · Ref ${row.duplicateInfo.existingRefId}`
                                : ''}
                            </p>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Expandable Duplicate Inspection + Update Existing Option */}
          {preview.duplicateMatches.length > 0 && (
            <div className="space-y-2.5 rounded-lg border border-[#1e2634] bg-[#0d1118] p-3.5">
              <button
                type="button"
                onClick={() => setShowDuplicates((prev) => !prev)}
                className="flex w-full items-center justify-between text-left text-xs font-semibold text-slate-200 hover:text-white"
              >
                <span className="inline-flex items-center gap-1.5">
                  {showDuplicates ? (
                    <ChevronDown className="h-3.5 w-3.5 text-sky-400" />
                  ) : (
                    <ChevronRight className="h-3.5 w-3.5 text-sky-400" />
                  )}
                  Inspect skipped duplicates (first{' '}
                  {Math.min(5, preview.duplicateMatches.length)} of{' '}
                  {preview.duplicateMatches.length})
                </span>
                <span className="text-[11px] font-normal text-slate-400">
                  {showDuplicates ? 'Hide details' : 'Show match reasons'}
                </span>
              </button>

              {showDuplicates && (
                <div className="overflow-x-auto rounded-lg border border-[#1e2634]">
                  <table className="w-full text-left text-[11px]">
                    <thead className="border-b border-[#1e2634] bg-[#11161f] text-slate-400">
                      <tr>
                        <th className="px-3 py-2 whitespace-nowrap">Match Rule</th>
                        <th className="px-3 py-2">Existing Saved Row</th>
                        <th className="px-3 py-2 whitespace-nowrap">Ref ID</th>
                        <th className="px-3 py-2 text-right whitespace-nowrap">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1e2634] bg-[#0b0e14]">
                      {preview.duplicateMatches.slice(0, 5).map((item, i) => (
                        <tr key={`${item.matchedExisting.id}-${i}`}>
                          <td className="whitespace-nowrap px-3 py-2 align-top">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                item.matchRule === 'Matched by Ref ID'
                                  ? 'bg-sky-500/15 text-sky-300'
                                  : 'bg-amber-500/15 text-amber-200'
                              }`}
                            >
                              {item.matchRule}
                            </span>
                          </td>
                          <td className="max-w-[240px] px-3 py-2 text-slate-200">
                            <p className="truncate font-medium">
                              {item.matchedExisting.description}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              Saved date: {item.matchedExisting.date}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 font-mono text-[10px] text-slate-400">
                            {item.matchedExisting.refId ||
                              item.incoming.refId ||
                              '—'}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums text-slate-100">
                            {formatINR(item.matchedExisting.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-amber-500/25 bg-amber-500/5 px-3 py-2">
                <input
                  type="checkbox"
                  checked={updateExistingDuplicates}
                  onChange={(e) => setUpdateExistingDuplicates(e.target.checked)}
                  className="mt-0.5 h-3.5 w-3.5 accent-amber-400"
                />
                <span className="space-y-0.5">
                  <span className="block font-medium text-amber-200">
                    Update existing duplicates (merchant/Ref ID)
                  </span>
                  <span className="block text-[10px] text-slate-400">
                    Caution: Refreshes description, merchant key, Ref ID, and category on matched saved rows without creating double entries. Your saved Notes stay intact.
                  </span>
                </span>
              </label>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-[#1e2634] bg-[#0d1118] px-5 py-3">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-[#263042] bg-[#11161f] px-4 py-2 text-xs font-medium text-slate-200 hover:bg-[#1a2230]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canCommit}
            onClick={() => {
              const targetMonth =
                isDifferentMonth && switchMonthOnSave
                  ? latestImportedMonth
                  : hasActionableUpdate &&
                      primaryDuplicateMonth &&
                      primaryDuplicateMonth !== currentDashboardMonth
                    ? primaryDuplicateMonth
                    : null
              onConfirm(targetMonth, updateExistingDuplicates)
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Check className="h-3.5 w-3.5" />
            {hasActionableUpdate && preview.toImport.length === 0
              ? `Update ${preview.skippedDuplicates} Duplicates`
              : hasActionableUpdate
                ? `Import ${preview.toImport.length} & Update ${preview.skippedDuplicates}`
                : `Import ${preview.toImport.length} Rows`}
          </button>
        </div>
      </div>
    </div>
  )
}
