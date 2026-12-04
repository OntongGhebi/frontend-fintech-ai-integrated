import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useGSAP } from "@gsap/react";
import {
  ArrowDownRight,
  ArrowDownUp,
  ArrowUpRight,
  ListFilter,
} from "lucide-react";
import { Link } from "react-router-dom";
import gsap from "gsap";
import { CATEGORY_ICON_MAP } from "../components/categories/CategoryIconPicker";
import { CustomSelect } from "../components/ui/CustomSelect";
import { DateTimePicker } from "../components/ui/DateTimePicker";
import { AnimatedNumberValue } from "../components/ui/AnimatedNumberValue";
import { ApiRequestError, apiClient } from "../lib/api-client";
import { hasActiveCategoryChildren } from "../lib/category-utils";

gsap.registerPlugin(useGSAP);

type TransactionType = "INCOME" | "EXPENSE" | "TRANSFER";

interface Transaction {
  id: string;
  accountId: string;
  categoryId: string | null;
  type: TransactionType;
  amount: string;
  currency: string;
  description: string | null;
  transactionDate: string;
  source: string;
  status: string;
  transferGroupId: string | null;
  createdAt: string;
  updatedAt: string;
}

interface TransactionListResponse {
  data: Transaction[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

interface Account {
  id: string;
  name: string;
  type: string;
  currency: string;
  isActive: boolean;
}

interface Category {
  id: string;
  name: string;
  type: string;
  icon: string | null;
  color: string | null;
  isActive: boolean;
  deletedAt?: string | null;
  children?: Array<{
    isActive?: boolean;
    deletedAt?: string | null;
  }>;
}

interface CategoryListResponse {
  data: Category[];
}

interface TransactionFilters {
  type: string;
  status: string;
  accountId: string;
  categoryId: string;
  startDate: string;
  endDate: string;
}

const PAGE_SIZE = 10;

const INITIAL_FILTERS: TransactionFilters = {
  type: "",
  status: "ACTIVE",
  accountId: "",
  categoryId: "",
  startDate: "",
  endDate: "",
};

const TYPE_LABELS: Record<TransactionType, string> = {
  INCOME: "Pemasukan",
  EXPENSE: "Pengeluaran",
  TRANSFER: "Transfer",
};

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

function formatDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Tanggal tidak tersedia";
  }

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

function formatDateTime(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Tanggal tidak tersedia";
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

function getTypeLabel(type: string): string {
  if (type in TYPE_LABELS) {
    return TYPE_LABELS[type as TransactionType];
  }

  return type;
}

function getTransactionAmountClass(type: TransactionType): string {
  if (type === "INCOME") return "text-[#baff29]";
  if (type === "EXPENSE") return "text-[#ff9292]";
  return "text-[#a5b8ff]";
}

function getTransactionAmountPrefix(type: TransactionType): string {
  if (type === "INCOME") return "+";
  if (type === "EXPENSE") return "−";
  return "";
}

function getDateBoundary(date: string, boundary: "start" | "end"): string {
  if (!date) return "";

  const time = boundary === "start" ? "00:00:00" : "23:59:59";
  return `${date}T${time}+07:00`;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) {
      return "Sesi Anda berakhir. Silakan login kembali.";
    }

    if (error.status >= 500) {
      return "Server sedang mengalami kendala. Coba lagi beberapa saat.";
    }

    return error.message || "Permintaan tidak dapat diproses.";
  }

  if (error instanceof TypeError) {
    return "Tidak dapat terhubung ke backend. Periksa koneksi dan konfigurasi API.";
  }

  return "Terjadi kesalahan saat memuat transaksi.";
}

export function TransactionsPage() {
  const pageRef = useRef<HTMLElement | null>(null);
  const hasPlayedEntranceRef = useRef(false);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [filters, setFilters] = useState<TransactionFilters>(INITIAL_FILTERS);
  const [appliedFilters, setAppliedFilters] =
    useState<TransactionFilters>(INITIAL_FILTERS);
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingOptions, setIsLoadingOptions] = useState(true);
  const [error, setError] = useState("");
  const [optionsError, setOptionsError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const accountNames = useMemo(
    () => new Map(accounts.map((account) => [account.id, account.name])),
    [accounts],
  );

  const categoriesById = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  );

  useGSAP(
    () => {
      if (
        isLoading ||
        hasPlayedEntranceRef.current ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        return;
      }

      hasPlayedEntranceRef.current = true;
      gsap.fromTo(
        "[data-dashboard-entrance]",
        { autoAlpha: 0, y: 12 },
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.45,
          stagger: 0.06,
          ease: "power2.out",
          clearProps: "opacity,visibility,transform",
        },
      );
    },
    { scope: pageRef, dependencies: [isLoading] },
  );

  const loadOptions = useCallback(async () => {
    setIsLoadingOptions(true);
    setOptionsError("");

    try {
      const [accountResponse, categoryResponse] = await Promise.all([
        apiClient.get<Account[]>("accounts"),
        apiClient.get<CategoryListResponse>("categories"),
      ]);

      setAccounts(accountResponse);
      setCategories(categoryResponse.data);
    } catch (loadError) {
      setOptionsError(getErrorMessage(loadError));
    } finally {
      setIsLoadingOptions(false);
    }
  }, []);

  const loadTransactions = useCallback(async () => {
    setIsLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_SIZE),
      });

      if (appliedFilters.type) {
        params.set("type", appliedFilters.type);
      }

      if (appliedFilters.status) {
        params.set("status", appliedFilters.status);
      }

      if (appliedFilters.accountId) {
        params.set("accountId", appliedFilters.accountId);
      }

      if (appliedFilters.categoryId) {
        params.set("categoryId", appliedFilters.categoryId);
      }

      if (appliedFilters.startDate) {
        params.set(
          "startDate",
          getDateBoundary(appliedFilters.startDate, "start"),
        );
      }

      if (appliedFilters.endDate) {
        params.set("endDate", getDateBoundary(appliedFilters.endDate, "end"));
      }

      const response = await apiClient.get<TransactionListResponse>(
        `transactions?${params.toString()}`,
      );

      setTransactions(response.data);
      setMeta(response.meta);
    } catch (loadError) {
      setError(getErrorMessage(loadError));
      setTransactions([]);
      setMeta({
        page,
        limit: PAGE_SIZE,
        total: 0,
        totalPages: 0,
      });
    } finally {
      setIsLoading(false);
    }
  }, [appliedFilters, page]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void loadOptions();
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [loadOptions]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void loadTransactions();
    }, 0);

    return () => window.clearTimeout(timeoutId);
  }, [loadTransactions, reloadKey]);

  function updateFilter<K extends keyof TransactionFilters>(
    key: K,
    value: TransactionFilters[K],
  ) {
    setFilters((current) => {
      const next = { ...current, [key]: value };

      if (key === "type") {
        next.categoryId = "";
      }

      return next;
    });
  }

  function handleApplyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (
      filters.startDate &&
      filters.endDate &&
      filters.startDate > filters.endDate
    ) {
      setError("Tanggal mulai tidak boleh melewati tanggal akhir.");
      return;
    }

    setError("");
    setPage(1);
    setAppliedFilters({ ...filters });
  }

  function handleResetFilters() {
    setFilters({ ...INITIAL_FILTERS });
    setAppliedFilters({ ...INITIAL_FILTERS });
    setPage(1);
    setError("");
  }

  function handleRetry() {
    setReloadKey((current) => current + 1);
    void loadOptions();
  }

  const firstItem = meta.total === 0 ? 0 : (meta.page - 1) * meta.limit + 1;
  const lastItem = Math.min(meta.page * meta.limit, meta.total);

  return (
    <section
      ref={pageRef}
      className="min-h-full flex w-full min-w-0 flex-col gap-[9px] bg-[#080a0e] text-[#fffffa]"
      aria-labelledby="transactions-title"
    >
      <section
        className="grid grid-cols-3 gap-4 max-[1100px]:gap-3 max-[760px]:grid-cols-1 max-[760px]:gap-[10px]"
        aria-label="Ringkasan daftar transaksi"
      >
        <article data-dashboard-entrance className="flex min-h-[120px] min-w-0 items-center rounded-[15px] border border-[#293440] bg-[#11161d] p-5 shadow-none max-[1100px]:p-[17px] max-[760px]:min-h-0 max-[760px]:p-[15px]">
          <div className="flex min-w-0 flex-col gap-[6px]">
            <span className="text-xs font-normal leading-[1.5] text-[#b2c5d6]">
              Total transaksi
            </span>
            <div className="flex min-w-0 items-center gap-[10px]">
              <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[10px] border border-[rgb(186_255_41_/_20%)] bg-[rgb(186_255_41_/_9%)] text-[#baff29]">
                <ArrowDownUp size={18} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <strong className="min-w-0 text-[clamp(18px,1.7vw,23px)] font-medium leading-[1.25] tracking-[-0.045em] text-[#fffffa] max-[760px]:text-[21px]">
                <AnimatedNumberValue
                  value={meta.total}
                  format={(value) => Math.round(value).toLocaleString("id-ID")}
                />
              </strong>
            </div>
            <small className="text-[11px] leading-[1.5] text-[#91a0ad]">
              Transaksi sesuai filter aktif
            </small>
          </div>
        </article>

        <article data-dashboard-entrance className="flex min-h-[120px] min-w-0 items-center rounded-[15px] border border-[#293440] bg-[#11161d] p-5 shadow-none max-[1100px]:p-[17px] max-[760px]:min-h-0 max-[760px]:p-[15px]">
          <div className="flex min-w-0 flex-col gap-[6px]">
            <span className="text-xs font-normal leading-[1.5] text-[#b2c5d6]">
              Pemasukan di halaman ini
            </span>
            <div className="flex min-w-0 items-center gap-[10px]">
              <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[10px] border border-[rgb(186_255_41_/_20%)] bg-[rgb(186_255_41_/_9%)] text-[#baff29]">
                <ArrowUpRight size={18} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <strong className="min-w-0 text-[clamp(18px,1.7vw,23px)] font-medium leading-[1.25] tracking-[-0.045em] text-[#fffffa] max-[760px]:text-[21px]">
                <AnimatedNumberValue
                  value={transactions
                    .filter((transaction) => transaction.type === "INCOME")
                    .reduce(
                      (sum, transaction) => sum + Number(transaction.amount),
                      0,
                    )}
                  format={(value) => formatCurrency(value)}
                />
              </strong>
            </div>
            <small className="text-[11px] leading-[1.5] text-[#91a0ad]">
              Halaman yang sedang ditampilkan
            </small>
          </div>
        </article>

        <article data-dashboard-entrance className="flex min-h-[120px] min-w-0 items-center rounded-[15px] border border-[#293440] bg-[#11161d] p-5 shadow-none max-[1100px]:p-[17px] max-[760px]:min-h-0 max-[760px]:p-[15px]">
          <div className="flex min-w-0 flex-col gap-[6px]">
            <span className="text-xs font-normal leading-[1.5] text-[#b2c5d6]">
              Pengeluaran di halaman ini
            </span>
            <div className="flex min-w-0 items-center gap-[10px]">
              <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[10px] border border-[#6b3438] bg-[#2b171a] text-[#ff9292]">
                <ArrowDownRight
                  size={18}
                  strokeWidth={1.8}
                  aria-hidden="true"
                />
              </span>
              <strong className="min-w-0 text-[clamp(18px,1.7vw,23px)] font-medium leading-[1.25] tracking-[-0.045em] text-[#fffffa] max-[760px]:text-[21px]">
                <AnimatedNumberValue
                  value={transactions
                    .filter((transaction) => transaction.type === "EXPENSE")
                    .reduce(
                      (sum, transaction) => sum + Number(transaction.amount),
                      0,
                    )}
                  format={(value) => formatCurrency(value)}
                />
              </strong>
            </div>
            <small className="text-[11px] leading-[1.5] text-[#91a0ad]">
              Halaman yang sedang ditampilkan
            </small>
          </div>
        </article>
      </section>

      <section data-dashboard-entrance className="min-w-0 overflow-hidden rounded-[15px] border border-[#293440] bg-[#11161d] shadow-none">
        <div className="flex items-center justify-between gap-[18px] border-b border-[#293440] px-[22px] py-[21px] max-[760px]:px-[17px] max-[760px]:py-[18px]">
          <div>
            <h3 id="transactions-title" className="mb-[5px] text-[15px] font-semibold tracking-[-0.2px] text-[#fffffa]">
              Daftar aktivitas
            </h3>
            <p className="m-0 text-xs leading-[1.65] text-[#b2c5d6]">
              Filter transaksi berdasarkan tipe, akun, kategori, atau tanggal.
            </p>
          </div>
          <span className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[10px] border border-[#293440] bg-[#0b1016] text-[#baff29]" aria-hidden="true">
            <ListFilter size={18} strokeWidth={1.8} />
          </span>
        </div>

        <form
          className="grid grid-cols-3 gap-4 border-b border-[#293440] bg-[#11161d] px-[22px] pt-5 pb-[22px] max-[1100px]:grid-cols-2 max-[760px]:grid-cols-1 max-[760px]:px-[17px]"
          onSubmit={handleApplyFilters}
          aria-label="Filter transaksi"
        >
          <CustomSelect
              id="transaction-type-filter"
              label="Tipe transaksi"
              value={filters.type}
              onChange={(value) => updateFilter("type", value)}
              options={[
                { value: "", label: "Semua tipe" },
                { value: "INCOME", label: "Pemasukan" },
                { value: "EXPENSE", label: "Pengeluaran" },
                { value: "TRANSFER", label: "Transfer" },
              ]}
            />

          <CustomSelect
              id="transaction-status-filter"
              label="Status"
              value={filters.status}
              onChange={(value) => updateFilter("status", value)}
              options={[
                { value: "", label: "Semua status" },
                { value: "ACTIVE", label: "Aktif" },
                { value: "VOIDED", label: "Dibatalkan" },
              ]}
            />

          <CustomSelect
              id="transaction-account-filter"
              label="Akun"
              value={filters.accountId}
              onChange={(value) => updateFilter("accountId", value)}
              disabled={isLoadingOptions}
              options={[
                { value: "", label: "Semua akun" },
                ...accounts.map((account) => ({
                  value: account.id,
                  label: account.name,
                  description: account.type,
                })),
              ]}
            />

          <CustomSelect
              id="transaction-category-filter"
              label="Kategori"
              value={filters.categoryId}
              onChange={(value) => updateFilter("categoryId", value)}
              disabled={isLoadingOptions || filters.type === "TRANSFER"}
              options={[
                { value: "", label: "Semua kategori" },
                ...categories
                .filter(
                  (category) =>
                    category.isActive &&
                    !category.deletedAt &&
                    !hasActiveCategoryChildren(category) &&
                    (!filters.type ||
                      filters.type === "TRANSFER" ||
                      category.type === filters.type),
                )
                .map((category) => ({
                    value: category.id,
                    label: category.name,
                  })),
              ]}
            />

          <div className="flex min-w-0 flex-col gap-[7px]">
            <label className="text-xs font-medium text-[#d2dfeb]" htmlFor="transaction-start-date">Dari tanggal</label>
            <DateTimePicker
              id="transaction-start-date"
              type="date"
              ariaLabel="Tanggal mulai transaksi"
              placeholder="Pilih tanggal"
              value={filters.startDate}
              max={filters.endDate || undefined}
              onChange={(value) => updateFilter("startDate", value)}
              className="w-full"
            />
          </div>

          <div className="flex min-w-0 flex-col gap-[7px]">
            <label className="text-xs font-medium text-[#d2dfeb]" htmlFor="transaction-end-date">Sampai tanggal</label>
            <DateTimePicker
              id="transaction-end-date"
              type="date"
              ariaLabel="Tanggal akhir transaksi"
              placeholder="Pilih tanggal"
              value={filters.endDate}
              min={filters.startDate || undefined}
              onChange={(value) => updateFilter("endDate", value)}
              className="w-full"
            />
          </div>

          <div className="col-span-full flex flex-wrap items-end gap-[9px]">
            <button type="submit" className="inline-flex min-h-8 items-center justify-center gap-[6px] rounded-md border border-[#baff29] bg-[#baff29] px-[10px] text-[11px] font-semibold text-[#002a54] transition-[background,border-color,transform] hover:bg-[#d0ff68] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[rgb(186_255_41_/_45%)] focus-visible:outline-offset-2">
              Terapkan filter
            </button>
            <button
              type="button"
              className="inline-flex min-h-8 items-center justify-center gap-[6px] rounded-md border border-[#293440] bg-[#11161d] px-[10px] text-[11px] font-semibold text-[#d3dee7] transition-[background,border-color,transform] hover:border-[#66829b] hover:bg-[#1d2732] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[rgb(186_255_41_/_45%)] focus-visible:outline-offset-2"
              onClick={handleResetFilters}
            >
              Reset
            </button>
          </div>
        </form>

        {optionsError && (
          <div className="mx-[22px] mt-[18px] flex items-center justify-between gap-[14px] rounded-[10px] border border-[#6b5b32] bg-[#292312] px-[15px] py-[13px] text-xs leading-[1.6] text-[#f0d998] max-[760px]:mx-[17px]" role="alert">
            <span className="min-w-0">{optionsError}</span>
            <button className="shrink-0 cursor-pointer border-0 bg-transparent py-[5px] text-xs font-semibold text-[#f0d998]" type="button" onClick={() => void loadOptions()}>
              Muat ulang opsi
            </button>
          </div>
        )}

        {error && (
          <div className="mx-[22px] mt-[18px] flex items-center justify-between gap-[14px] rounded-[10px] border border-[#6b3438] bg-[#2b171a] px-[15px] py-[13px] text-xs leading-[1.6] text-[#ffb4b4] max-[760px]:mx-[17px]" role="alert">
            <div className="min-w-0">
              <strong className="block text-xs font-semibold">Transaksi belum dapat ditampilkan</strong>
              <p className="mt-[5px] mb-0 text-xs leading-[1.6] text-[#e89898] [overflow-wrap:anywhere]">{error}</p>
            </div>
            <button
              type="button"
              className="inline-flex min-h-8 shrink-0 items-center justify-center gap-[6px] rounded-md border border-[#6b3438] bg-[#11161d] px-[10px] text-[11px] font-semibold text-[#ffb4b4] transition-[background,border-color,transform] hover:bg-[#1d2732] focus-visible:outline-2 focus-visible:outline-[rgb(186_255_41_/_45%)] focus-visible:outline-offset-2"
              onClick={handleRetry}
            >
              Coba lagi
            </button>
          </div>
        )}

        <div className="flex items-center justify-between gap-[14px] px-[22px] pt-[18px] pb-[13px] text-xs leading-[1.5] text-[#b2c5d6] max-[760px]:px-[17px]">
          <span>
            {isLoading
              ? "Memuat transaksi…"
              : meta.total === 0
                ? "Belum ada transaksi yang cocok"
                : `Menampilkan ${firstItem}–${lastItem} dari ${meta.total.toLocaleString("id-ID")} transaksi`}
          </span>
          <span className="whitespace-nowrap text-[11px] text-[#91a0ad]">Waktu Asia/Jakarta</span>
        </div>

        <div className="w-full overflow-x-auto overscroll-x-contain">
          <table className="w-full min-w-[900px] border-collapse text-left">
            <thead>
              <tr>
                <th className="border-y border-[#293440] bg-[#11161d] px-[15px] py-3 text-[11px] font-medium whitespace-nowrap text-[#b2c5d6] first:pl-[22px]" scope="col">Transaksi</th>
                <th className="border-y border-[#293440] bg-[#11161d] px-[15px] py-3 text-[11px] font-medium whitespace-nowrap text-[#b2c5d6]" scope="col">Akun / kategori</th>
                <th className="border-y border-[#293440] bg-[#11161d] px-[15px] py-3 text-[11px] font-medium whitespace-nowrap text-[#b2c5d6]" scope="col">Tanggal</th>
                <th className="border-y border-[#293440] bg-[#11161d] px-[15px] py-3 text-[11px] font-medium whitespace-nowrap text-[#b2c5d6]" scope="col">Sumber</th>
                <th className="border-y border-[#293440] bg-[#11161d] px-[15px] py-3 text-[11px] font-medium whitespace-nowrap text-[#b2c5d6]" scope="col">Status</th>
                <th className="border-y border-[#293440] bg-[#11161d] px-[15px] py-3 text-right text-[11px] font-medium whitespace-nowrap text-[#b2c5d6]" scope="col">
                  Jumlah
                </th>
                <th className="border-y border-[#293440] bg-[#11161d] px-[15px] py-3 pr-[22px] text-center text-[11px] font-medium whitespace-nowrap text-[#b2c5d6]" scope="col">
                  Aksi
                </th>
              </tr>
            </thead>

            <tbody>
              {isLoading &&
                Array.from({ length: 5 }, (_, index) => (
                  <tr
                    key={`loading-${index}`}
                    className="border-b border-[#293440]"
                  >
                    <td className="px-[15px] py-[15px]" colSpan={7}>
                      <span className="block h-[17px] w-full animate-pulse rounded-md bg-[#1d2732] motion-reduce:animate-none" />
                    </td>
                  </tr>
                ))}

              {!isLoading &&
                !error &&
                transactions.map((transaction) => {
                  const category = transaction.categoryId
                    ? categoriesById.get(transaction.categoryId)
                    : undefined;

                  const CategoryIcon = category
                    ? (CATEGORY_ICON_MAP[category.icon ?? ""] ??
                      CATEGORY_ICON_MAP.Tag)
                    : null;

                  const categoryColor =
                    category?.color && /^#[0-9A-Fa-f]{6}$/.test(category.color)
                      ? category.color
                      : undefined;

                  return (
                    <tr  className="hover:bg-[#1d2732]" key={transaction.id}>
                      <td className="border-b border-[#293440] px-[15px] py-[14px] pl-[22px] align-middle text-xs text-[#d3dee7]">
                        <div className="flex min-w-[170px] items-center gap-[10px]">
                          <span
                            className={`grid h-[35px] w-[35px] shrink-0 place-items-center rounded-[11px] text-base font-semibold ${
                              transaction.type === "INCOME"
                                ? "border border-[rgb(186_255_41_/_20%)] bg-[rgb(186_255_41_/_9%)] text-[#baff29]"
                                : transaction.type === "EXPENSE"
                                  ? "border border-[#6b3438] bg-[#2b171a] text-[#ff9292]"
                                  : "border border-[#3b4670] bg-[#1a2037] text-[#a5b8ff]"
                            }`}
                            style={
                              categoryColor
                                ? { color: categoryColor }
                                : undefined
                            }
                            title={
                              category
                                ? `Kategori: ${category.name}`
                                : getTypeLabel(transaction.type)
                            }
                            aria-label={
                              category
                                ? `Ikon kategori ${category.name}`
                                : undefined
                            }
                            aria-hidden={category ? undefined : true}
                          >
                            {CategoryIcon ? (
                              <CategoryIcon size={17} strokeWidth={1.9} />
                            ) : transaction.type === "INCOME" ? (
                              "↗"
                            ) : transaction.type === "EXPENSE" ? (
                              "↘"
                            ) : (
                              "⇄"
                            )}
                          </span>

                          <div className="flex min-w-0 flex-col gap-[5px]">
                            <strong className="max-w-[230px] overflow-hidden text-ellipsis whitespace-nowrap text-xs font-medium text-[#fffffa]">
                              {transaction.description?.trim() ||
                                getTypeLabel(transaction.type)}
                            </strong>
                            <span className="max-w-[230px] overflow-hidden text-ellipsis whitespace-nowrap text-[11px] font-normal text-[#b2c5d6]">{getTypeLabel(transaction.type)}</span>
                          </div>
                        </div>
                      </td>

                      <td className="border-b border-[#293440] px-[15px] py-[14px] align-middle text-xs text-[#d3dee7]">
                        <div className="flex min-w-0 flex-col gap-[5px]">
                          <strong className="max-w-[230px] overflow-hidden text-ellipsis whitespace-nowrap text-xs font-medium text-[#fffffa]">
                            {accountNames.get(transaction.accountId) ||
                              "Akun tidak ditemukan"}
                          </strong>
                          <span className="max-w-[230px] overflow-hidden text-ellipsis whitespace-nowrap text-[11px] font-normal text-[#b2c5d6]">
                            {transaction.categoryId
                              ? category?.name || "Kategori tidak ditemukan"
                              : transaction.type === "TRANSFER"
                                ? "Transfer antar akun"
                                : "Tanpa kategori"}
                          </span>
                        </div>
                      </td>

                      <td className="border-b border-[#293440] px-[15px] py-[14px] align-middle text-xs text-[#d3dee7]">
                        <span className="block whitespace-nowrap text-xs font-normal text-[#d3dee7]">
                          {formatDate(transaction.transactionDate)}
                        </span>
                        <span className="mt-[5px] block whitespace-nowrap text-[11px] font-normal text-[#91a0ad]">
                          {formatDateTime(transaction.transactionDate)}
                        </span>
                      </td>

                      <td className="border-b border-[#293440] px-[15px] py-[14px] align-middle text-xs text-[#d3dee7]">
                        <span className="inline-flex items-center whitespace-nowrap rounded-[7px] border border-[#293440] bg-[#0b1016] px-2 py-[5px] text-[10px] font-medium text-[#d2dfeb]">
                          {transaction.source}
                        </span>
                      </td>

                      <td className="border-b border-[#293440] px-[15px] py-[14px] align-middle text-xs text-[#d3dee7]">
                        <span
                          className={`inline-flex items-center gap-[6px] whitespace-nowrap rounded-[7px] px-2 py-[6px] text-[11px] font-medium ${
                            transaction.status === "ACTIVE"
                              ? "bg-[rgb(186_255_41_/_9%)] text-[#baff29]"
                              : "bg-[#2b171a] text-[#ff9292]"
                          }`}
                        >
                          <span className="h-[6px] w-[6px] shrink-0 rounded-full bg-current" />
                          {transaction.status === "ACTIVE"
                            ? "Aktif"
                            : transaction.status === "VOIDED"
                              ? "Dibatalkan"
                              : transaction.status}
                        </span>
                      </td>

                      <td className="border-b border-[#293440] px-[15px] py-[14px] text-right align-middle text-xs text-[#d3dee7]">
                        <strong
                          className={`text-xs font-semibold tracking-[-0.1px] ${getTransactionAmountClass(transaction.type)}`}
                        >
                          {getTransactionAmountPrefix(transaction.type)}
                          {formatCurrency(
                            transaction.amount,
                            transaction.currency,
                          )}
                        </strong>
                      </td>

                      <td className="border-b border-[#293440] px-[15px] py-[14px] pr-[22px] text-center align-middle text-xs text-[#d3dee7]">
                        <Link
                          to={`/transactions/${encodeURIComponent(transaction.id)}`}
                          className="inline-flex min-h-[33px] items-center justify-center gap-[6px] whitespace-nowrap rounded-lg border border-[rgb(186_255_41_/_28%)] bg-[rgb(186_255_41_/_8%)] px-[10px] py-[7px] text-[11px] font-medium text-[#baff29] no-underline transition-[background,border-color,color] hover:border-[rgb(186_255_41_/_50%)] hover:bg-[rgb(186_255_41_/_14%)] focus-visible:outline-2 focus-visible:outline-[rgb(186_255_41_/_45%)] focus-visible:outline-offset-[3px]"
                          aria-label={`Lihat detail transaksi ${
                            transaction.description?.trim() ||
                            getTypeLabel(transaction.type)
                          }`}
                          title="Lihat detail transaksi"
                        >
                          Lihat detail <span aria-hidden="true">→</span>
                        </Link>
                      </td>
                    </tr>
                  );
                })}

              {!isLoading && !error && transactions.length === 0 && (
                <tr>
                  <td className="border-b-0 px-[15px] py-0" colSpan={7}>
                    <div className="flex min-h-[230px] flex-col items-center justify-center px-[22px] py-8 text-center">
                      <span
                        className="mb-[14px] grid h-[52px] w-[52px] place-items-center rounded-2xl border border-[#293440] bg-[#0b1016] text-[25px] text-[#baff29]"
                        aria-hidden="true"
                      >
                        ↕
                      </span>
                      <strong className="text-sm font-medium text-[#fffffa]">Belum ada transaksi</strong>
                      <p className="mt-2 mb-0 max-w-[370px] text-xs leading-[1.7] text-[#b2c5d6]">
                        Coba ubah filter atau rentang tanggal untuk melihat
                        aktivitas keuangan lainnya.
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between gap-[15px] border-t border-[#293440] px-[22px] py-[17px] text-xs text-[#b2c5d6] max-[760px]:flex-col max-[760px]:items-start max-[760px]:px-[17px]">
          <span className="text-xs">
            Halaman {meta.totalPages === 0 ? 0 : meta.page} dari{" "}
            {meta.totalPages}
          </span>

          <div className="flex flex-wrap justify-end gap-2 max-[760px]:w-full">
            <button
              type="button"
              className="inline-flex min-h-8 items-center justify-center gap-[6px] rounded-md border border-[#293440] bg-[#11161d] px-[10px] text-[11px] font-semibold text-[#d3dee7] transition-[background,border-color,transform] hover:border-[#66829b] hover:bg-[#1d2732] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[rgb(186_255_41_/_45%)] focus-visible:outline-offset-2 max-[760px]:flex-1"
              disabled={isLoading || page <= 1}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
            >
              ← Sebelumnya
            </button>
            <button
              type="button"
              className="inline-flex min-h-8 items-center justify-center gap-[6px] rounded-md border border-[#293440] bg-[#11161d] px-[10px] text-[11px] font-semibold text-[#d3dee7] transition-[background,border-color,transform] hover:border-[#66829b] hover:bg-[#1d2732] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[rgb(186_255_41_/_45%)] focus-visible:outline-offset-2 max-[760px]:flex-1"
              disabled={
                isLoading || meta.totalPages === 0 || page >= meta.totalPages
              }
              onClick={() =>
                setPage((current) => Math.min(meta.totalPages, current + 1))
              }
            >
              Berikutnya →
            </button>
          </div>
        </div>
      </section>
    </section>
  );
}
