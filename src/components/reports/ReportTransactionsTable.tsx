import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  RefreshCw,
} from "lucide-react";
import { useState } from "react";

import { Button } from "../ui/Button";

export interface ReportTransaction {
  id: string;
  accountId: string;
  categoryId: string | null;
  type: "INCOME" | "EXPENSE";
  amount: string | number;
  currency: string;
  description: string | null;
  transactionDate: string;
  source: string;
}

export interface ReportTransactionsMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

interface ReportTransactionsTableProps {
  transactions: ReportTransaction[];
  meta: ReportTransactionsMeta;
  isLoading: boolean;
  error: string | null;
  onPageChange: (page: number) => void;
  onRetry: () => void;
  onExport: () => Promise<void>;
}

function formatCurrency(amount: string | number, currency: string): string {
  const value = Number(amount);

  if (!Number.isFinite(value)) {
    return "—";
  }

  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(value);
}

function formatDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

function formatSource(source: string): string {
  const labels: Record<string, string> = {
    MANUAL: "Manual",
    TELEGRAM: "Telegram",
    RECURRING: "Berulang",
    TRANSFER: "Transfer",
  };

  return labels[source.toUpperCase()] ?? source;
}

export function ReportTransactionsTable({
  transactions,
  meta,
  isLoading,
  error,
  onPageChange,
  onRetry,
  onExport,
}: ReportTransactionsTableProps) {
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  async function handleExport() {
    setIsExporting(true);
    setExportError(null);

    try {
      await onExport();
    } catch {
      setExportError("Gagal mengunduh laporan. Silakan coba kembali.");
    } finally {
      setIsExporting(false);
    }
  }

  const firstItem = meta.total === 0 ? 0 : (meta.page - 1) * meta.limit + 1;

  const lastItem = Math.min(meta.page * meta.limit, meta.total);

  return (
    <section
      className="overflow-hidden rounded-[15px] border border-[#293440] bg-[#11161d] text-[#fffffa] shadow-[0_12px_30px_rgb(0_0_0_/_16%)]"
      aria-labelledby="report-transactions-title"
    >
      <div className="flex flex-col gap-4 border-b border-[#293440] px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="min-w-0">
          <span className="text-[11px] font-bold tracking-[0.14em] text-[#9bb2c4]">
            DETAIL LAPORAN
          </span>
          <h2
            id="report-transactions-title"
            className="mt-1 text-lg font-semibold tracking-tight text-[#fffffa]"
          >
            Transaksi dalam laporan
          </h2>
          <p className="mt-1 text-sm text-[#9bb2c4]">
            Rincian transaksi berdasarkan filter periode dan tipe yang dipilih.
          </p>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="md"
          className="shrink-0 !border-[#293440] !bg-[#171e27] !text-[#b0c1d0] hover:!border-[#526579] hover:!bg-[#1d2732] hover:!text-[#fffffa]"
          onClick={handleExport}
          disabled={isLoading}
          loading={isExporting}
          leadingIcon={<Download size={17} aria-hidden="true" />}
        >
          {isExporting ? "Mengunduh..." : "Export CSV"}
        </Button>
      </div>

      {exportError && (
        <p className="mx-5 mt-4 rounded-lg border border-[#6b3438] bg-[#2b171a] px-3 py-2 text-sm text-[#ffb4b4] sm:mx-6" role="alert">
          {exportError}
        </p>
      )}

      {isLoading ? (
        <div className="flex min-h-56 flex-col items-center justify-center gap-2 px-6 py-10 text-center" role="status">
          <RefreshCw size={22} className="animate-spin text-[#baff29]" />
          <strong className="text-sm font-semibold text-[#fffffa]">Memuat transaksi laporan...</strong>
          <span className="text-sm text-[#9bb2c4]">Mohon tunggu sebentar.</span>
        </div>
      ) : error ? (
        <div className="flex min-h-56 flex-col items-center justify-center gap-3 px-6 py-10 text-center">
          <strong className="text-sm font-semibold text-[#fffffa]">Transaksi laporan tidak dapat dimuat</strong>
          <span className="max-w-md text-sm text-[#9bb2c4]">{error}</span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="!border-[#293440] !bg-[#171e27] !text-[#b0c1d0] hover:!border-[#526579] hover:!bg-[#1d2732] hover:!text-[#fffffa]"
            onClick={onRetry}
          >
            Coba lagi
          </Button>
        </div>
      ) : transactions.length === 0 ? (
        <div className="flex min-h-56 flex-col items-center justify-center gap-2 px-6 py-10 text-center">
          <FileSpreadsheet size={30} className="mb-1 text-[#9bb2c4]" />
          <strong className="text-sm font-semibold text-[#fffffa]">Belum ada transaksi</strong>
          <span className="max-w-md text-sm text-[#9bb2c4]">
            Tidak ada transaksi yang sesuai dengan filter laporan saat ini.
          </span>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left text-sm">
              <thead className="bg-[#171e27] text-[11px] font-semibold uppercase tracking-wide text-[#9bb2c4]">
                <tr>
                  <th scope="col" className="px-5 py-3 font-semibold sm:px-6">Tanggal</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Deskripsi</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Tipe</th>
                  <th scope="col" className="px-5 py-3 font-semibold">Sumber</th>
                  <th scope="col" className="px-5 py-3 text-right font-semibold sm:px-6">
                    Jumlah
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[#293440]">
                {transactions.map((transaction) => {
                  const isIncome = transaction.type === "INCOME";

                  return (
                    <tr key={transaction.id} className="transition-colors hover:bg-[#171e27]/70">
                      <td className="whitespace-nowrap px-5 py-4 text-[#b0c1d0] sm:px-6">
                        {formatDate(transaction.transactionDate)}
                      </td>

                      <td className="max-w-[260px] px-5 py-4">
                        <strong className="block truncate font-medium text-[#fffffa]">
                          {transaction.description?.trim() || "Tanpa deskripsi"}
                        </strong>
                        <span className="mt-1 block text-xs text-[#71808e]">
                          ID: {transaction.id.slice(0, 8)}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
                            isIncome
                              ? "bg-[#11281d] text-[#a6e2bf]"
                              : "bg-[#2b171a] text-[#ffb4b4]"
                          }`}
                        >
                          {isIncome ? (
                            <ArrowDown size={14} />
                          ) : (
                            <ArrowUp size={14} />
                          )}

                          {isIncome ? "Pemasukan" : "Pengeluaran"}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <span className="inline-flex rounded-full bg-[#171e27] px-2.5 py-1 text-xs text-[#b0c1d0]">
                          {formatSource(transaction.source)}
                        </span>
                      </td>

                      <td
                        className={`whitespace-nowrap px-5 py-4 text-right font-semibold sm:px-6 ${
                          isIncome
                            ? "text-[#a6e2bf]"
                            : "text-[#ffb4b4]"
                        }`}
                      >
                        {isIncome ? "+" : "−"}

                        {formatCurrency(
                          transaction.amount,
                          transaction.currency,
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-3 border-t border-[#293440] px-5 py-4 text-xs text-[#9bb2c4] sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <span>
              Menampilkan {firstItem}–{lastItem} dari{" "}
              {meta.total.toLocaleString("id-ID")} transaksi
            </span>

            <div className="flex items-center justify-between gap-3 sm:justify-end">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                iconOnly
                className="!border-[#293440] !bg-[#171e27] !text-[#b0c1d0] hover:!border-[#526579] hover:!bg-[#1d2732] hover:!text-[#fffffa]"
                aria-label="Halaman sebelumnya"
                onClick={() => onPageChange(meta.page - 1)}
                disabled={!meta.hasPreviousPage || isLoading}
              >
                <ChevronLeft size={17} aria-hidden="true" />
              </Button>

              <span className="min-w-28 text-center text-xs font-medium text-[#b0c1d0]">
                Halaman {meta.page} dari {Math.max(meta.totalPages, 1)}
              </span>

              <Button
                type="button"
                variant="secondary"
                size="sm"
                iconOnly
                className="!border-[#293440] !bg-[#171e27] !text-[#b0c1d0] hover:!border-[#526579] hover:!bg-[#1d2732] hover:!text-[#fffffa]"
                aria-label="Halaman berikutnya"
                onClick={() => onPageChange(meta.page + 1)}
                disabled={!meta.hasNextPage || isLoading}
              >
                <ChevronRight size={17} aria-hidden="true" />
              </Button>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
