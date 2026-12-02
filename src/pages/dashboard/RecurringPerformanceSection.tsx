import { useCallback, useEffect, useState } from "react";
import { Tag } from "lucide-react";

import { ApiRequestError, apiClient } from "../../lib/api-client";
import { CATEGORY_ICON_MAP } from "../../components/categories/CategoryIconPicker";

type TransactionType = "INCOME" | "EXPENSE";
type Frequency = "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";

interface RecurringTransaction {
  id: string;
  type: TransactionType;
  amount: string | number;
  description: string | null;
  frequency: Frequency;
  nextRunAt: string;
  lastRunAt: string | null;
  isActive: boolean;
  categoryId?: string | null;
  account?: { name?: string } | null;
  category?: {
    id?: string;
    name?: string;
    icon?: string | null;
    color?: string | null;
  } | null;
}

interface CategoryMetadata {
  id: string;
  name: string;
  type: "INCOME" | "EXPENSE";
  icon: string | null;
  color: string | null;
  isActive?: boolean;
  deletedAt?: string | null;
}

interface CategoryEnvelope {
  data: CategoryMetadata[];
}

function formatCurrency(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

function formatDate(value: string | null): string {
  if (!value) return "Belum dijalankan";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Tanggal tidak tersedia";

  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

function getFrequencyLabel(frequency: Frequency): string {
  switch (frequency) {
    case "DAILY":
      return "Harian";
    case "WEEKLY":
      return "Mingguan";
    case "YEARLY":
      return "Tahunan";
    default:
      return "Bulanan";
  }
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 0) {
      return "Tidak dapat terhubung ke backend. Pastikan server API aktif.";
    }

    return error.message || "Gagal memuat transaksi berulang.";
  }

  return error instanceof Error
    ? error.message
    : "Terjadi kesalahan saat memuat transaksi berulang.";
}

function parseRecurringTransactions(response: unknown): RecurringTransaction[] {
  if (!Array.isArray(response)) {
    throw new Error(
      "Format respons daftar transaksi berulang tidak sesuai kontrak API.",
    );
  }

  return response.filter(
    (item): item is RecurringTransaction =>
      typeof item === "object" &&
      item !== null &&
      typeof item.id === "string" &&
      (item.type === "INCOME" || item.type === "EXPENSE") &&
      typeof item.isActive === "boolean" &&
      ["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(item.frequency) &&
      Number.isFinite(Number(item.amount)),
  );
}

function parseCategories(response: unknown): CategoryMetadata[] {
  const categories = Array.isArray(response)
    ? response
    : typeof response === "object" &&
        response !== null &&
        "data" in response &&
        Array.isArray((response as CategoryEnvelope).data)
      ? (response as CategoryEnvelope).data
      : [];

  return categories.filter(
    (item): item is CategoryMetadata =>
      typeof item === "object" &&
      item !== null &&
      typeof item.id === "string" &&
      typeof item.name === "string" &&
      (item.type === "INCOME" || item.type === "EXPENSE"),
  );
}

function getCategoryColor(
  color: string | null | undefined,
): string | undefined {
  if (!color || !/^#[0-9A-Fa-f]{6}$/.test(color)) {
    return undefined;
  }

  return color;
}

function getMonthlyMultiplier(frequency: Frequency): number {
  switch (frequency) {
    case "DAILY":
      return 30;
    case "WEEKLY":
      return 4.345;
    case "YEARLY":
      return 1 / 12;
    default:
      return 1;
  }
}

export function RecurringPerformanceSection() {
  const [items, setItems] = useState<RecurringTransaction[]>([]);
  const [categories, setCategories] = useState<CategoryMetadata[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const loadItems = useCallback(async () => {
    try {
      const response = await apiClient.get<unknown>("/recurring-transactions");

      setItems(parseRecurringTransactions(response));
    } catch (error: unknown) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loadCategories = useCallback(async () => {
    try {
      const response = await apiClient.get<unknown>("/categories");

      setCategories(parseCategories(response));
    } catch {
      // Metadata kategori bersifat opsional.
      // Kegagalan endpoint ini tidak boleh mengganggu daftar recurring.
      setCategories([]);
    }
  }, []);

  const reloadItems = useCallback(() => {
    setIsLoading(true);
    setErrorMessage(null);
    setReloadKey((current) => current + 1);
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadItems);
  }, [loadItems, reloadKey]);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories, reloadKey]);

  const activeItems = items.filter((item) => item.isActive);

  const monthlyIncomeEstimate = activeItems.reduce(
    (total, item) =>
      item.type === "INCOME"
        ? total + Number(item.amount) * getMonthlyMultiplier(item.frequency)
        : total,
    0,
  );

  const monthlyExpenseEstimate = activeItems.reduce(
    (total, item) =>
      item.type === "EXPENSE"
        ? total + Number(item.amount) * getMonthlyMultiplier(item.frequency)
        : total,
    0,
  );

  function getItemCategory(item: RecurringTransaction) {
    if (item.categoryId) {
      const matchedCategory = categories.find(
        (category) => category.id === item.categoryId,
      );

      if (matchedCategory) {
        return matchedCategory;
      }
    }

    // Fallback untuk respons API yang sudah menyertakan relasi category.
    if (item.category?.id || item.category?.name) {
      return {
        id: item.category.id ?? "",
        name: item.category.name ?? "",
        icon: item.category.icon ?? null,
        color: item.category.color ?? null,
      };
    }

    return null;
  }

  return (
    <section
      className="recurring-performance grid min-w-0 gap-0 overflow-hidden rounded-2xl border border-[#164d7c] bg-[#073a68] shadow-none"
      aria-labelledby="recurring-performance-title"
    >
      <div className="recurring-performance-heading flex items-center justify-between gap-2 border-b border-[#164d7c] px-[14px] py-3">
        <div className="min-w-0 text-left">
          <span className="eyebrow hidden">RECURRING FINANCES</span>
          <h2
            className="m-0 text-sm font-bold tracking-[-0.025em] text-[#fffffa]"
            id="recurring-performance-title"
          >
            Transaksi berulang
          </h2>
          <p className="hidden">
            Pantau pemasukan rutin dan pengeluaran terjadwal dalam satu tempat.
          </p>
        </div>

        <button
          className="recurring-refresh-button min-h-[30px] shrink-0 cursor-pointer whitespace-nowrap rounded-lg border border-[#164d7c] bg-[#164d7c] px-[9px] text-[11px] font-semibold text-[#fffffa] disabled:cursor-wait disabled:opacity-60"
          type="button"
          onClick={reloadItems}
          disabled={isLoading}
        >
          {isLoading ? "Memuat..." : "↻ Perbarui"}
        </button>
      </div>

      {errorMessage && (
        <div
          className="recurring-error m-[10px] flex items-center justify-between gap-[14px] rounded-lg border border-[#d95353]/25 bg-[#d95353]/[0.05] p-[14px]"
          role="alert"
        >
          <p className="m-0 text-xs leading-[1.6] text-[#ffb4a9]">
            {errorMessage}
          </p>
          <button
            className="min-h-[30px] shrink-0 cursor-pointer whitespace-nowrap rounded-lg border border-[#164d7c] bg-[#164d7c] px-[9px] text-[11px] font-semibold text-[#fffffa] disabled:cursor-wait disabled:opacity-60"
            type="button"
            onClick={reloadItems}
            disabled={isLoading}
          >
            Coba lagi
          </button>
        </div>
      )}

      {!errorMessage && (
        <>
          <div
            className="recurring-summary-grid grid grid-cols-3 gap-[6px] px-[10px] pt-[10px]"
            aria-busy={isLoading}
          >
            <article className="recurring-summary-card grid min-w-0 gap-1 rounded-lg border border-[#28577d] bg-[#164d7c] p-2 shadow-none">
              <span className="text-[11px] font-semibold leading-[1.4] text-[#b2c5d6]">
                Transaksi aktif
              </span>
              <strong className="[overflow-wrap:anywhere] text-xs tracking-[-0.2px]">
                {isLoading ? "…" : activeItems.length}
              </strong>
              <small className="hidden">Jadwal yang sedang berjalan</small>
            </article>

            <article className="recurring-summary-card recurring-summary-card--income grid min-w-0 gap-1 rounded-lg border border-[#28577d] bg-[#164d7c] p-2 shadow-none">
              <span className="text-[11px] font-semibold leading-[1.4] text-[#b2c5d6]">
                Estimasi pemasukan bulanan
              </span>
              <strong className="[overflow-wrap:anywhere] text-xs tracking-[-0.2px] text-[#fffffa]">
                {isLoading ? "…" : formatCurrency(monthlyIncomeEstimate)}
              </strong>
              <small className="hidden">Perkiraan dari jadwal aktif</small>
            </article>

            <article className="recurring-summary-card recurring-summary-card--expense grid min-w-0 gap-1 rounded-lg border border-[#28577d] bg-[#164d7c] p-2 shadow-none">
              <span className="text-[11px] font-semibold leading-[1.4] text-[#b2c5d6]">
                Estimasi pengeluaran bulanan
              </span>
              <strong className="[overflow-wrap:anywhere] text-xs tracking-[-0.2px] text-[#baff29]">
                {isLoading ? "…" : formatCurrency(monthlyExpenseEstimate)}
              </strong>
              <small className="hidden">Perkiraan dari jadwal aktif</small>
            </article>
          </div>

          {!isLoading && activeItems.length === 0 ? (
            <div className="recurring-empty-state m-[10px] grid justify-items-center gap-[10px] rounded-lg border-0 border-dashed p-[18px_12px] text-center">
              <span className="text-[30px] text-[#baff29]" aria-hidden="true">
                ↻
              </span>
              <strong className="text-sm">
                Belum ada transaksi berulang aktif
              </strong>
              <p className="m-0 max-w-[420px] text-xs leading-[1.7] text-[#b2c5d6]">
                Jadwal pemasukan rutin dan pengeluaran berulang akan ditampilkan
                di sini setelah diaktifkan.
              </p>
            </div>
          ) : (
            !isLoading && (
              <div className="recurring-list m-[10px] flex flex-col overflow-hidden rounded-[10px] border border-[#164d7c] bg-[#073a68] shadow-none">
                <div className="recurring-list-heading flex items-center justify-between gap-4 border-b border-[#164d7c] px-3 py-[10px]">
                  <h3 className="m-0 text-[13px]">Jadwal aktif</h3>
                  <span className="text-[11px] text-[#b2c5d6]">
                    {activeItems.length} jadwal
                  </span>
                </div>

                <div className="recurring-list-items max-h-[130px] overflow-y-auto overscroll-contain max-[1050px]:max-h-[240px]">
                  {activeItems.map((item) => {
                    const category = getItemCategory(item);

                    const CategoryIcon = category
                      ? (CATEGORY_ICON_MAP[category.icon ?? ""] ?? Tag)
                      : Tag;

                    const categoryColor = getCategoryColor(category?.color);

                    return (
                      <article
                        className="recurring-item flex items-center gap-[9px] border-b border-[#164d7c] px-3 py-[10px] last:border-b-0"
                        key={item.id}
                      >
                        <div
                          className="recurring-item-symbol grid size-8 shrink-0 place-items-center rounded-[9px] bg-[#164d7c] text-base text-[#baff29]"
                          style={
                            categoryColor
                              ? {
                                  color: categoryColor,
                                  backgroundColor: `${categoryColor}14`,
                                }
                              : undefined
                          }
                          aria-hidden="true"
                        >
                          <CategoryIcon size={17} strokeWidth={1.9} />
                        </div>

                        <div className="recurring-item-main grid min-w-0 flex-1 gap-1">
                          <strong className="text-xs [overflow-wrap:anywhere]">
                            {item.description?.trim() ||
                              (item.type === "INCOME"
                                ? "Pemasukan rutin"
                                : "Pengeluaran rutin")}
                          </strong>

                          <span className="text-[11px] leading-[1.5] text-[#b2c5d6]">
                            {getFrequencyLabel(item.frequency)}
                            {category?.name ? ` · ${category.name}` : ""}
                          </span>

                          <small className="text-[11px] leading-[1.5] text-[#b2c5d6]">
                            Berikutnya: {formatDate(item.nextRunAt)}
                          </small>
                        </div>

                        <div className="recurring-item-end grid shrink-0 justify-items-end gap-[7px]">
                          <strong
                            className={
                              item.type === "INCOME"
                                ? "recurring-amount--income text-xs text-[#baff29]"
                                : "recurring-amount--expense text-xs text-[#baff29]"
                            }
                          >
                            {item.type === "INCOME" ? "+" : "−"}
                            {formatCurrency(Number(item.amount))}
                          </strong>

                          <span className="recurring-status recurring-status--active rounded-full bg-[#baff29]/15 px-[6px] py-[3px] text-[10px] font-bold text-[#baff29]">
                            Aktif
                          </span>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            )
          )}
        </>
      )}
    </section>
  );
}
