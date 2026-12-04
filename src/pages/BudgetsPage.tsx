import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import {
  AlertTriangle,
  CalendarDays,
  CircleCheck,
  Clock3,
  RefreshCw,
  Search,
  Wallet,
  Plus,
  Pencil,
  Archive,
  X,
} from "lucide-react";

import { ApiRequestError, apiClient } from "../lib/api-client";
import { AnimatedNumberValue } from "../components/ui/AnimatedNumberValue";
import { CustomSelect } from "../components/ui/CustomSelect";
import {
  BudgetFormModal,
  type BudgetFormValues,
} from "./budgets/BudgetFormModal";
import { BudgetAlertsPanel } from "./budgets/BudgetAlertsPanel";

gsap.registerPlugin(useGSAP);

type BudgetStatus = "ACTIVE" | "PAUSED" | "COMPLETED";
type BudgetPeriod = "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY" | "CUSTOM";
type BudgetScopeType =
  | "ALL_EXPENSES"
  | "CATEGORY"
  | "CATEGORY_GROUP"
  | "CUSTOM";
type PerformanceStatus = "ON_TRACK" | "NEAR_LIMIT" | "OVER_BUDGET";

interface BudgetCategory {
  id: string;
  name: string;
}

interface BudgetAllocation {
  periodStart: string;
  amount: string | number;
}

interface BudgetCategoryScope {
  categoryId: string;
  category?: BudgetCategory;
}

interface Budget {
  id: string;
  name: string;
  amount: string | number;
  period: BudgetPeriod;
  startDate: string;
  endDate: string | null;
  status: BudgetStatus;
  categoryId?: string | null;
  category?: BudgetCategory | null;
  scopeType?: BudgetScopeType;
  scopeCategoryId?: string | null;
  scopeCategory?: BudgetCategory | null;
  categoryScopes?: BudgetCategoryScope[];
  allocations?: BudgetAllocation[];
  createdAt?: string;
}

interface BudgetPerformance {
  budgetId: string;
  budgetName: string;
  categoryId: string | null;
  categoryName: string | null;
  budgetAmount: string | number;
  actualAmount: string | number;
  remainingAmount: string | number;
  usagePercentage: string | number;
  transactionCount: number;
  status: PerformanceStatus;
}

interface BudgetPerformanceResponse {
  budgets?: BudgetPerformance[];
  items?: BudgetPerformance[];
  data?:
    | BudgetPerformance[]
    | {
        budgets?: BudgetPerformance[];
        items?: BudgetPerformance[];
      };
}

type StatusFilter = "ALL" | BudgetStatus;

const PERIOD_LABELS: Record<BudgetPeriod, string> = {
  DAILY: "Harian",
  WEEKLY: "Mingguan",
  MONTHLY: "Bulanan",
  YEARLY: "Tahunan",
  CUSTOM: "Periode khusus",
};

const STATUS_LABELS: Record<BudgetStatus, string> = {
  ACTIVE: "Aktif",
  PAUSED: "Dijeda",
  COMPLETED: "Selesai",
};

const currencyFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeZone: "Asia/Jakarta",
});

function toAmount(value: string | number | null | undefined): number {
  const amount = Number(value ?? 0);
  return Number.isFinite(amount) ? amount : 0;
}

function formatCurrency(value: string | number): string {
  return currencyFormatter.format(toAmount(value));
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "Tanpa tanggal akhir";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "Tanggal tidak tersedia"
    : dateFormatter.format(date);
}

function getCurrentMonthStart(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(new Date());
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;

  if (!year || !month) {
    throw new Error("Tanggal bulan berjalan tidak dapat ditentukan.");
  }

  return `${year}-${month}-01`;
}

function getMonthEnd(monthStart: string): string {
  const [year, month] = monthStart.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

function getAllocationForMonth(
  budget: Budget,
  monthStart: string,
): BudgetAllocation | undefined {
  return budget.allocations?.find(
    (allocation) => allocation.periodStart.slice(0, 10) === monthStart,
  );
}

function canEditAllocationForMonth(budget: Budget, monthStart: string): boolean {
  const budgetStartMonth = `${budget.startDate.slice(0, 7)}-01`;
  const budgetEndMonth = budget.endDate
    ? `${budget.endDate.slice(0, 7)}-01`
    : null;

  return (
    budgetStartMonth <= monthStart &&
    (!budgetEndMonth || budgetEndMonth >= monthStart)
  );
}

function getBudgetScopeLabel(budget: Budget): string {
  const scopeType =
    budget.scopeType ?? (budget.categoryId ? "CATEGORY" : "ALL_EXPENSES");

  if (scopeType === "CATEGORY") {
    return budget.scopeCategory?.name ?? budget.category?.name ?? "Kategori";
  }

  if (scopeType === "CATEGORY_GROUP") {
    return `${budget.scopeCategory?.name ?? "Kelompok kategori"} · termasuk subkategori`;
  }

  if (scopeType === "CUSTOM") {
    return `${budget.categoryScopes?.length ?? 0} kategori pilihan`;
  }

  return "Semua kategori";
}

function getUsage(value: string | number): number {
  return Math.max(0, toAmount(value));
}

function getPerformanceStatusLabel(status: PerformanceStatus): string {
  switch (status) {
    case "NEAR_LIMIT":
      return "Mendekati batas";
    case "OVER_BUDGET":
      return "Melebihi anggaran";
    default:
      return "Dalam batas";
  }
}

const PERFORMANCE_STYLES: Record<
  PerformanceStatus,
  { fill: string; note: string }
> = {
  ON_TRACK: {
    fill: "bg-[#7dd5a2]",
    note: "text-[#a6e2bf]",
  },
  NEAR_LIMIT: {
    fill: "bg-[#f3c66b]",
    note: "text-[#f3c66b]",
  },
  OVER_BUDGET: {
    fill: "bg-[#ff9292]",
    note: "text-[#ffb4b4]",
  },
};

const BUDGET_STATUS_STYLES: Record<BudgetStatus, string> = {
  ACTIVE: "border-[#315d49] bg-[#11281d] text-[#a6e2bf]",
  PAUSED: "border-[#755b2f] bg-[#2b2417] text-[#f3c66b]",
  COMPLETED: "border-[#3c4651] bg-[#171e27] text-[#9bb2c4]",
};

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 0) {
      return "Tidak dapat terhubung ke backend. Periksa koneksi API kamu.";
    }

    if (error.status === 401) {
      return "Sesi akun berakhir. Silakan masuk kembali.";
    }

    return error.message || "Terjadi kesalahan saat mengambil data anggaran.";
  }

  if (error instanceof Error) return error.message;

  return "Terjadi kesalahan yang tidak diketahui.";
}

function isStatusFilter(value: string): value is StatusFilter {
  return (
    value === "ALL" ||
    value === "ACTIVE" ||
    value === "PAUSED" ||
    value === "COMPLETED"
  );
}

function parseBudgets(response: unknown): Budget[] {
  if (Array.isArray(response)) return response as Budget[];

  if (typeof response === "object" && response !== null) {
    const record = response as Record<string, unknown>;

    if (Array.isArray(record["data"])) {
      return record["data"] as Budget[];
    }

    if (Array.isArray(record["budgets"])) {
      return record["budgets"] as Budget[];
    }
  }

  throw new Error("Format respons daftar anggaran tidak sesuai kontrak API.");
}

function parsePerformance(response: unknown): BudgetPerformance[] {
  if (Array.isArray(response)) return response as BudgetPerformance[];

  if (typeof response !== "object" || response === null) {
    throw new Error("Format respons performa anggaran tidak valid.");
  }

  const record = response as BudgetPerformanceResponse;
  const data = record.data;

  if (Array.isArray(data)) return data;
  if (data && !Array.isArray(data)) {
    if (Array.isArray(data.budgets)) return data.budgets;
    if (Array.isArray(data.items)) return data.items;
  }

  if (Array.isArray(record.budgets)) return record.budgets;
  if (Array.isArray(record.items)) return record.items;

  throw new Error("Data performa anggaran tidak ditemukan dalam respons API.");
}

export function BudgetsPage() {
  const pageRef = useRef<HTMLElement | null>(null);
  const hasPlayedEntranceRef = useRef(false);
  const currentMonthStart = getCurrentMonthStart();
  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [performance, setPerformance] = useState<BudgetPerformance[]>([]);

  const [isBudgetFormOpen, setIsBudgetFormOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<BudgetFormValues | null>(
    null,
  );

  const [budgetToArchive, setBudgetToArchive] = useState<Budget | null>(null);
  const [isArchiving, setIsArchiving] = useState(false);
  const [archiveError, setArchiveError] = useState("");

  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [pageError, setPageError] = useState("");
  const [performanceError, setPerformanceError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [reloadKey, setReloadKey] = useState(0);

  const loadBudgets = useCallback(async () => {
    setPageError("");
    setPerformanceError("");
    setIsRefreshing(true);

    try {
      const monthStart = getCurrentMonthStart();
      const budgetParams = new URLSearchParams({ month: monthStart });
      const performanceParams = new URLSearchParams({
        startDate: monthStart,
        endDate: getMonthEnd(monthStart),
      });
      const [budgetResult, performanceResult] = await Promise.allSettled([
        apiClient.get<unknown>(`/budgets?${budgetParams.toString()}`),
        apiClient.get<unknown>(
          `/dashboard/budgets/performance?${performanceParams.toString()}`,
        ),
      ]);

      if (budgetResult.status === "fulfilled") {
        try {
          const items = parseBudgets(budgetResult.value).filter(
            (item) =>
              typeof item.id === "string" &&
              typeof item.name === "string" &&
              typeof item.amount !== "undefined",
          );

          setBudgets(items);
        } catch (error) {
          setPageError(getErrorMessage(error));
        }
      } else {
        setPageError(getErrorMessage(budgetResult.reason));
      }

      if (performanceResult.status === "fulfilled") {
        try {
          setPerformance(parsePerformance(performanceResult.value));
        } catch (error) {
          setPerformance([]);
          setPerformanceError(getErrorMessage(error));
        }
      } else {
        setPerformance([]);
        setPerformanceError(getErrorMessage(performanceResult.reason));
      }
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadBudgets();
  }, [loadBudgets, reloadKey]);

  useGSAP(
    () => {
      if (isLoading || hasPlayedEntranceRef.current) return;

      hasPlayedEntranceRef.current = true;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      gsap.fromTo(
        "[data-budget-entrance]",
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

  useGSAP(
    () => {
      if (!budgetToArchive) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      const backdrop = pageRef.current?.querySelector<HTMLElement>(
        "[data-budget-archive-backdrop]",
      );
      const dialog = pageRef.current?.querySelector<HTMLElement>(
        "[data-budget-archive-dialog]",
      );

      if (!backdrop || !dialog) return;

      gsap.fromTo(
        backdrop,
        { autoAlpha: 0 },
        { autoAlpha: 1, duration: 0.18, ease: "power2.out" },
      );
      gsap.fromTo(
        dialog,
        { autoAlpha: 0, y: 12, scale: 0.985 },
        {
          autoAlpha: 1,
          y: 0,
          scale: 1,
          duration: 0.24,
          ease: "power2.out",
          clearProps: "opacity,visibility,transform",
        },
      );
    },
    {
      scope: pageRef,
      dependencies: [budgetToArchive],
      revertOnUpdate: true,
    },
  );

  const performanceByBudgetId = useMemo(
    () => new Map(performance.map((item) => [item.budgetId, item])),
    [performance],
  );

  const filteredBudgets = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("id-ID");

    return budgets.filter((budget) => {
      const categoryName = budget.category?.name ?? "";
      const scopeName = getBudgetScopeLabel(budget);

      const matchesSearch =
        !query ||
        budget.name.toLocaleLowerCase("id-ID").includes(query) ||
        categoryName.toLocaleLowerCase("id-ID").includes(query) ||
        scopeName.toLocaleLowerCase("id-ID").includes(query);

      const matchesStatus =
        statusFilter === "ALL" || budget.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [budgets, search, statusFilter]);

  const activeCount = budgets.filter(
    (budget) => budget.status === "ACTIVE",
  ).length;

  const pausedCount = budgets.filter(
    (budget) => budget.status === "PAUSED",
  ).length;

  const completedCount = budgets.filter(
    (budget) => budget.status === "COMPLETED",
  ).length;

  const totalBudget = budgets
    .filter((budget) => budget.status === "ACTIVE")
    .reduce(
      (sum, budget) =>
        sum +
        toAmount(getAllocationForMonth(budget, currentMonthStart)?.amount),
      0,
    );

  const totalSpent = performance.reduce(
    (sum, item) => sum + toAmount(item.actualAmount),
    0,
  );

  const totalRemaining = performance.reduce(
    (sum, item) => sum + toAmount(item.remainingAmount),
    0,
  );

  const openCreateForm = () => {
    setEditingBudget(null);
    setIsBudgetFormOpen(true);
  };

  const openEditForm = (budget: Budget) => {
    const allocation = getAllocationForMonth(budget, currentMonthStart);
    const allocationEditable = canEditAllocationForMonth(
      budget,
      currentMonthStart,
    );
    setEditingBudget({
      id: budget.id,
      name: budget.name,
      amount:
        allocationEditable && allocation ? String(allocation.amount) : "",
      allocationAmount:
        allocationEditable && allocation ? String(allocation.amount) : null,
      allocationPeriodStart: currentMonthStart,
      allocationEditable,
      period: budget.period,
      startDate: budget.startDate,
      endDate: budget.endDate ?? null,
      categoryId: budget.categoryId ?? budget.category?.id ?? null,
      scopeType:
        budget.scopeType ??
        (budget.categoryId ? "CATEGORY" : "ALL_EXPENSES"),
      scopeCategoryId:
        budget.scopeCategoryId ??
        budget.scopeCategory?.id ??
        budget.categoryId ??
        budget.category?.id ??
        null,
      categoryIds: budget.categoryScopes?.map((scope) => scope.categoryId) ?? [],
      status: budget.status,
      category: budget.category ?? null,
    });

    setIsBudgetFormOpen(true);
  };

  const closeBudgetForm = () => {
    setIsBudgetFormOpen(false);
    setEditingBudget(null);
  };

  const handleBudgetSaved = async () => {
    closeBudgetForm();
    await loadBudgets();
  };

  const openArchiveConfirmation = (budget: Budget) => {
    setArchiveError("");
    setBudgetToArchive(budget);
  };

  const closeArchiveConfirmation = () => {
    if (isArchiving) return;

    setBudgetToArchive(null);
    setArchiveError("");
  };

  const handleArchiveBudget = async () => {
    if (!budgetToArchive || isArchiving) return;

    setIsArchiving(true);
    setArchiveError("");

    try {
      await apiClient.delete(
        `/budgets/${encodeURIComponent(budgetToArchive.id)}`,
      );

      setBudgetToArchive(null);
      setArchiveError("");
      await loadBudgets();
    } catch (error: unknown) {
      setArchiveError(getErrorMessage(error));
    } finally {
      setIsArchiving(false);
    }
  };

  return (
    <main
      ref={pageRef}
      className="grid w-full min-w-0 content-start gap-6 text-[13px] leading-[1.5] text-[#fffffa] max-[600px]:gap-[18px]"
    >
      {pageError && (
        <section
          className="flex items-start gap-3 rounded-xl border border-[#6b3438] bg-[#2b171a] p-[14px_16px] text-[#ffb4b4]"
          role="alert"
        >
          <AlertTriangle className="mt-0.5 shrink-0" size={19} aria-hidden="true" />
          <div>
            <strong className="block text-xs font-semibold">
              Anggaran gagal dimuat
            </strong>
            <p className="mt-1 mb-0 text-xs leading-[1.6]">{pageError}</p>
            <button
              type="button"
              className="mt-2 text-xs font-semibold underline underline-offset-2 hover:text-[#fffffa] focus-visible:outline-2 focus-visible:outline-[#ff9292] focus-visible:outline-offset-2"
              onClick={() => setReloadKey((value) => value + 1)}
            >
              Coba lagi
            </button>
          </div>
        </section>
      )}

      {!pageError && performanceError && (
        <section
          className="flex items-start gap-3 rounded-xl border border-[#755b2f] bg-[#2b2417] p-[14px_16px] text-[#f3c66b]"
          role="status"
        >
          <AlertTriangle className="mt-0.5 shrink-0" size={19} aria-hidden="true" />
          <div>
            <strong className="block text-xs font-semibold">
              Data penggunaan belum tersedia
            </strong>
            <p className="mt-1 mb-0 text-xs leading-[1.6] text-[#d9c79d]">
              Daftar anggaran tetap tersedia, tetapi ringkasan pemakaian belum
              bisa ditampilkan. {performanceError}
            </p>
          </div>
        </section>
      )}

      <section
        className="grid grid-cols-4 gap-[15px] max-[1000px]:grid-cols-2 max-[650px]:gap-[10px] max-[390px]:grid-cols-1"
        aria-label="Ringkasan anggaran"
      >
        <article
          data-budget-entrance
          className="grid min-w-0 gap-[10px] rounded-[15px] border border-[#293440] bg-[#11161d] p-5 shadow-[0_12px_30px_rgb(0_0_0_/_16%)] max-[650px]:gap-2 max-[650px]:p-4"
        >
          <span className="grid size-[38px] place-items-center rounded-[11px] bg-[rgb(186_255_41_/_10%)] text-[#baff29]">
            <Wallet size={20} aria-hidden="true" />
          </span>
          <span className="text-[11px] leading-[1.5] text-[#9bb2c4]">
            Total alokasi budget bulan ini
          </span>
          <strong className="max-w-full [overflow-wrap:anywhere] text-[clamp(15px,1.5vw,20px)] font-semibold tracking-[-0.035em] text-[#fffffa]">
            <AnimatedNumberValue value={totalBudget} format={formatCurrency} />
          </strong>
          <small className="text-[10px] text-[#91a9bc]">
            {activeCount} anggaran aktif
          </small>
        </article>

        <article
          data-budget-entrance
          className="grid min-w-0 gap-[10px] rounded-[15px] border border-[#293440] bg-[#11161d] p-5 shadow-[0_12px_30px_rgb(0_0_0_/_16%)] max-[650px]:gap-2 max-[650px]:p-4"
        >
          <span className="grid size-[38px] place-items-center rounded-[11px] bg-[#171e27] text-[#a8c8ed]">
            <CalendarDays size={20} aria-hidden="true" />
          </span>
          <span className="text-[11px] leading-[1.5] text-[#9bb2c4]">
            Total penggunaan terukur
          </span>
          <strong className="max-w-full [overflow-wrap:anywhere] text-[clamp(15px,1.5vw,20px)] font-semibold tracking-[-0.035em] text-[#fffffa]">
            <AnimatedNumberValue value={totalSpent} format={formatCurrency} />
          </strong>
          <small className="text-[10px] text-[#91a9bc]">
            Berdasarkan data performa backend
          </small>
        </article>

        <article
          data-budget-entrance
          className="grid min-w-0 gap-[10px] rounded-[15px] border border-[#293440] bg-[#11161d] p-5 shadow-[0_12px_30px_rgb(0_0_0_/_16%)] max-[650px]:gap-2 max-[650px]:p-4"
        >
          <span className="grid size-[38px] place-items-center rounded-[11px] bg-[rgb(186_255_41_/_10%)] text-[#baff29]">
            <CircleCheck size={20} aria-hidden="true" />
          </span>
          <span className="text-[11px] leading-[1.5] text-[#9bb2c4]">
            Total sisa terukur
          </span>
          <strong className="max-w-full [overflow-wrap:anywhere] text-[clamp(15px,1.5vw,20px)] font-semibold tracking-[-0.035em] text-[#fffffa]">
            <AnimatedNumberValue
              value={totalRemaining}
              format={formatCurrency}
            />
          </strong>
          <small className="text-[10px] text-[#91a9bc]">
            Dari data performa anggaran
          </small>
        </article>

        <article
          data-budget-entrance
          className="grid min-w-0 gap-[10px] rounded-[15px] border border-[#293440] bg-[#11161d] p-5 shadow-[0_12px_30px_rgb(0_0_0_/_16%)] max-[650px]:gap-2 max-[650px]:p-4"
        >
          <span className="grid size-[38px] place-items-center rounded-[11px] bg-[#2b2417] text-[#f3c66b]">
            <Clock3 size={20} aria-hidden="true" />
          </span>
          <span className="text-[11px] leading-[1.5] text-[#9bb2c4]">
            Anggaran nonaktif sementara
          </span>
          <strong className="text-[clamp(18px,2vw,24px)] font-semibold tracking-[-0.035em] text-[#fffffa]">
            <AnimatedNumberValue
              value={pausedCount}
              format={(value) => Math.round(value).toLocaleString("id-ID")}
            />
          </strong>
          <small className="text-[10px] text-[#91a9bc]">
            {completedCount} anggaran selesai
          </small>
        </article>
      </section>

      <section
        data-budget-entrance
        className="min-w-0 overflow-hidden rounded-[15px] border border-[#293440] bg-[#11161d] shadow-[0_12px_30px_rgb(0_0_0_/_16%)]"
      >
        <div className="flex items-center justify-between gap-5 border-b border-[#293440] px-[22px] py-[21px] max-[650px]:items-start max-[650px]:flex-col max-[650px]:gap-[13px] max-[650px]:px-[14px] max-[650px]:py-[17px]">
          <div>
            <h2 className="m-0 mb-[5px] text-[15px] font-bold leading-[1.4] tracking-[-0.025em] text-[#fffffa]">
              Daftar anggaran
            </h2>
            <p className="m-0 text-[13px] leading-[1.7] text-[#9bb2c4]">
              {filteredBudgets.length} dari {budgets.length} anggaran
            </p>
          </div>

          <div className="flex min-w-0 shrink-0 items-center justify-end gap-[9px] max-[650px]:w-full max-[650px]:[&>button]:flex-1 max-[380px]:gap-[7px]">
            <button
              type="button"
              className="inline-flex h-8 min-h-8 items-center justify-center gap-1.5 rounded-[9px] border border-[#293440] bg-[#171e27] px-[10px] text-[11px] font-semibold text-[#b0c1d0] transition-[background,border-color,transform] hover:border-[#526579] hover:bg-[#1d2732] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2 max-[650px]:h-10 max-[650px]:min-h-10 max-[650px]:rounded-[10px] max-[380px]:gap-[5px] max-[380px]:px-[9px] max-[380px]:text-[11px]"
              onClick={() => setReloadKey((value) => value + 1)}
              disabled={isRefreshing}
              aria-label="Segarkan daftar anggaran"
            >
              <RefreshCw
                size={15}
                strokeWidth={1.8}
                className={
                  isRefreshing
                    ? "animate-spin motion-reduce:animate-none"
                    : ""
                }
                aria-hidden="true"
              />
              {isRefreshing ? "Memuat..." : "Segarkan"}
            </button>

            <button
              type="button"
              className="inline-flex h-8 min-h-8 items-center justify-center gap-1.5 rounded-[9px] border border-[#baff29] bg-[#baff29] px-[10px] text-[11px] font-semibold text-[#002a54] shadow-[0_2px_10px_rgb(186_255_41_/_14%)] transition-[background,border-color,transform] hover:border-[#d0ff68] hover:bg-[#d0ff68] active:translate-y-px focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2 max-[650px]:h-10 max-[650px]:min-h-10 max-[650px]:rounded-[10px] max-[380px]:gap-[5px] max-[380px]:px-[9px] max-[380px]:text-[11px]"
              onClick={openCreateForm}
            >
              <Plus size={16} strokeWidth={2} aria-hidden="true" />
              Buat budget
            </button>
          </div>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-[14px] border-b border-[#293440] px-[22px] py-4 max-[900px]:grid-cols-1 max-[900px]:justify-items-stretch max-[650px]:gap-3 max-[650px]:px-[14px] max-[650px]:py-[14px]">
          <label className="flex h-9 w-full max-w-[420px] min-w-0 items-center gap-2 rounded-[9px] border border-[#34404d] bg-[#0b1016] px-[9px] text-[#91a9bc] transition-[border-color,background-color,box-shadow] focus-within:border-[#baff29] focus-within:bg-[#111820] focus-within:shadow-[0_0_0_3px_rgb(186_255_41_/_9%)] max-[900px]:max-w-none max-[650px]:h-10">
            <Search
              size={16}
              strokeWidth={1.8}
              className="shrink-0 text-[#91a9bc]"
              aria-hidden="true"
            />
            <span className="sr-only">Cari anggaran</span>
            <input
              type="search"
              className="block h-full w-full min-w-0 flex-1 border-0 bg-transparent p-0 text-[11px] text-[#fffffa] outline-none placeholder:text-[#657687]"
              style={{ outline: "none" }}
              placeholder="Cari nama atau kategori..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Cari anggaran berdasarkan nama atau kategori"
            />
          </label>

          <div className="flex shrink-0 items-center gap-[10px] whitespace-nowrap text-[11px] text-[#9bb2c4] max-[650px]:justify-between">
            <span>Status</span>
            <CustomSelect
              id="budget-status-filter"
              label="Status"
              className="min-w-[155px] gap-0 [&>label]:sr-only"
              value={statusFilter}
              options={[
                { value: "ALL", label: "Semua status" },
                { value: "ACTIVE", label: "Aktif" },
                { value: "PAUSED", label: "Dijeda" },
                { value: "COMPLETED", label: "Selesai" },
              ]}
              onChange={(value) => {
                if (isStatusFilter(value)) setStatusFilter(value);
              }}
            />
          </div>
        </div>

        {isLoading ? (
          <div
            className="flex min-h-[220px] flex-col items-center justify-center gap-[10px] py-7 text-center text-[#9bb2c4]"
            role="status"
          >
            <span className="size-[29px] animate-spin rounded-full border-[3px] border-[#293440] border-t-[#baff29] motion-reduce:animate-none" />
            <p className="m-0 text-xs">Memuat data anggaran...</p>
          </div>
        ) : !pageError && filteredBudgets.length === 0 ? (
          <div className="flex min-h-[220px] flex-col items-center justify-center gap-[10px] py-7 text-center">
            <span className="grid size-[54px] place-items-center rounded-[16px] border border-[rgb(186_255_41_/_20%)] bg-[rgb(186_255_41_/_8%)] text-[#baff29]">
              <Wallet size={25} aria-hidden="true" />
            </span>
            <h3 className="m-0 text-sm font-semibold text-[#fffffa]">
              {budgets.length === 0
                ? "Belum ada anggaran"
                : "Anggaran tidak ditemukan"}
            </h3>
            <p className="m-0 max-w-[430px] text-xs leading-[1.7] text-[#9bb2c4]">
              {budgets.length === 0
                ? "Anggaran yang kamu buat nantinya akan ditampilkan di sini beserta progres penggunaannya."
                : "Coba ubah kata pencarian atau filter status."}
            </p>
            {budgets.length > 0 && (
              <button
                type="button"
                className="mt-1 inline-flex min-h-9 items-center justify-center rounded-[9px] border border-[#293440] bg-[#171e27] px-3 text-xs font-semibold text-[#b0c1d0] hover:border-[#526579] hover:text-[#fffffa] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("ALL");
                }}
              >
                Reset filter
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-[15px] p-[22px] max-[1000px]:grid-cols-1 max-[650px]:p-[14px]">
            {filteredBudgets.map((budget) => {
              const item = performanceByBudgetId.get(budget.id);
              const allocation = getAllocationForMonth(
                budget,
                currentMonthStart,
              );
              const usage = item ? getUsage(item.usagePercentage) : null;
              const progressWidth = usage === null ? 0 : Math.min(100, usage);
              const performanceStyle = item
                ? PERFORMANCE_STYLES[item.status]
                : null;
              const period = PERIOD_LABELS[budget.period] ?? budget.period;
              const statusLabel = STATUS_LABELS[budget.status] ?? budget.status;

              return (
                <article
                  data-budget-entrance
                  className="flex min-w-0 flex-col gap-[17px] rounded-[14px] border border-[#293440] bg-[#0d1218] p-[18px] transition-[border-color,box-shadow] hover:border-[#526579] hover:shadow-[0_8px_22px_rgb(0_0_0_/_20%)] max-[650px]:gap-[14px] max-[650px]:p-[14px]"
                  key={budget.id}
                >
                  <div className="flex items-start justify-between gap-3 max-[650px]:flex-wrap">
                    <div className="min-w-0">
                      <h3 className="m-0 [overflow-wrap:anywhere] text-sm font-semibold leading-[1.45] text-[#fffffa]">
                        {budget.name}
                      </h3>
                      <p className="mt-1 mb-0 text-[11px] text-[#9bb2c4]">
                        {getBudgetScopeLabel(budget)} · {period}
                      </p>
                    </div>

                    <span
                      className={`shrink-0 rounded-full border px-[9px] py-[5px] text-[10px] font-semibold ${BUDGET_STATUS_STYLES[budget.status]}`}
                    >
                      {statusLabel}
                    </span>
                  </div>

                  <div className="flex justify-between gap-3">
                    <div className="grid min-w-0 gap-1.5">
                      <span className="text-[10px] text-[#9bb2c4]">
                        Alokasi bulan ini
                      </span>
                      <strong className="text-xs font-semibold text-[#fffffa]">
                        {allocation
                          ? formatCurrency(allocation.amount)
                          : "Belum dialokasikan"}
                      </strong>
                    </div>
                    <div className="grid min-w-0 gap-1.5 text-right">
                      <span className="text-[10px] text-[#9bb2c4]">
                        Terpakai
                      </span>
                      <strong className="text-xs font-semibold text-[#fffffa]">
                        {item ? formatCurrency(item.actualAmount) : "—"}
                      </strong>
                    </div>
                  </div>

                  <div className="flex justify-between gap-3 text-[10px] text-[#9bb2c4]">
                    <span>Penggunaan anggaran</span>
                    <strong className="text-right font-semibold text-[#d3dee7]">
                      {usage === null
                        ? "Belum tersedia"
                        : `${new Intl.NumberFormat("id-ID", {
                            maximumFractionDigits: 1,
                          }).format(usage)}%`}
                    </strong>
                  </div>

                  <div
                    className="h-2 overflow-hidden rounded-full bg-[#1d2732]"
                    role="progressbar"
                    aria-label={`Penggunaan anggaran ${budget.name}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={progressWidth}
                  >
                    <div
                      className={`h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none ${
                        performanceStyle?.fill ?? "bg-[#71808e]"
                      }`}
                      style={{ width: `${progressWidth}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap justify-between gap-x-3 gap-y-1.5 text-[10px] leading-[1.5] text-[#91a9bc] max-[650px]:flex-col">
                    <span className="max-w-full [overflow-wrap:anywhere]">
                      {item
                        ? `Sisa terukur: ${formatCurrency(item.remainingAmount)}`
                        : "Data penggunaan belum tersedia"}
                    </span>
                    <span>
                      {formatDate(budget.startDate)} —{" "}
                      {formatDate(budget.endDate)}
                    </span>
                  </div>

                  {item && (
                    <div
                      className={`flex flex-wrap items-center gap-2 text-[10px] font-semibold ${
                        performanceStyle?.note ?? "text-[#9bb2c4]"
                      }`}
                    >
                      <span className="size-[7px] rounded-full bg-current" />
                      {getPerformanceStatusLabel(item.status)}
                      <span className="ml-auto font-normal text-[#9bb2c4]">
                        {item.transactionCount} transaksi terhitung
                      </span>
                    </div>
                  )}

                  <div className="mt-auto flex flex-wrap justify-end gap-2 border-t border-[#293440] pt-3">
                    <button
                      type="button"
                      className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-[9px] border border-[#293440] bg-[#171e27] px-[11px] text-[11px] font-semibold text-[#b0c1d0] transition-colors hover:border-[#baff29] hover:bg-[rgb(186_255_41_/_10%)] hover:text-[#baff29] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
                      aria-label={`Edit budget ${budget.name}`}
                      onClick={() => openEditForm(budget)}
                    >
                      <Pencil size={14} aria-hidden="true" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-[9px] border border-[#3c2d31] bg-[#21171a] px-[11px] text-[11px] font-semibold text-[#e99898] transition-colors hover:border-[#e5484d] hover:bg-[rgb(229_72_77_/_14%)] hover:text-[#ffb4b4] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#ff9292] focus-visible:outline-offset-2"
                      aria-label={`Arsipkan budget ${budget.name}`}
                      onClick={() => openArchiveConfirmation(budget)}
                      disabled={isArchiving}
                    >
                      <Archive size={14} aria-hidden="true" />
                      <span>Arsipkan</span>
                    </button>
                  </div>
                  <BudgetAlertsPanel
                    budgetId={budget.id}
                    budgetName={budget.name}
                  />
                </article>
              );
            })}
          </div>
        )}
      </section>

      {isBudgetFormOpen && (
        <BudgetFormModal
          budget={editingBudget}
          onClose={closeBudgetForm}
          onSaved={handleBudgetSaved}
        />
      )}

      {budgetToArchive && (
        <div
          data-budget-archive-backdrop
          className="fixed inset-0 z-[1300] grid place-items-center overflow-y-auto bg-[rgb(4_7_10_/_72%)] p-5 backdrop-blur-[4px] max-[480px]:p-3"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isArchiving) {
              closeArchiveConfirmation();
            }
          }}
        >
          <section
            data-budget-archive-dialog
            className="w-full max-w-[440px] rounded-[15px] border border-[#293440] bg-[#11161d] p-6 text-[#fffffa] shadow-[0_24px_70px_rgb(0_0_0_/_48%)] max-[480px]:p-[18px]"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="budget-archive-title"
            aria-describedby="budget-archive-description"
          >
            <div className="mb-[18px] flex items-center justify-between">
              <span className="grid size-11 place-items-center rounded-xl border border-[#6b3438] bg-[#2b171a] text-[#ff9292]">
                <Archive size={20} aria-hidden="true" />
              </span>

              <button
                type="button"
                className="grid size-9 place-items-center rounded-full border border-[#293440] bg-[#171e27] text-[#b0c1d0] transition-colors hover:border-[#526579] hover:text-[#fffffa] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
                onClick={closeArchiveConfirmation}
                disabled={isArchiving}
                aria-label="Tutup dialog"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <h2 id="budget-archive-title" className="mb-2 text-base font-semibold">
              Arsipkan budget?
            </h2>

            <p
              id="budget-archive-description"
              className="m-0 text-xs leading-[1.7] text-[#9bb2c4]"
            >
              Kamu akan mengarsipkan budget{" "}
              <strong className="text-[#d3dee7]">{budgetToArchive.name}</strong>.
              Tindakan ini tidak menghapus data secara permanen. Pastikan kamu
              ingin melanjutkan.
            </p>

            {archiveError && (
              <div
                className="mt-4 flex items-start gap-2 rounded-[9px] border border-[#6b3438] bg-[#2b171a] p-3 text-xs leading-[1.5] text-[#ffb4b4]"
                role="alert"
              >
                <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>{archiveError}</span>
              </div>
            )}

            <div className="mt-6 flex justify-end gap-[10px] border-t border-[#293440] pt-4 max-[480px]:flex-col-reverse">
              <button
                type="button"
                className="min-h-10 rounded-[9px] border border-[#293440] bg-[#171e27] px-[14px] text-xs font-semibold text-[#b0c1d0] transition-colors hover:border-[#526579] hover:text-[#fffffa] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2 max-[480px]:w-full"
                onClick={closeArchiveConfirmation}
                disabled={isArchiving}
              >
                Batal
              </button>

              <button
                type="button"
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-[9px] border border-[#e5484d] bg-[#e5484d] px-[14px] text-xs font-semibold text-[#1a0809] transition-colors hover:border-[#ff767a] hover:bg-[#ff767a] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-[#ff9292] focus-visible:outline-offset-2 max-[480px]:w-full"
                onClick={() => void handleArchiveBudget()}
                disabled={isArchiving}
              >
                {isArchiving ? (
                  <>
                    <span className="size-[15px] animate-spin rounded-full border-2 border-[rgb(26_8_9_/_35%)] border-t-[#1a0809] motion-reduce:animate-none" />
                    Mengarsipkan...
                  </>
                ) : (
                  <>
                    <Archive size={15} aria-hidden="true" />
                    Arsipkan budget
                  </>
                )}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
