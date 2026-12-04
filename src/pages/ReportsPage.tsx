import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  CircleAlert,
  FileBarChart,
  RefreshCw,
} from "lucide-react";

import { LineSparkline } from "../components/charts/sparkline";
import { CustomSelect } from "../components/ui/CustomSelect";
import { DateRangePicker } from "../components/ui/DateRangePicker";
import { AnimatedNumberValue } from "../components/ui/AnimatedNumberValue";
import { ReportAnalytics } from "../components/reports/ReportAnalytics";
import {
  ReportTransactionsTable,
  type ReportTransaction,
  type ReportTransactionsMeta,
} from "../components/reports/ReportTransactionsTable";
import { ApiRequestError, apiClient } from "../lib/api-client";
import { Button } from "../components/ui/Button";

type TransactionType = "INCOME" | "EXPENSE";

interface ReportSummary {
  currency: string;
  totalIncome: string;
  totalExpense: string;
  netCashFlow: string;
  transactionCount: number;
}

interface ReportAnalyticsItem {
  categoryId?: string | null;
  categoryName?: string | null;
  accountId?: string | null;
  accountName?: string | null;
  totalAmount: string | number;
  transactionCount: number;
  percentage?: number | null;
}

interface ReportCategoryAnalytics {
  currency: string;
  type: TransactionType;
  categories: ReportAnalyticsItem[];
  totalAmount: string | number;
  transactionCount: number;
}

interface ReportAccountAnalytics {
  currency: string;
  type: TransactionType;
  accounts: ReportAnalyticsItem[];
  totalAmount: string | number;
  transactionCount: number;
}

interface MonthlyFinancialItem {
  month: string;
  income: string | number;
  expense: string | number;
  netCashFlow: string | number;
  transactionCount: number;
  savingsRate: number;
}

interface MonthlyFinancialSummary {
  months: MonthlyFinancialItem[];
  totalIncome: string | number;
  totalExpense: string | number;
  netCashFlow: string | number;
  averageMonthlyIncome: string | number;
  averageMonthlyExpense: string | number;
}

interface DailyFinancialTrendItem {
  date: string;
  income: string | number;
  expense: string | number;
  netCashFlow: string | number;
  transactionCount: number;
}

interface ReportCategoryAccountFlow {
  categoryId: string | null;
  categoryName: string;
  accountId: string;
  accountName: string;
  type: TransactionType;
  totalAmount: string | number;
  transactionCount: number;
}

interface FinancialReportResponse {
  reportType: "FINANCIAL";
  currency: string;
  startDate: string;
  endDate: string;
  generatedAt: string;
  summary: ReportSummary;
  income: {
    currency: string;
    totalIncome: string;
    transactionCount: number;
    averageIncome: string;
  };
  expense: {
    currency: string;
    totalExpense: string;
    transactionCount: number;
    averageExpense: string;
  };
  categoryAnalytics: ReportCategoryAnalytics;
  accountAnalytics: ReportAccountAnalytics;
  budgetPerformance: unknown;
  recurringPerformance: unknown;
  monthlyFinancialSummary: MonthlyFinancialSummary;
  dailyFinancialTrend?: DailyFinancialTrendItem[];
  cashFlow: unknown;
  categoryAccountFlows: ReportCategoryAccountFlow[];
  transactions: {
    data: ReportTransaction[];
    meta: ReportTransactionsMeta;
  };
}

interface ReportFilters {
  startDate: string;
  endDate: string;
  type: "" | TransactionType;
}

function getLocalDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getInitialFilters(): ReportFilters {
  const now = new Date();

  return {
    startDate: getLocalDateString(
      new Date(now.getFullYear(), now.getMonth(), 1),
    ),
    endDate: getLocalDateString(
      new Date(now.getFullYear(), now.getMonth() + 1, 0),
    ),
    type: "",
  };
}

function getDateBoundary(date: string, boundary: "start" | "end"): string {
  const time = boundary === "start" ? "00:00:00" : "23:59:59.999";

  return `${date}T${time}+07:00`;
}

function formatCurrency(value: string | number, currency = "IDR"): string {
  const amount = Number(value);

  if (!Number.isFinite(amount)) {
    return "—";
  }

  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("id-ID").format(value);
}

function formatDateTime(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

function formatMonthLabel(value: string | undefined): string {
  const match = value?.match(/^(\d{4})-(\d{2})/);

  if (!match) {
    return "Periode";
  }

  const month = new Intl.DateTimeFormat("id-ID", {
    month: "short",
  }).format(new Date(Number(match[1]), Number(match[2]) - 1, 1));

  return `${month} '${match[1].slice(-2)}`;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) {
      return "Sesi Anda berakhir. Silakan login kembali.";
    }

    if (error.status >= 500) {
      return "Server sedang mengalami kendala. Silakan coba lagi.";
    }

    return error.message || "Laporan tidak dapat dimuat.";
  }

  if (error instanceof TypeError) {
    return "Tidak dapat terhubung ke backend. Periksa koneksi dan konfigurasi API.";
  }

  return "Terjadi kesalahan saat memuat laporan keuangan.";
}

function getExportErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) {
      return "Sesi Anda berakhir. Silakan login kembali.";
    }

    if (error.status >= 500) {
      return "Server sedang mengalami kendala. Ekspor CSV gagal.";
    }

    return error.message || "CSV tidak dapat diekspor.";
  }

  if (error instanceof TypeError) {
    return "Tidak dapat terhubung ke backend untuk mengekspor CSV.";
  }

  return "Terjadi kesalahan saat mengekspor laporan CSV.";
}

function createExportFileName(filters: ReportFilters): string {
  const start = filters.startDate || "awal";
  const end = filters.endDate || "akhir";
  const type = filters.type ? `-${filters.type.toLowerCase()}` : "";

  return `laporan-keuangan-${start}-${end}${type}.csv`;
}

function downloadCsv(content: BlobPart, fileName: string): void {
  const blob =
    content instanceof Blob
      ? content
      : new Blob([content], {
          type: "text/csv;charset=utf-8;",
        });

  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  anchor.href = objectUrl;
  anchor.download = fileName;
  anchor.style.display = "none";

  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();

  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 1000);
}

export function ReportsPage() {
  const [filters, setFilters] = useState<ReportFilters>(getInitialFilters);
  const [appliedFilters, setAppliedFilters] =
    useState<ReportFilters>(getInitialFilters);

  const [report, setReport] = useState<FinancialReportResponse | null>(null);

  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [exportError, setExportError] = useState("");
  const [validationError, setValidationError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const loadReport = useCallback(async () => {
    setIsLoading(true);
    setError("");

    try {
      const params = new URLSearchParams();

      if (appliedFilters.startDate) {
        params.set(
          "startDate",
          getDateBoundary(appliedFilters.startDate, "start"),
        );
      }

      if (appliedFilters.endDate) {
        params.set("endDate", getDateBoundary(appliedFilters.endDate, "end"));
      }

      if (appliedFilters.type) {
        params.set("type", appliedFilters.type);
      }

      params.set("page", String(page));
      params.set("limit", "20");

      const response = await apiClient.get<FinancialReportResponse>(
        `reports/financial?${params.toString()}`,
      );

      setReport(response);
    } catch (loadError) {
      setReport(null);
      setError(getErrorMessage(loadError));
    } finally {
      setIsLoading(false);
    }
  }, [appliedFilters, page]);

  useEffect(() => {
    void loadReport();
  }, [loadReport, reloadKey]);

  function handleApplyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError("");

    if (
      filters.startDate &&
      filters.endDate &&
      filters.startDate > filters.endDate
    ) {
      setValidationError("Tanggal mulai tidak boleh melewati tanggal akhir.");
      return;
    }

    setPage(1);
    setAppliedFilters({ ...filters });
  }

  function handleResetFilters() {
    const defaults = getInitialFilters();

    setFilters(defaults);
    setAppliedFilters(defaults);
    setPage(1);
    setValidationError("");
    setExportError("");
  }

  function handleRetry() {
    setReloadKey((current) => current + 1);
  }

  function handlePageChange(nextPage: number) {
    if (nextPage < 1 || nextPage === page) {
      return;
    }

    if (report) {
      if (nextPage > report.transactions.meta.totalPages) {
        return;
      }
    }

    setPage(nextPage);
  }

  const handleExportCsv = useCallback(async () => {
    setExportError("");

    try {
      const params = new URLSearchParams();

      if (appliedFilters.startDate) {
        params.set(
          "startDate",
          getDateBoundary(appliedFilters.startDate, "start"),
        );
      }

      if (appliedFilters.endDate) {
        params.set("endDate", getDateBoundary(appliedFilters.endDate, "end"));
      }

      if (appliedFilters.type) {
        params.set("type", appliedFilters.type);
      }

      // apiClient menangani konfigurasi base URL dan autentikasi.
      const response = await apiClient.get<Blob>(
        `reports/financial/export?${params.toString()}`,
      );

      downloadCsv(response, createExportFileName(appliedFilters));
    } catch (exportRequestError) {
      const message = getExportErrorMessage(exportRequestError);
      setExportError(message);
      throw exportRequestError;
    }
  }, [appliedFilters]);

  const summary = report?.summary;
  const currency = report?.currency ?? "IDR";

  const cards = [
    {
      key: "income",
      label: "Total pemasukan",
      value: summary?.totalIncome ?? "0",
      description: `${formatNumber(report?.income.transactionCount ?? 0)} transaksi pemasukan`,
      dataKey: "income",
      color: "#baff29",
    },
    {
      key: "expense",
      label: "Total pengeluaran",
      value: summary?.totalExpense ?? "0",
      description: `${formatNumber(report?.expense.transactionCount ?? 0)} transaksi pengeluaran`,
      dataKey: "expense",
      color: "#f0b547",
    },
    {
      key: "net",
      label: "Arus kas bersih",
      value: summary?.netCashFlow ?? "0",
      description: "Pemasukan dikurangi pengeluaran",
      dataKey: "netCashFlow",
      color: "#7da5c2",
    },
  ] as const;

  const sparklineData = (report?.monthlyFinancialSummary.months ?? []).map(
    (month) => ({
      income: Number(month.income) || 0,
      expense: Number(month.expense) || 0,
      netCashFlow: Number(month.netCashFlow) || 0,
    }),
  );

  return (
    <section
      className="space-y-6 pb-8 text-[#fffffa]"
      aria-label="Laporan dan analitik keuangan"
    >
      {error && (
        <div
          className="flex items-start gap-3 rounded-xl border border-[#6b3438] bg-[#2b171a] p-4 text-[#ffb4b4]"
          role="alert"
        >
          <CircleAlert size={21} className="mt-0.5 shrink-0" aria-hidden="true" />
          <div>
            <strong className="text-sm font-semibold text-[#fffffa]">Laporan belum tersedia</strong>
            <p className="mt-1 text-sm">{error}</p>
            <button
              type="button"
              onClick={handleRetry}
              className="mt-2 text-sm font-semibold text-[#ffb4b4] underline underline-offset-2"
            >
              Coba lagi
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="shrink-0">
          <span className="text-[11px] font-bold tracking-[0.14em] text-[#9bb2c4]">
            REPORT SUMMARY
          </span>
          <h2 className="mt-1 text-xl font-semibold tracking-tight text-[#fffffa]">
            Ringkasan finansial
          </h2>
        </div>
        <div className="min-w-0 xl:flex-1">
          <form
            className="grid min-w-0 gap-3 sm:grid-cols-2 xl:flex xl:items-end xl:justify-end"
            onSubmit={handleApplyFilters}
          >
            <div className="min-w-0 sm:col-span-1 xl:w-[270px]">
              <DateRangePicker
                startDate={filters.startDate}
                endDate={filters.endDate}
                onChange={(range) =>
                  setFilters((current) => ({ ...current, ...range }))
                }
              />
            </div>
            <CustomSelect
              id="reports-transaction-type"
              label="Jenis transaksi"
              value={filters.type}
              options={[
                { value: "", label: "Semua transaksi" },
                { value: "INCOME", label: "Pemasukan" },
                { value: "EXPENSE", label: "Pengeluaran" },
              ]}
              className="sm:col-span-1 xl:w-[200px]"
              onChange={(value) =>
                setFilters((current) => ({
                  ...current,
                  type: value as ReportFilters["type"],
                }))
              }
            />
            <div className="flex items-center justify-end gap-2 sm:col-span-2">
              <Button
                type="button"
                variant="secondary"
                size="md"
                className="!border-[#293440] !bg-[#171e27] !text-[#b0c1d0] hover:!border-[#526579] hover:!bg-[#1d2732] hover:!text-[#fffffa]"
                onClick={handleResetFilters}
              >
                Reset
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="md"
                className="!border-[#baff29] !bg-[#baff29] !text-[#002a54] hover:!border-[#d0ff68] hover:!bg-[#d0ff68]"
                disabled={isLoading}
              >
                Terapkan
              </Button>
              <button
                type="button"
                className="grid size-[41px] shrink-0 place-items-center rounded-[9px] border border-[#293440] bg-[#171e27] text-[#b0c1d0] transition hover:border-[#526579] hover:bg-[#1d2732] hover:text-[#fffffa] disabled:cursor-not-allowed disabled:opacity-50"
                onClick={handleRetry}
                disabled={isLoading}
                aria-label="Perbarui laporan"
                title="Perbarui laporan"
              >
                <RefreshCw size={16} aria-hidden="true" />
              </button>
            </div>
          </form>
          {validationError && (
            <p className="mt-2 text-sm text-red-400" role="alert">
              {validationError}
            </p>
          )}
        </div>
      </div>

      <div
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
        aria-label="Ringkasan laporan keuangan"
        aria-busy={isLoading}
      >
        {cards.map((card) => {
          const amount = Number(card.value);
          const isNegative = card.key === "net" && amount < 0;
          const currentMonthValue =
            sparklineData.at(-1)?.[card.dataKey] ?? 0;
          const previousMonthValue =
            sparklineData.at(-2)?.[card.dataKey] ?? null;
          const trendPercent =
            previousMonthValue === null
              ? null
              : previousMonthValue === 0
                ? currentMonthValue === 0
                  ? 0
                  : null
                : ((currentMonthValue - previousMonthValue) /
                    Math.abs(previousMonthValue)) *
                  100;
          const isFavorable =
            trendPercent === null ||
            (card.key === "expense"
              ? trendPercent <= 0
              : trendPercent >= 0);

          return (
            <article
              key={card.key}
              className="min-w-0 overflow-hidden rounded-[15px] border border-[#293440] bg-[#11161d] p-5 shadow-[0_12px_30px_rgb(0_0_0_/_16%)] sm:p-6"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-medium text-[#9bb2c4]">
                  {card.label}
                </span>
                <span className="text-xs font-medium text-[#71808e]">
                  {formatMonthLabel(
                    report?.monthlyFinancialSummary.months.at(-1)?.month,
                  )}
                </span>
              </div>

              <div className="mt-3 flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
                <strong className="min-w-0 truncate text-2xl font-semibold tracking-tight text-[#fffffa]">
                  {isLoading && !report
                    ? "Memuat..."
                    : (
                        <AnimatedNumberValue
                          value={amount}
                          format={(value) => formatCurrency(value, currency)}
                          duration={1000}
                        />
                      )}
                </strong>
                {trendPercent !== null && (
                  <span
                    className={`inline-flex items-center gap-1 pb-0.5 text-xs font-semibold ${
                      isFavorable ? "text-[#00c98d]" : "text-[#ff6b81]"
                    }`}
                    aria-label={`Perubahan ${Math.abs(trendPercent).toFixed(1)} persen dibanding bulan sebelumnya`}
                  >
                    {trendPercent < 0 ? (
                      <ArrowDownRight size={14} aria-hidden="true" />
                    ) : (
                      <ArrowUpRight size={14} aria-hidden="true" />
                    )}
                    {Math.abs(trendPercent).toFixed(1)}%
                  </span>
                )}
              </div>

              <p className="mt-1 text-xs text-[#9bb2c4]">{card.description}</p>
              {trendPercent !== null && (
                <p className="mt-1 text-[10px] text-[#71808e]">
                  {isFavorable ? "Perubahan positif" : "Perlu diperhatikan"}{" "}
                  dibanding bulan lalu
                </p>
              )}

              {isNegative && (
                <span className="mt-2 block text-xs font-medium text-[#ff8995]">
                  Pengeluaran melebihi pemasukan pada periode ini.
                </span>
              )}
              {sparklineData.length > 0 && (
                <LineSparkline
                  data={sparklineData}
                  dataKey={card.dataKey}
                  height={46}
                  color={card.color}
                  strokeWidth={2}
                  endDot
                  showHighlight={false}
                  crosshair={false}
                  interactive={false}
                  className="mt-3 w-full"
                  aria-label={`Tren ${card.label.toLowerCase()}`}
                />
              )}
            </article>
          );
        })}
      </div>

      <ReportAnalytics
        report={
          report
            ? {
                monthlyFinancialSummary: report.monthlyFinancialSummary,
                dailyFinancialTrend: report.dailyFinancialTrend,
                categoryAnalytics: report.categoryAnalytics,
                categoryAccountFlows: report.categoryAccountFlows,
              }
            : null
        }
        isLoading={isLoading}
      />

      <section className="rounded-[15px] border border-[#293440] bg-[#11161d] p-5 shadow-[0_12px_30px_rgb(0_0_0_/_16%)] sm:p-6">
        <div className="flex items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[rgb(186_255_41_/_10%)] text-[#baff29]">
            <FileBarChart size={21} aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-[#fffffa]">
              Ikhtisar aktivitas
            </h2>
            <p className="mt-1 text-sm text-[#9bb2c4]">
              Jumlah transaksi yang tercatat pada periode laporan.
            </p>
          </div>
        </div>

        {isLoading && !report ? (
          <div className="mt-5 animate-pulse rounded-xl border border-[#293440] bg-[#0b1016] py-8 text-center text-sm text-[#9bb2c4]" role="status">
            Sedang memuat laporan keuangan...
          </div>
        ) : report ? (
          <>
            <div className="mt-5 rounded-xl border border-[#293440] bg-[#0b1016] p-4">
              <strong className="block text-2xl font-semibold text-[#fffffa]">
                {formatNumber(report.summary.transactionCount)}
              </strong>
              <span className="mt-1 block text-sm text-[#9bb2c4]">
                Transaksi pada periode terpilih
              </span>
            </div>

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div className="flex items-center gap-2 rounded-xl border border-[#293440] bg-[#0b1016] p-3">
                <span className="size-2.5 rounded-full bg-emerald-500" />
                <span className="flex-1 text-sm text-[#b0c1d0]">Pemasukan</span>
                <strong className="text-sm text-[#fffffa]">
                  {formatNumber(report.income.transactionCount)}
                </strong>
              </div>
              <div className="flex items-center gap-2 rounded-xl border border-[#293440] bg-[#0b1016] p-3">
                <span className="size-2.5 rounded-full bg-rose-500" />
                <span className="flex-1 text-sm text-[#b0c1d0]">Pengeluaran</span>
                <strong className="text-sm text-[#fffffa]">
                  {formatNumber(report.expense.transactionCount)}
                </strong>
              </div>
            </div>

            {report.summary.transactionCount === 0 && (
              <div className="mt-4 rounded-xl border border-dashed border-[#34404d] px-5 py-6 text-center">
                <FileBarChart size={25} className="mx-auto text-[#9bb2c4]" aria-hidden="true" />
                <strong className="mt-2 block text-sm font-semibold text-[#fffffa]">
                  Belum ada transaksi pada periode ini
                </strong>
                <p className="mx-auto mt-1 max-w-md text-sm text-[#9bb2c4]">
                  Coba pilih rentang tanggal lain atau catat transaksi baru
                  untuk mulai melihat laporan keuangan.
                </p>
              </div>
            )}

            <div className="mt-4 text-xs text-[#71808e]">
              Laporan dibuat pada {formatDateTime(report.generatedAt)}
            </div>
          </>
        ) : !error ? (
          <div className="mt-5 rounded-xl border border-[#293440] bg-[#0b1016] p-5 text-sm text-[#9bb2c4]">
            Data laporan belum tersedia.
          </div>
        ) : null}
      </section>

      {exportError && (
        <div className="flex items-start gap-3 rounded-xl border border-[#6b3438] bg-[#2b171a] p-4 text-[#ffb4b4]" role="alert">
          <CircleAlert size={21} className="mt-0.5 shrink-0" aria-hidden="true" />
          <div>
            <strong className="text-sm font-semibold text-[#fffffa]">Ekspor CSV gagal</strong>
            <p className="mt-1 text-sm">{exportError}</p>
          </div>
        </div>
      )}

      <ReportTransactionsTable
        transactions={report?.transactions.data ?? []}
        meta={
          report?.transactions.meta ?? {
            page,
            limit: 20,
            total: 0,
            totalPages: 0,
            hasNextPage: false,
            hasPreviousPage: false,
          }
        }
        isLoading={isLoading}
        error={error || null}
        onPageChange={handlePageChange}
        onRetry={handleRetry}
        onExport={handleExportCsv}
      />
    </section>
  );
}
