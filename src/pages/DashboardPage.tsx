import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, Check, ChevronDown, Tag } from "lucide-react";
import { animate } from "animejs";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";

import { ApiRequestError, apiClient } from "../lib/api-client";
import {
  parseCategoryAnalytics,
  parseDashboardOverview,
  parseCashFlow,
} from "../lib/dashboard/dashboard-contract";
import type {
  DashboardCategoryAnalyticsResponse,
  DashboardOverviewResponse,
  DashboardCashFlowResponse,
} from "../types/dashboard";
import { RecurringPerformanceSection } from "./dashboard/RecurringPerformanceSection";
import { DateTimePicker } from "../components/ui/DateTimePicker";
import { CATEGORY_ICON_MAP } from "../components/categories/CategoryIconPicker";

gsap.registerPlugin(useGSAP);

type DashboardOverview = DashboardOverviewResponse;
type CategoryAnalytics = DashboardCategoryAnalyticsResponse;

interface Comparison {
  current: number;
  previous: number;
  difference: number;
  percentage: number | null;
}

type DashboardTransactionType = "INCOME" | "EXPENSE" | "TRANSFER";

interface RecentTransaction {
  id: string;
  type: DashboardTransactionType;
  amount: string;
  currency: string;
  description: string | null;
  transactionDate: string;
  status: string;
  categoryId?: string | null;
}

interface RecentTransactionResponse {
  data: RecentTransaction[];
}

interface DashboardCategory {
  id: string;
  name: string;
  type: "INCOME" | "EXPENSE";
  icon: string | null;
  color: string | null;
  isActive: boolean;
  deletedAt: string | null;
}

interface DashboardCategoryEnvelope {
  data: DashboardCategory[];
}

function unwrapCategoryData(
  response: DashboardCategory[] | DashboardCategoryEnvelope,
): DashboardCategory[] {
  if (Array.isArray(response)) {
    return response;
  }

  return Array.isArray(response.data) ? response.data : [];
}

function toAmount(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === "") {
    return 0;
  }

  const amount = Number(value);
  return Number.isFinite(amount) ? amount : 0;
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

interface AnimatedCurrencyValueProps {
  amount: string | number;
  currency: string;
  className: string;
  ariaBusy?: boolean;
}

function AnimatedCurrencyValue({
  amount,
  currency,
  className,
  ariaBusy,
}: AnimatedCurrencyValueProps) {
  const prefersReducedMotion =
    typeof window === "undefined" ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const [animatedAmount, setAnimatedAmount] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion) return;

    const counter = { value: 0 };
    const animation = animate(counter, {
      value: toAmount(amount),
      duration: 900,
      ease: "out(3)",
      onUpdate: () => setAnimatedAmount(counter.value),
    });

    return () => animation.cancel();
  }, [amount, currency, prefersReducedMotion]);

  return (
    <strong
      className={className}
      aria-busy={ariaBusy}
      aria-label={formatCurrency(amount, currency)}
    >
      {formatCurrency(prefersReducedMotion ? amount : animatedAmount, currency)}
    </strong>
  );
}

function formatCompactCurrency(
  value: string | number,
  currency = "IDR",
): string {
  const amount = Number(value);

  if (!Number.isFinite(amount)) {
    return "—";
  }

  const absolute = Math.abs(amount);
  const sign = amount < 0 ? "−" : "";

  if (currency === "IDR" && absolute >= 1_000_000_000) {
    return `${sign}Rp ${(absolute / 1_000_000_000).toLocaleString("id-ID", {
      maximumFractionDigits: 1,
    })} M`;
  }

  if (currency === "IDR" && absolute >= 1_000_000) {
    return `${sign}Rp ${(absolute / 1_000_000).toLocaleString("id-ID", {
      maximumFractionDigits: 1,
    })} jt`;
  }

  if (currency === "IDR" && absolute >= 10_000) {
    return `${sign}Rp ${(absolute / 1_000).toLocaleString("id-ID", {
      maximumFractionDigits: 1,
    })} rb`;
  }

  return formatCurrency(amount, currency);
}

function formatPercent(value: number): string {
  return `${value.toLocaleString("id-ID", {
    maximumFractionDigits: 1,
  })}%`;
}

function formatWeekLabel(
  value: string,
  range: { startDate: string; endDate: string },
): string {
  const weekStart = new Date(`${value}T00:00:00.000Z`);
  const weekEnd = new Date(weekStart);
  weekEnd.setUTCDate(weekEnd.getUTCDate() + 6);
  const monthStart = new Date(`${range.startDate}T00:00:00.000Z`);
  const monthEnd = new Date(`${range.endDate}T00:00:00.000Z`);
  const visibleStart = weekStart < monthStart ? monthStart : weekStart;
  const visibleEnd = weekEnd > monthEnd ? monthEnd : weekEnd;
  const startDay = visibleStart.getUTCDate();
  const endDay = visibleEnd.getUTCDate();
  return startDay === endDay ? `${startDay}` : `${startDay}–${endDay}`;
}

function formatMonth(month: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(month);

  if (!match) {
    return month;
  }

  const date = new Date(Number(match[1]), Number(match[2]) - 1, 1);

  return new Intl.DateTimeFormat("id-ID", {
    month: "short",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

function getMonthRange(year: number, monthIndex: number) {
  const start = new Date(year, monthIndex, 1);
  const end = new Date(year, monthIndex + 1, 0);
  const toInputDate = (date: Date) => {
    const localYear = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${localYear}-${month}-${day}`;
  };

  return {
    startDate: toInputDate(start),
    endDate: toInputDate(end),
  };
}

function getUtcDateTimeRange(range: { startDate: string; endDate: string }) {
  return {
    startDate: `${range.startDate}T00:00:00.000Z`,
    endDate: `${range.endDate}T23:59:59.999Z`,
  };
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 0) {
      return "Backend tidak dapat dijangkau. Pastikan server API aktif dan URL API sudah benar.";
    }

    return error.message || "Dashboard gagal dimuat.";
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "Terjadi kesalahan saat memuat data dashboard.";
}

function getPeriodComparison(
  currentValue: string | number | undefined,
  previousValue: string | number | undefined,
): Comparison | null {
  if (currentValue === undefined || previousValue === undefined) return null;

  const current = toAmount(currentValue);
  const previous = toAmount(previousValue);
  const difference = current - previous;
  const percentage =
    previous > 0 ? (difference / previous) * 100 : current === 0 ? 0 : null;

  return { current, previous, difference, percentage };
}

function getPreviousPeriodRange(
  range: { startDate: string; endDate: string },
  mode: "month" | "custom",
): { startDate: string; endDate: string } {
  if (mode === "month") {
    const [year, month] = range.startDate.split("-").map(Number);
    const previousMonth = new Date(Date.UTC(year, month - 2, 1));
    const previousEnd = new Date(Date.UTC(year, month - 1, 0));
    return {
      startDate: previousMonth.toISOString().slice(0, 10),
      endDate: previousEnd.toISOString().slice(0, 10),
    };
  }

  const start = new Date(`${range.startDate}T00:00:00.000Z`);
  const end = new Date(`${range.endDate}T00:00:00.000Z`);
  const durationDays =
    Math.floor((end.getTime() - start.getTime()) / 86_400_000) + 1;
  const previousEnd = new Date(start.getTime() - 86_400_000);
  const previousStart = new Date(
    previousEnd.getTime() - (durationDays - 1) * 86_400_000,
  );

  return {
    startDate: previousStart.toISOString().slice(0, 10),
    endDate: previousEnd.toISOString().slice(0, 10),
  };
}

export function DashboardPage() {
  const pageRef = useRef<HTMLElement | null>(null);
  const periodControlRef = useRef<HTMLDivElement | null>(null);
  const moneyFlowPeriodRef = useRef<HTMLDivElement | null>(null);
  const moneyFlowPlotRef = useRef<HTMLDivElement | null>(null);
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [previousOverview, setPreviousOverview] =
    useState<DashboardOverview | null>(null);
  const [incomeAnalytics, setIncomeAnalytics] =
    useState<CategoryAnalytics | null>(null);
  const [recentTransactions, setRecentTransactions] = useState<
    RecentTransaction[]
  >([]);
  const [transactionCategories, setTransactionCategories] = useState<
    DashboardCategory[]
  >([]);
  const [recentTransactionsLoading, setRecentTransactionsLoading] =
    useState(true);
  const [recentTransactionsError, setRecentTransactionsError] = useState<
    string | null
  >(null);
  const [budgetLoaded, setBudgetLoaded] = useState(false);
  const [monthlyBudgetAllocations, setMonthlyBudgetAllocations] = useState<
    Record<string, number>
  >({});
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedPeriod, setSelectedPeriod] = useState<"6" | "12">("12");
  const [moneyFlowPeriodOpen, setMoneyFlowPeriodOpen] = useState(false);
  const [moneyFlowTooltip, setMoneyFlowTooltip] = useState<{
    itemKey: string;
    left: number;
    top: number;
    anchorX: number;
    anchorY: number;
    width: number;
  } | null>(null);
  const [granularCashFlow, setGranularCashFlow] =
    useState<DashboardCashFlowResponse | null>(null);
  const [granularCashFlowLoading, setGranularCashFlowLoading] = useState(false);
  const [granularCashFlowError, setGranularCashFlowError] = useState<
    string | null
  >(null);
  const now = new Date();
  const [periodMode, setPeriodMode] = useState<"month" | "custom">("month");
  const [periodMenuOpen, setPeriodMenuOpen] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState(String(now.getMonth()));
  const [selectedYear, setSelectedYear] = useState(String(now.getFullYear()));
  const initialMonthRange = getMonthRange(now.getFullYear(), now.getMonth());
  const [customStartDate, setCustomStartDate] = useState(
    initialMonthRange.startDate,
  );
  const [customEndDate, setCustomEndDate] = useState(initialMonthRange.endDate);
  const [appliedCustomRange, setAppliedCustomRange] =
    useState(initialMonthRange);
  const [periodError, setPeriodError] = useState<string | null>(null);

  useEffect(() => {
    if (!periodMenuOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Element;
      if (target.closest(".date-picker-popover")) return;
      if (!periodControlRef.current?.contains(target)) setPeriodMenuOpen(false);
    };
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setPeriodMenuOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [periodMenuOpen]);

  useEffect(() => {
    if (!moneyFlowPeriodOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!moneyFlowPeriodRef.current?.contains(target)) {
        setMoneyFlowPeriodOpen(false);
      }
    };
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setMoneyFlowPeriodOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [moneyFlowPeriodOpen]);

  const activeRange =
    periodMode === "month"
      ? getMonthRange(Number(selectedYear), Number(selectedMonth))
      : appliedCustomRange;
  const queryString = `?startDate=${encodeURIComponent(activeRange.startDate)}&endDate=${encodeURIComponent(activeRange.endDate)}`;
  const previousRange = getPreviousPeriodRange(activeRange, periodMode);
  const previousQueryString = `?startDate=${encodeURIComponent(previousRange.startDate)}&endDate=${encodeURIComponent(previousRange.endDate)}`;

  useEffect(() => {
    let cancelled = false;

    async function fetchDashboard() {
      setIsLoading(true);
      setErrorMessage(null);
      setBudgetLoaded(false);

      const [overviewResult, incomeResult, previousOverviewResult] =
        await Promise.allSettled([
          apiClient.get<unknown>(`/dashboard/overview${queryString}`),
          apiClient.get<unknown>(
            `/dashboard/categories?type=INCOME&startDate=${encodeURIComponent(activeRange.startDate)}&endDate=${encodeURIComponent(activeRange.endDate)}`,
          ),
          apiClient.get<unknown>(`/dashboard/overview${previousQueryString}`),
        ]);

      if (cancelled) return;

      let overviewLoaded = false;
      if (overviewResult.status === "fulfilled") {
        try {
          setOverview(parseDashboardOverview(overviewResult.value));
          overviewLoaded = true;
        } catch (error) {
          setOverview(null);
          setErrorMessage(getErrorMessage(error));
        }
      } else {
        setOverview(null);
        setErrorMessage(getErrorMessage(overviewResult.reason));
      }

      if (previousOverviewResult.status === "fulfilled") {
        try {
          setPreviousOverview(
            parseDashboardOverview(previousOverviewResult.value),
          );
        } catch {
          setPreviousOverview(null);
        }
      } else {
        setPreviousOverview(null);
      }

      if (incomeResult.status === "fulfilled") {
        try {
          setIncomeAnalytics(parseCategoryAnalytics(incomeResult.value));
        } catch {
          setIncomeAnalytics(null);
        }
      } else {
        setIncomeAnalytics(null);
      }

      setBudgetLoaded(overviewLoaded);
      setIsLoading(false);
    }

    void fetchDashboard();

    return () => {
      cancelled = true;
    };
  }, [
    reloadKey,
    queryString,
    previousQueryString,
    activeRange.startDate,
    activeRange.endDate,
  ]);

  useEffect(() => {
    let cancelled = false;

    async function fetchGranularCashFlow() {
      if (periodMode !== "month") {
        setGranularCashFlow(null);
        setGranularCashFlowError(null);
        setGranularCashFlowLoading(false);
        return;
      }

      setGranularCashFlowLoading(true);
      setGranularCashFlowError(null);

      const dateRange = getUtcDateTimeRange(activeRange);

      const params = new URLSearchParams({
        startDate: dateRange.startDate,
        endDate: dateRange.endDate,
        period: "WEEK",
      });

      try {
        const response = await apiClient.get<unknown>(
          `/dashboard/cash-flow?${params.toString()}`,
        );
        const parsed = parseCashFlow(response);
        if (!cancelled) setGranularCashFlow(parsed);
      } catch (error) {
        if (!cancelled) {
          setGranularCashFlow(null);
          setGranularCashFlowError(getErrorMessage(error));
        }
      } finally {
        if (!cancelled) setGranularCashFlowLoading(false);
      }
    }

    void fetchGranularCashFlow();
    return () => {
      cancelled = true;
    };
  }, [periodMode, activeRange.startDate, activeRange.endDate, reloadKey]);

  useEffect(() => {
    let cancelled = false;

    async function fetchRecentTransactions() {
      setRecentTransactionsLoading(true);
      setRecentTransactionsError(null);

      const [transactionsResult, categoriesResult] = await Promise.allSettled([
        apiClient.get<RecentTransactionResponse>(
          "transactions?page=1&limit=5&status=ACTIVE",
        ),
        apiClient.get<DashboardCategory[] | DashboardCategoryEnvelope>(
          "categories",
        ),
      ]);

      if (cancelled) return;

      if (transactionsResult.status === "fulfilled") {
        const response = transactionsResult.value;
        setRecentTransactions(
          Array.isArray(response.data) ? response.data : [],
        );
      } else {
        setRecentTransactions([]);
        setRecentTransactionsError(getErrorMessage(transactionsResult.reason));
      }

      if (categoriesResult.status === "fulfilled") {
        const categories = unwrapCategoryData(categoriesResult.value);

        // Keep inactive categories too, so historical transactions can retain
        // their original category icon and color when category metadata exists.
        setTransactionCategories(categories);
      } else {
        // Category metadata is optional; transaction history remains available.
        setTransactionCategories([]);
      }

      setRecentTransactionsLoading(false);
    }

    void fetchRecentTransactions();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const summary = overview?.summary;
  const monthlySummary = overview?.monthlyFinancialSummary;
  const currency = overview?.currency ?? "IDR";
  const allMonths = monthlySummary?.months ?? [];

  const months = useMemo(
    () => allMonths.slice(-Number(selectedPeriod)),
    [allMonths, selectedPeriod],
  );

  const topIncomeCategories = useMemo(
    () =>
      [...(incomeAnalytics?.categories ?? [])]
        .filter((item) => toAmount(item.totalAmount) > 0)
        .sort(
          (first, second) =>
            toAmount(second.totalAmount) - toAmount(first.totalAmount),
        )
        .slice(0, 3),
    [incomeAnalytics?.categories],
  );

  const incomeComparison = useMemo(
    () =>
      getPeriodComparison(
        summary?.totalIncome,
        previousOverview?.summary.totalIncome,
      ),
    [summary?.totalIncome, previousOverview?.summary.totalIncome],
  );

  const expenseComparison = useMemo(
    () =>
      getPeriodComparison(
        summary?.totalExpense,
        previousOverview?.summary.totalExpense,
      ),
    [summary?.totalExpense, previousOverview?.summary.totalExpense],
  );

  const netCashFlowComparison = useMemo(
    () =>
      getPeriodComparison(
        summary?.netCashFlow,
        previousOverview?.summary.netCashFlow,
      ),
    [summary?.netCashFlow, previousOverview?.summary.netCashFlow],
  );

  const savingsRate =
    summary && toAmount(summary.totalIncome) > 0
      ? (toAmount(summary.netCashFlow) / toAmount(summary.totalIncome)) * 100
      : 0;

  const savingsRateLabel = formatPercent(savingsRate);

  const budgetUtilization =
    summary && toAmount(summary.totalBudget) > 0
      ? (toAmount(summary.totalExpense) / toAmount(summary.totalBudget)) * 100
      : 0;

  const budgetRemaining =
    toAmount(summary?.totalBudget) - toAmount(summary?.totalExpense);

  const budgetRemainingLabel = formatCurrency(budgetRemaining, currency);

  const budgetUtilizationLabel = formatPercent(budgetUtilization);

  const monthlyBudgetTotal = Object.values(monthlyBudgetAllocations).reduce(
    (total, amount) => total + amount,
    0,
  );

  const monthlyBudgetRemaining =
    monthlyBudgetTotal - toAmount(summary?.totalExpense);

  const monthlyBudgetUtilization =
    monthlyBudgetTotal > 0
      ? (toAmount(summary?.totalExpense) / monthlyBudgetTotal) * 100
      : 0;

  const monthlyBudgetUtilizationLabel = formatPercent(monthlyBudgetUtilization);

  const monthlyBudgetRemainingLabel = formatCurrency(
    monthlyBudgetRemaining,
    currency,
  );

  const selectedMonthLabel = formatMonth(
    `${selectedYear}-${String(Number(selectedMonth) + 1).padStart(2, "0")}`,
  );

  const periodLabel =
    periodMode === "month"
      ? `${selectedMonthLabel} ${selectedYear}`
      : `${activeRange.startDate} – ${activeRange.endDate}`;

  const hasValidCustomRange =
    Boolean(customStartDate) &&
    Boolean(customEndDate) &&
    customStartDate <= customEndDate;

  const handleRefresh = () => {
    setReloadKey((current) => current + 1);
  };

  const budgetTotals = useMemo(() => {
    const performance = overview?.budgetPerformance;
    const totalBudget = toAmount(performance?.totalBudgetAmount);
    const totalActual = toAmount(performance?.totalActualAmount);
    const remaining = toAmount(performance?.totalRemainingAmount);

    return {
      totalBudget,
      totalActual,
      remaining,
      remainingPercentage:
        totalBudget > 0
          ? Math.max(0, Math.min(100, (remaining / totalBudget) * 100))
          : null,
      usagePercentage:
        totalBudget > 0 ? (totalActual / totalBudget) * 100 : null,
    };
  }, [overview?.budgetPerformance]);

  const previousBudgetUsage = useMemo(() => {
    const performance = previousOverview?.budgetPerformance;
    const totalBudget = toAmount(performance?.totalBudgetAmount);
    const totalActual = toAmount(performance?.totalActualAmount);
    return totalBudget > 0 ? (totalActual / totalBudget) * 100 : null;
  }, [previousOverview?.budgetPerformance]);

  const budgetUsageChange =
    budgetTotals.usagePercentage !== null && previousBudgetUsage !== null
      ? budgetTotals.usagePercentage - previousBudgetUsage
      : null;

  const topBudgetAllocations = useMemo(
    () =>
      [...(overview?.budgetPerformance?.budgets ?? [])]
        .filter((budget) => toAmount(budget.budgetAmount) > 0)
        .sort(
          (first, second) =>
            toAmount(second.usagePercentage) - toAmount(first.usagePercentage),
        )
        .slice(0, 3),
    [overview?.budgetPerformance?.budgets],
  );

  useEffect(() => {
    let cancelled = false;

    async function fetchMonthlyBudgetAllocations() {
      if (months.length === 0) {
        setMonthlyBudgetAllocations({});
        return;
      }

      const results = await Promise.all(
        months.map(async (month) => {
          const [year, monthNumber] = month.month.split("-").map(Number);
          if (!year || !monthNumber) return [month.month, 0] as const;

          const range = getMonthRange(year, monthNumber - 1);
          const isActiveMonth =
            periodMode === "month" &&
            Number(selectedYear) === year &&
            Number(selectedMonth) + 1 === monthNumber;

          const overviewMatchesMonth =
            overview?.monthlyFinancialSummary.startDate === range.startDate &&
            overview?.monthlyFinancialSummary.endDate === range.endDate;

          if (isActiveMonth && overview && overviewMatchesMonth) {
            return [
              month.month,
              toAmount(overview.budgetPerformance?.totalBudgetAmount),
            ] as const;
          }

          try {
            const response = await apiClient.get<unknown>(
              `/dashboard/overview?startDate=${encodeURIComponent(range.startDate)}&endDate=${encodeURIComponent(range.endDate)}`,
            );
            const monthlyOverview = parseDashboardOverview(response);
            return [
              month.month,
              toAmount(monthlyOverview.budgetPerformance?.totalBudgetAmount),
            ] as const;
          } catch {
            return [month.month, 0] as const;
          }
        }),
      );

      if (!cancelled) {
        setMonthlyBudgetAllocations(Object.fromEntries(results));
      }
    }

    void fetchMonthlyBudgetAllocations();
    return () => {
      cancelled = true;
    };
  }, [months, overview, periodMode, selectedMonth, selectedYear, reloadKey]);

  const isMonthlyRange = periodMode === "month";
  const moneyFlowBarMode = isMonthlyRange ? "weekly" : "custom-monthly";
  const activeMonthlySpace = Math.max(
    0,
    toAmount(overview?.budgetPerformance?.totalBudgetAmount),
  );

  const moneyFlowItems =
    isMonthlyRange && granularCashFlow
      ? granularCashFlow.cashFlows.map((item) => ({
          key: item.period,
          label: formatWeekLabel(item.period, activeRange),
          title: `Minggu ${formatWeekLabel(item.period, activeRange)} ${formatMonth(`${selectedYear}-${String(Number(selectedMonth) + 1).padStart(2, "0")}`)}`,
          income: toAmount(item.income),
          expense: toAmount(item.expense),
          // Monthly allocation is shown as one reference line, never split into daily/weekly values.
          space: 0,
        }))
      : months.map((month) => ({
          key: month.month,
          label: formatMonth(month.month),
          title: formatMonth(month.month),
          income: toAmount(month.income),
          expense: toAmount(month.expense),
          space: Math.max(0, toAmount(monthlyBudgetAllocations[month.month])),
        }));

  const moneyFlowMaximum = Math.max(
    1,
    ...moneyFlowItems.flatMap((item) => [
      item.income,
      item.expense,
      item.space,
    ]),
  );
  const moneyFlowScaleMaximum = moneyFlowMaximum / 0.88;
  const monthlySpaceReferenceHeight = Math.min(
    88,
    (activeMonthlySpace / moneyFlowScaleMaximum) * 100,
  );
  const hasMoneyFlowData =
    moneyFlowItems.some(
      (item) => item.income > 0 || item.expense > 0 || item.space > 0,
    ) ||
    (isMonthlyRange && activeMonthlySpace > 0);

  function showMoneyFlowTooltip(
    itemKey: string,
    anchorX: number,
    anchorY: number,
  ) {
    const plot = moneyFlowPlotRef.current;
    if (!plot) return;

    const bounds = plot.getBoundingClientRect();
    const width = Math.max(0, Math.min(220, bounds.width - 16));
    const boundedAnchorX = Math.max(8, Math.min(anchorX, bounds.width - 8));
    const leftCandidate = boundedAnchorX + 14;
    const left =
      leftCandidate + width <= bounds.width - 8
        ? leftCandidate
        : boundedAnchorX - width - 14;
    const tooltipHeight = 132;
    const topCandidate =
      anchorY >= tooltipHeight + 12
        ? anchorY - tooltipHeight - 12
        : anchorY + 12;
    const top = Math.max(
      8,
      Math.min(topCandidate, bounds.height - tooltipHeight - 8),
    );

    setMoneyFlowTooltip({
      itemKey,
      left: Math.max(8, Math.min(left, bounds.width - width - 8)),
      top,
      anchorX: boundedAnchorX,
      anchorY,
      width,
    });
  }

  useGSAP(
    () => {
      if (
        !moneyFlowTooltip ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        return;
      }

      const tooltip = pageRef.current?.querySelector(
        ".dashboard-money-flow-tooltip",
      );
      if (!tooltip) return;

      gsap.fromTo(
        tooltip,
        { autoAlpha: 0, y: 5, scale: 0.97, transformOrigin: "left center" },
        {
          autoAlpha: 1,
          y: 0,
          scale: 1,
          duration: 0.16,
          ease: "power2.out",
          clearProps: "opacity,visibility,transform",
        },
      );
    },
    {
      scope: pageRef,
      dependencies: [moneyFlowTooltip?.itemKey],
      revertOnUpdate: true,
    },
  );

  useGSAP(
    () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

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
    { scope: pageRef },
  );

  useGSAP(
    () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      gsap.fromTo(
        ".dashboard-inline-period > *",
        { autoAlpha: 0, y: -4 },
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.2,
          stagger: 0.025,
          ease: "power1.out",
          clearProps: "opacity,visibility,transform",
        },
      );
    },
    { scope: pageRef, dependencies: [periodMode], revertOnUpdate: true },
  );

  useGSAP(
    () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      gsap.fromTo(
        ".dashboard-chart-bar",
        { scaleY: 0, transformOrigin: "bottom" },
        {
          scaleY: 1,
          duration: 0.5,
          stagger: 0.025,
          ease: "power2.out",
          clearProps: "transform",
        },
      );
    },
    {
      scope: pageRef,
      dependencies: [moneyFlowMaximum, moneyFlowItems.length],
      revertOnUpdate: true,
    },
  );

  return (
    <main
      className="dashboard-page min-h-full flex w-full min-w-0 flex-col gap-[9px] bg-[#002a54] text-[13px] leading-[1.5] text-[#fffffa] [&_svg]:shrink-0 [&_h1]:[overflow-wrap:anywhere] [&_h2]:[overflow-wrap:anywhere] [&_h3]:[overflow-wrap:anywhere] [&_h4]:[overflow-wrap:anywhere] [&_p]:[overflow-wrap:anywhere]"
      ref={pageRef}
    >
      {errorMessage && (
        <div
          className="dashboard-error flex min-w-0 items-start gap-3 rounded-xl border border-[#efd8d3] bg-[#fff8f6] px-4 py-[14px]"
          role="alert"
        >
          <div
            className="dashboard-error-symbol grid size-8 shrink-0 place-items-center rounded-[9px] bg-[#fbe8e5] text-sm font-extrabold text-[#ba5149]"
            aria-hidden="true"
          >
            !
          </div>
          <div className="dashboard-error-copy min-w-0 flex-1">
            <strong className="block text-xs font-bold text-[#783e37]">
              Data dashboard belum tersedia
            </strong>
            <p className="mt-1 text-xs leading-[1.6] text-[#806b68]">
              {errorMessage}
            </p>
          </div>
          <button
            className="shrink-0 cursor-pointer border-0 bg-transparent py-1 text-xs font-bold text-[#a33f38] focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-[#baff29] disabled:cursor-wait disabled:opacity-[0.62]"
            type="button"
            onClick={() => setReloadKey((current) => current + 1)}
            disabled={isLoading}
          >
            Coba lagi
          </button>
        </div>
      )}

      <section
        className="dashboard-summary-layout dashboard-reference-summary grid grid-cols-3 items-stretch gap-[9px] max-[1050px]:grid-cols-2 max-[560px]:grid-cols-1"
        aria-label="Ringkasan keuangan"
      >
        <article
          className="dashboard-balance-card dashboard-reference-card relative flex min-h-[231px] min-w-0 flex-col overflow-hidden rounded-[17px] border border-[#164d7c] bg-[#073a68] p-[14px] text-[#fffffa] shadow-none min-[821px]:max-[1050px]:col-span-full max-[560px]:min-h-[205px]"
          data-dashboard-entrance
        >
          <div className="dashboard-reference-card-top flex min-h-[15px] items-center justify-between gap-[5px] text-xs font-semibold text-[#fffffa] max-[420px]:items-start max-[420px]:flex-col">
            <span>My Balance</span>
            <div
              ref={periodControlRef}
              className="dashboard-inline-period relative inline-flex min-w-0 items-center justify-end"
              aria-label="Periode dashboard"
            >
              <button
                type="button"
                className="inline-flex h-[30px] max-w-[190px] items-center gap-2 rounded-lg border border-[#66829b]/60 bg-[#082f50]/80 px-2.5 text-[10px] font-semibold text-[#f5f7f3] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] transition hover:border-[#baff29]/70 hover:bg-[#0b3b60] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#baff29] max-[640px]:h-[32px]"
                aria-label="Pilih periode dashboard"
                aria-haspopup="dialog"
                aria-expanded={periodMenuOpen}
                onClick={() => setPeriodMenuOpen((open) => !open)}
              >
                <CalendarDays size={13} className="shrink-0 text-[#baff29]" />
                <span className="min-w-0 truncate">{periodLabel}</span>
                <ChevronDown
                  size={13}
                  className={`shrink-0 text-[#b2c5d6] transition-transform ${periodMenuOpen ? "rotate-180" : ""}`}
                />
              </button>

              {periodMenuOpen && (
                <div
                  className="absolute right-0 top-[calc(100%+9px)] z-50 w-[min(330px,calc(100vw-32px))] rounded-xl border border-[#34404d] bg-[#111820] p-3 text-[#f5f7f3] shadow-[0_22px_60px_rgba(0,0,0,0.48)]"
                  role="dialog"
                  aria-label="Atur periode dashboard"
                >
                  <div className="mb-3 grid grid-cols-2 gap-1 rounded-lg border border-[#293440] bg-[#0b1016] p-1">
                    <button
                      type="button"
                      className={`h-8 rounded-md text-[10px] font-semibold transition ${periodMode === "month" ? "bg-[#baff29] text-[#10160a]" : "text-[#9ba7b3] hover:bg-[#1d2732] hover:text-[#f5f7f3]"}`}
                      aria-pressed={periodMode === "month"}
                      onClick={() => {
                        setPeriodMode("month");
                        setPeriodError(null);
                      }}
                    >
                      Bulanan
                    </button>
                    <button
                      type="button"
                      className={`h-8 rounded-md text-[10px] font-semibold transition ${periodMode === "custom" ? "bg-[#baff29] text-[#10160a]" : "text-[#9ba7b3] hover:bg-[#1d2732] hover:text-[#f5f7f3]"}`}
                      aria-pressed={periodMode === "custom"}
                      onClick={() => {
                        setPeriodMode("custom");
                        setPeriodError(null);
                      }}
                    >
                      Kustom
                    </button>
                  </div>

                  {periodMode === "month" ? (
                    <div className="space-y-2">
                      <p className="text-[10px] leading-relaxed text-[#91a0ad]">
                        Pilih salah satu tanggal untuk menentukan bulan yang
                        ingin ditampilkan.
                      </p>
                      <DateTimePicker
                        type="date"
                        ariaLabel="Pilih bulan dashboard"
                        placeholder="Pilih bulan"
                        value={`${selectedYear}-${String(Number(selectedMonth) + 1).padStart(2, "0")}-01`}
                        onChange={(value) => {
                          const [year, month] = value.split("-");
                          setSelectedYear(year);
                          setSelectedMonth(String(Number(month) - 1));
                          setPeriodError(null);
                          setPeriodMenuOpen(false);
                        }}
                        className="w-full"
                      />
                      <p className="text-[9px] text-[#71808e]">
                        Periode aktif: {selectedMonthLabel} {selectedYear}
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        <label className="min-w-0 space-y-1">
                          <span className="block text-[9px] font-semibold uppercase tracking-[0.08em] text-[#91a0ad]">
                            Dari tanggal
                          </span>
                          <DateTimePicker
                            type="date"
                            ariaLabel="Tanggal mulai"
                            value={customStartDate}
                            max={customEndDate || undefined}
                            onChange={setCustomStartDate}
                            className="w-full"
                          />
                        </label>
                        <label className="min-w-0 space-y-1">
                          <span className="block text-[9px] font-semibold uppercase tracking-[0.08em] text-[#91a0ad]">
                            Sampai tanggal
                          </span>
                          <DateTimePicker
                            type="date"
                            ariaLabel="Tanggal akhir"
                            value={customEndDate}
                            min={customStartDate || undefined}
                            onChange={setCustomEndDate}
                            className="w-full"
                          />
                        </label>
                      </div>
                      <button
                        type="button"
                        className="flex h-9 w-full items-center justify-center rounded-lg bg-[#baff29] px-3 text-[10px] font-bold text-[#10160a] transition hover:bg-[#cbff62] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5f7f3]"
                        onClick={() => {
                          if (
                            !customStartDate ||
                            !customEndDate ||
                            customStartDate > customEndDate
                          ) {
                            setPeriodError(
                              "Tanggal akhir harus sama dengan atau setelah tanggal mulai.",
                            );
                            return;
                          }
                          setAppliedCustomRange({
                            startDate: customStartDate,
                            endDate: customEndDate,
                          });
                          setPeriodError(null);
                          setPeriodMenuOpen(false);
                        }}
                      >
                        Terapkan periode
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
          {periodError && (
            <p
              className="dashboard-period-error mt-[5px] text-[9px] leading-[1.35] text-[#bd4d4d]"
              role="alert"
            >
              {periodError}
            </p>
          )}

          <div className="dashboard-reference-balance-content mt-auto flex flex-col items-start pt-[38px]">
            <span className="dashboard-reference-muted block text-[10px] font-normal text-[#b2c5d6]">
              Total balance
            </span>
            {isLoading && !overview ? (
              <strong
                className="dashboard-reference-balance-value mt-[3px] mb-[13px] block max-w-full overflow-hidden text-ellipsis whitespace-nowrap text-[clamp(25px,2.35vw,37px)] font-medium leading-[1.1] tracking-[-0.055em] text-[#fffffa] tabular-nums"
                aria-busy
              >
                Memuat…
              </strong>
            ) : overview ? (
              <AnimatedCurrencyValue
                className="dashboard-reference-balance-value mt-[3px] mb-[13px] block max-w-full overflow-hidden text-ellipsis whitespace-nowrap text-[clamp(25px,2.35vw,37px)] font-medium leading-[1.1] tracking-[-0.055em] text-[#fffffa] tabular-nums"
                amount={overview.totalCurrentBalance}
                currency={currency}
              />
            ) : (
              <strong className="dashboard-reference-balance-value mt-[3px] mb-[13px] block max-w-full overflow-hidden text-ellipsis whitespace-nowrap text-[clamp(25px,2.35vw,37px)] font-medium leading-[1.1] tracking-[-0.055em] text-[#fffffa] tabular-nums">
                —
              </strong>
            )}
            <div className="dashboard-reference-mini-stat mt-[6px] inline-flex min-h-[22px] min-w-0 items-center gap-[5px] whitespace-nowrap rounded-[7px] bg-[#164d7c] px-[7px] py-[3px] text-[10px] leading-[1.3] text-[#b2c5d6]">
              <span
                className="dashboard-reference-mini-icon inline-grid size-[13px] shrink-0 place-items-center text-xs text-[#b2c5d6]"
                aria-hidden="true"
              >
                ↗
              </span>
              <span>Total income</span>
              <strong>
                {summary
                  ? formatCompactCurrency(summary.totalIncome, currency)
                  : "—"}
              </strong>
            </div>
            <div className="dashboard-reference-mini-stat mt-[6px] inline-flex min-h-[22px] min-w-0 items-center gap-[5px] whitespace-nowrap rounded-[7px] bg-[#164d7c] px-[7px] py-[3px] text-[10px] leading-[1.3] text-[#b2c5d6]">
              <span
                className="dashboard-reference-mini-icon inline-grid size-[13px] shrink-0 place-items-center text-xs text-[#b2c5d6]"
                aria-hidden="true"
              >
                ↘
              </span>
              <span>Total expense</span>
              <strong>
                {summary
                  ? formatCompactCurrency(summary.totalExpense, currency)
                  : "—"}
              </strong>
            </div>
          </div>
        </article>

        <article
          className="dashboard-stat-card dashboard-stat-card--lime dashboard-reference-card dashboard-reference-income-card relative flex min-h-[231px] min-w-0 flex-col overflow-hidden rounded-[17px] border border-[#164d7c] bg-[#073a68] p-[14px] text-[#fffffa] shadow-none max-[560px]:min-h-[205px]"
          data-dashboard-entrance
        >
          <div className="dashboard-reference-card-top flex min-h-[15px] items-center justify-between gap-[5px] text-xs font-semibold text-[#fffffa] max-[420px]:items-start max-[420px]:flex-col">
            <span>My Income</span>
            <span className="dashboard-reference-card-date inline-flex items-center gap-[5px] whitespace-nowrap text-[9px] font-medium text-[#d2dfeb]">
              {new Intl.DateTimeFormat("id-ID", {
                month: "long",
                year: "numeric",
              }).format(
                new Date(Number(selectedYear), Number(selectedMonth), 1),
              )}
            </span>
          </div>

          <div className="dashboard-reference-income-content flex min-h-[126px] items-end justify-between gap-2 pb-[13px]">
            <div>
              <span className="dashboard-reference-muted block text-[10px] font-normal text-[#b2c5d6]">
                Total income
              </span>
              {summary ? (
                <AnimatedCurrencyValue
                  className="dashboard-reference-income-value mt-1 block max-w-full overflow-hidden text-ellipsis whitespace-nowrap text-[clamp(20px,2vw,29px)] font-medium tracking-[-0.05em] text-[#fffffa]"
                  amount={summary.totalIncome}
                  currency={currency}
                />
              ) : (
                <strong className="dashboard-reference-income-value mt-1 block max-w-full overflow-hidden text-ellipsis whitespace-nowrap text-[clamp(20px,2vw,29px)] font-medium tracking-[-0.05em] text-[#fffffa]">
                  —
                </strong>
              )}
            </div>
            <div
              className="dashboard-reference-mini-bars flex h-[38px] shrink-0 items-end gap-[3px] pb-[2px]"
              aria-label="Tren pemasukan bulanan"
            >
              {months.map((month) => {
                const amount = Math.max(0, toAmount(month.income));
                const peak = Math.max(
                  1,
                  ...months.map((item) => toAmount(item.income)),
                );
                return (
                  <i
                    key={month.month}
                    className="min-h-[3px] w-[6px] rounded-t-[2px] bg-[#164d7c] nth-[3n]:bg-[#dce8f2] nth-[3n+2]:bg-[#b2c5d6]"
                    style={{ height: `${Math.max(8, (amount / peak) * 100)}%` }}
                  />
                );
              })}
            </div>
          </div>

          <div className="dashboard-reference-income-stats flex flex-wrap gap-2 border-b border-[#164d7c] pb-[10px]">
            <div className="dashboard-reference-mini-stat inline-flex min-h-[22px] min-w-0 items-center gap-[5px] whitespace-nowrap rounded-[7px] bg-[#164d7c] px-[7px] py-[3px] text-[10px] leading-[1.3] text-[#b2c5d6]">
              <span
                className="dashboard-reference-mini-icon inline-grid size-[13px] shrink-0 place-items-center text-xs text-[#b2c5d6]"
                aria-hidden="true"
              >
                ↗
              </span>
              <span>Change</span>
              <strong
                className={
                  incomeComparison && incomeComparison.difference < 0
                    ? "is-negative text-[#df7a83]"
                    : "text-[#fffffa]"
                }
              >
                {incomeComparison?.percentage === null || !incomeComparison
                  ? "—"
                  : `${incomeComparison.difference > 0 ? "+" : ""}${formatPercent(incomeComparison.percentage)}`}
              </strong>
            </div>
            <div className="dashboard-reference-mini-stat inline-flex min-h-[22px] min-w-0 items-center gap-[5px] whitespace-nowrap rounded-[7px] bg-[#164d7c] px-[7px] py-[3px] text-[10px] leading-[1.3] text-[#b2c5d6]">
              <span
                className="dashboard-reference-mini-icon inline-grid size-[13px] shrink-0 place-items-center text-xs text-[#b2c5d6]"
                aria-hidden="true"
              >
                ◈
              </span>
              <span>Categories</span>
              <strong>{incomeAnalytics?.categories?.length ?? 0}</strong>
            </div>
          </div>

          <div className="dashboard-reference-income-sources grid min-w-0 grid-cols-3 pt-[9px]">
            {topIncomeCategories.length > 0 ? (
              topIncomeCategories.map((category) => (
                <div
                  className="flex min-w-0 flex-col gap-[2px] border-l-2 border-[#a7e51f] pl-2 first:border-l-[#416b8b] nth-[3n]:border-l-[#a7e51f]"
                  key={category.categoryId}
                >
                  <span
                    className="overflow-hidden text-ellipsis whitespace-nowrap text-[10px] text-[#b2c5d6]"
                    title={category.categoryName}
                  >
                    {category.categoryName}
                  </span>
                  <strong className="overflow-hidden text-ellipsis whitespace-nowrap text-[10px] font-medium text-[#fffffa]">
                    {formatCompactCurrency(category.totalAmount, currency)}
                  </strong>
                </div>
              ))
            ) : (
              <p className="col-span-full m-0 text-[10px] text-[#b2c5d6]">
                {isLoading
                  ? "Memuat kategori…"
                  : "Belum ada kategori pemasukan"}
              </p>
            )}
          </div>
        </article>

        <article
          className="dashboard-stat-card dashboard-stat-card--coral dashboard-reference-card dashboard-reference-expense-card relative flex min-h-[231px] min-w-0 flex-col overflow-hidden rounded-[17px] border border-[#164d7c] bg-[#073a68] p-[14px] text-[#fffffa] shadow-none min-[561px]:max-[820px]:col-span-full max-[560px]:min-h-[205px]"
          data-dashboard-entrance
        >
          {summary ? (
            <AnimatedCurrencyValue
              className="dashboard-reference-expense-value mb-[3px] block max-w-full overflow-hidden text-ellipsis whitespace-nowrap text-[clamp(25px,2.3vw,36px)] font-medium tracking-[-0.055em] text-[#fffffa]"
              amount={summary.totalExpense}
              currency={currency}
            />
          ) : (
            <strong className="dashboard-reference-expense-value mb-[3px] block max-w-full overflow-hidden text-ellipsis whitespace-nowrap text-[clamp(25px,2.3vw,36px)] font-medium tracking-[-0.055em] text-[#fffffa]">
              —
            </strong>
          )}
          <span className="dashboard-reference-muted block text-[10px] font-normal text-[#b2c5d6]">
            Total expense
          </span>

          <div className="dashboard-reference-expense-stats mt-[10px] flex flex-wrap gap-[6px]">
            <div className="dashboard-reference-mini-stat inline-flex min-h-[22px] min-w-0 items-center gap-[5px] whitespace-nowrap rounded-[7px] bg-[#164d7c] px-[7px] py-[3px] text-[10px] leading-[1.3] text-[#b2c5d6]">
              <span
                className="dashboard-reference-mini-icon inline-grid size-[13px] shrink-0 place-items-center text-xs text-[#b2c5d6]"
                aria-hidden="true"
              >
                ↗
              </span>
              <span>Change</span>
              <strong
                className={
                  expenseComparison && expenseComparison.difference < 0
                    ? "is-negative text-[#df7a83]"
                    : "text-[#fffffa]"
                }
              >
                {expenseComparison?.percentage === null || !expenseComparison
                  ? "—"
                  : `${expenseComparison.difference > 0 ? "+" : ""}${formatPercent(expenseComparison.percentage)}`}
              </strong>
            </div>
            <div className="dashboard-reference-mini-stat inline-flex min-h-[22px] min-w-0 items-center gap-[5px] whitespace-nowrap rounded-[7px] bg-[#164d7c] px-[7px] py-[3px] text-[10px] leading-[1.3] text-[#b2c5d6]">
              <span
                className="dashboard-reference-mini-icon inline-grid size-[13px] shrink-0 place-items-center text-xs text-[#b2c5d6]"
                aria-hidden="true"
              >
                ◈
              </span>
              <span>Budget</span>
              <strong>
                {budgetTotals.totalBudget > 0
                  ? formatCompactCurrency(budgetTotals.totalBudget, currency)
                  : "—"}
              </strong>
            </div>
          </div>

          <div className="dashboard-reference-meter-labels mb-[6px] mt-4 flex justify-between text-[8px] text-[#b2c5d6]">
            <span>0</span>
            <span>50</span>
            <span>100</span>
          </div>
          <div className="dashboard-reference-expense-meter grid h-[60px] grid-cols-[repeat(24,minmax(0,1fr))] items-end gap-[3px]">
            {Array.from({ length: 24 }, (_, index) => {
              const percentage = Math.max(
                0,
                Math.min(100, budgetTotals.usagePercentage ?? 0),
              );
              return (
                <i
                  key={index}
                  className={`h-full rounded-[10px] ${index < Math.ceil(percentage / (100 / 24)) ? "filled bg-[#baff29]" : "bg-[#164d7c]"}`}
                />
              );
            })}
          </div>
          <div className="dashboard-reference-expense-footer mt-3 flex justify-between gap-2 text-[10px] text-[#b2c5d6]">
            <span>
              {new Intl.DateTimeFormat("id-ID", {
                month: "long",
                year: "numeric",
              }).format(
                new Date(Number(selectedYear), Number(selectedMonth), 1),
              )}
            </span>
            <span className="overflow-hidden text-ellipsis whitespace-nowrap text-right">
              {budgetTotals.totalBudget > 0
                ? `Budget usage ${formatPercent(Math.max(0, budgetTotals.usagePercentage ?? 0))}`
                : "Set a monthly budget"}
            </span>
          </div>
        </article>
      </section>

      <section className="dashboard-primary-grid grid grid-cols-[minmax(0,1.45fr)_minmax(290px,1fr)] items-stretch gap-[9px] max-[1050px]:grid-cols-1">
        <article
          className="dashboard-panel dashboard-money-flow flex min-h-[315px] min-w-0 flex-col rounded-2xl border border-[#164d7c] bg-[#073a68] p-[14px] shadow-none min-[1051px]:min-h-[350px]"
          data-dashboard-entrance
          aria-labelledby="dashboard-money-flow-title"
        >
          <div className="dashboard-panel-heading dashboard-panel-heading--money-flow flex min-h-5 items-center justify-between gap-[10px] max-[760px]:items-start max-[760px]:flex-col">
            <div className="dashboard-money-flow-title">
              <h3
                className="m-0 text-sm font-semibold text-[#fffffa]"
                id="dashboard-money-flow-title"
              >
                Money Flow
              </h3>
            </div>

            <div className="dashboard-money-flow-header-actions ml-auto flex min-w-0 items-center gap-3 max-[760px]:w-full max-[760px]:justify-between max-[760px]:flex-wrap max-[760px]:ml-0">
              <div
                className="dashboard-chart-legend dashboard-chart-legend--inline m-0 flex min-w-0 items-center justify-center gap-[10px]"
                aria-label="Keterangan grafik"
              >
                <span className="inline-flex min-w-0 items-center gap-[5px] whitespace-nowrap text-[10px] text-[#b2c5d6]">
                  <i
                    className="dashboard-legend-dot dashboard-legend-dot--income size-[9px] shrink-0 rounded-[3px] border border-[#4b82ae] bg-gradient-to-t from-[#002a54] to-[#2f6fa8]"
                    aria-hidden="true"
                  />
                  Income
                </span>

                <span className="inline-flex min-w-0 items-center gap-[5px] whitespace-nowrap text-[10px] text-[#b2c5d6]">
                  <i
                    className="dashboard-legend-dot dashboard-legend-dot--expense size-[9px] shrink-0 rounded-[3px] bg-[#baff29]"
                    aria-hidden="true"
                  />
                  Expense
                </span>

                <span className="inline-flex min-w-0 items-center gap-[5px] whitespace-nowrap text-[10px] text-[#b2c5d6]">
                  <i
                    className="dashboard-legend-dot dashboard-legend-dot--space size-[9px] shrink-0 rounded-[3px] border border-[#dfe6ed] bg-[#fffffa]"
                    aria-hidden="true"
                  />
                  Space
                </span>
              </div>

              <div
                ref={moneyFlowPeriodRef}
                className="relative min-w-0 flex-[0_0_auto]"
              >
                <button
                  type="button"
                  className="inline-flex h-[30px] min-w-[104px] items-center justify-between gap-2 rounded-lg border border-[#34404d] bg-[#111820] px-3 text-[10px] font-semibold text-[#dbe2e7] shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] transition hover:border-[#baff29]/50 hover:bg-[#171e27] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#baff29]"
                  aria-label="Pilih periode grafik Money Flow"
                  aria-haspopup="dialog"
                  aria-expanded={moneyFlowPeriodOpen}
                  onClick={() => setMoneyFlowPeriodOpen((open) => !open)}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <CalendarDays
                      size={12}
                      className="shrink-0 text-[#baff29]"
                    />
                    <span className="truncate">
                      {periodMode === "month"
                        ? "Weekly"
                        : `${selectedPeriod} bulan`}
                    </span>
                  </span>
                  <ChevronDown
                    size={13}
                    className={`shrink-0 text-[#82909d] transition-transform ${moneyFlowPeriodOpen ? "rotate-180" : ""}`}
                  />
                </button>

                {moneyFlowPeriodOpen && (
                  <div
                    className="absolute right-0 top-[calc(100%+8px)] z-[80] w-[190px] overflow-hidden rounded-xl border border-[#34404d] bg-[#111820] p-2 text-[#f5f7f3] shadow-[0_20px_55px_rgba(0,0,0,0.5)]"
                    role="dialog"
                    aria-label="Periode grafik Money Flow"
                  >
                    <div className="mb-2 border-b border-[#293440] px-2 pb-2">
                      <span className="block text-[9px] font-bold uppercase tracking-[0.14em] text-[#baff29]">
                        Chart period
                      </span>
                      <span className="mt-1 block text-[10px] text-[#82909d]">
                        {periodMode === "month"
                          ? "Rincian periode bulanan"
                          : "Rentang riwayat grafik"}
                      </span>
                    </div>
                    {periodMode === "month" ? (
                      <button
                        type="button"
                        className="flex min-h-9 w-full items-center justify-between rounded-lg bg-[#1d2732] px-3 text-left text-[10px] font-semibold text-[#baff29]"
                        aria-pressed="true"
                        onClick={() => setMoneyFlowPeriodOpen(false)}
                      >
                        <span>Weekly</span>
                        <span className="text-[9px] text-[#baff29]">Aktif</span>
                      </button>
                    ) : (
                      (["6", "12"] as const).map((period) => (
                        <button
                          key={period}
                          type="button"
                          className={`mb-1 flex min-h-9 w-full items-center justify-between rounded-lg px-3 text-left text-[10px] font-semibold transition last:mb-0 ${selectedPeriod === period ? "bg-[#baff29] text-[#10160a]" : "text-[#c4ced6] hover:bg-[#1d2732] hover:text-[#f5f7f3]"}`}
                          aria-pressed={selectedPeriod === period}
                          onClick={() => {
                            setSelectedPeriod(period);
                            setMoneyFlowPeriodOpen(false);
                          }}
                        >
                          <span>{period} bulan</span>
                          {selectedPeriod === period && <Check size={13} />}
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {(
            isMonthlyRange ? granularCashFlowLoading : isLoading && !overview
          ) ? (
            <div
              className="dashboard-chart-loading flex h-[245px] min-w-0 items-end gap-[9px] py-[10px] pb-[27px] min-[1051px]:h-[280px]"
              role="status"
            >
              {["40%", "68%", "50%", "80%", "61%", "90%"].map((height) => (
                <span
                  className="min-w-0 flex-1 animate-pulse rounded-t-[6px] bg-gradient-to-b from-[#164d7c] to-[#073a68] motion-reduce:animate-none"
                  key={height}
                  style={{ height }}
                />
              ))}
            </div>
          ) : (
              isMonthlyRange ? granularCashFlowError : !overview && errorMessage
            ) ? (
            <div
              className="dashboard-empty-state flex min-h-[175px] flex-col items-center justify-center text-center"
              role="status"
            >
              <strong className="mt-[11px] text-[13px] text-[#fffffa]">
                Grafik belum tersedia
              </strong>
              <p className="mt-[6px] max-w-[290px] text-xs leading-[1.65] text-[#b2c5d6]">
                {isMonthlyRange
                  ? granularCashFlowError
                  : (errorMessage ?? "Data grafik belum berhasil dimuat.")}
              </p>
            </div>
          ) : !hasMoneyFlowData ? (
            <div className="dashboard-empty-state flex min-h-[175px] flex-col items-center justify-center text-center">
              <span
                className="dashboard-empty-state-icon grid size-[38px] place-items-center rounded-[11px] bg-[#164d7c] text-xl text-[#fffffa]"
                aria-hidden="true"
              >
                ↗
              </span>
              <strong className="mt-[11px] text-[13px] text-[#fffffa]">
                Belum ada aktivitas keuangan
              </strong>
              <p className="mt-[6px] max-w-[290px] text-xs leading-[1.65] text-[#b2c5d6]">
                Grafik akan muncul setelah transaksi atau alokasi anggaran
                tersedia pada periode yang dipilih.
              </p>
            </div>
          ) : (
            <div className="dashboard-chart mt-3 block h-[250px] min-h-0 min-w-0 flex-1 min-[1051px]:h-[280px] max-[760px]:h-[220px]">
              <div className="dashboard-chart-axis hidden" aria-hidden="true">
                <span>
                  {formatCompactCurrency(moneyFlowScaleMaximum, currency)}
                </span>
                <span>
                  {formatCompactCurrency(moneyFlowScaleMaximum / 2, currency)}
                </span>
                <span>{formatCompactCurrency(0, currency)}</span>
              </div>

              <div
                ref={moneyFlowPlotRef}
                className="dashboard-chart-plot relative h-[250px] w-full min-w-0 min-[1051px]:h-[280px] max-[760px]:h-[220px]"
                role="group"
                aria-label={
                  isMonthlyRange
                    ? `Grafik pemasukan dan pengeluaran secara mingguan, dengan total alokasi anggaran bulanan ${formatCurrency(activeMonthlySpace, currency)} sebagai referensi.`
                    : `Grafik perbandingan pemasukan, pengeluaran, dan total alokasi anggaran selama ${moneyFlowItems.length} bulan.`
                }
              >
                <div className="dashboard-chart-gridline dashboard-chart-gridline--one absolute inset-x-0 top-0 z-0 border-t border-dashed border-[#164d7c] pointer-events-none" />
                <div className="dashboard-chart-gridline dashboard-chart-gridline--two absolute inset-x-0 top-1/2 z-0 border-t border-dashed border-[#164d7c] pointer-events-none" />
                <div className="dashboard-chart-gridline dashboard-chart-gridline--three absolute inset-x-0 bottom-[27px] z-0 border-t border-solid border-[#164d7c] pointer-events-none" />
                {isMonthlyRange && activeMonthlySpace > 0 && (
                  <div
                    className="dashboard-chart-space-reference absolute inset-x-0 z-[1] border-t-2 border-dashed border-[#66829b] pointer-events-none"
                    style={{
                      bottom: `calc(17px + ${monthlySpaceReferenceHeight}%)`,
                    }}
                    aria-hidden="true"
                  />
                )}

                <div
                  className={`dashboard-chart-columns dashboard-chart-columns--${moneyFlowBarMode} relative z-[2] grid h-full w-full min-w-0 grid-cols-[repeat(12,minmax(0,1fr))] gap-[2px] max-[760px]:gap-px`}
                  style={{
                    gridTemplateColumns: `repeat(${Math.max(moneyFlowItems.length, 1)}, minmax(0, 1fr))`,
                  }}
                >
                  {moneyFlowItems.map((item, itemIndex) => {
                    const chartSeries = [
                      {
                        key: "income",
                        value: item.income,
                        className: "dashboard-chart-bar--income",
                      },
                      {
                        key: "expense",
                        value: item.expense,
                        className: "dashboard-chart-bar--expense",
                      },
                    ].sort((first, second) => second.value - first.value);
                    const tallestSeriesValue = Math.max(
                      item.income,
                      item.expense,
                      item.space,
                    );
                    const tallestSeriesHeight = Math.min(
                      88,
                      Math.max(
                        0,
                        (tallestSeriesValue / moneyFlowScaleMaximum) * 100,
                      ),
                    );
                    const isTooltipVisible =
                      moneyFlowTooltip?.itemKey === item.key;

                    return (
                      <div
                        className="dashboard-chart-column focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2 flex h-full min-w-0 flex-col items-center justify-end gap-0"
                        key={item.key}
                        role="group"
                        tabIndex={0}
                        aria-label={`${item.title}. Pemasukan ${formatCurrency(item.income, currency)}; pengeluaran ${formatCurrency(item.expense, currency)}.`}
                        aria-describedby={
                          isTooltipVisible
                            ? `dashboard-money-flow-tooltip-${itemIndex}`
                            : undefined
                        }
                        onFocus={(event) => {
                          const plot = moneyFlowPlotRef.current;
                          if (!plot) return;

                          const plotBounds = plot.getBoundingClientRect();
                          const columnBounds =
                            event.currentTarget.getBoundingClientRect();
                          const barsHeight = plotBounds.height - 17;
                          const anchorY =
                            barsHeight -
                            (barsHeight * tallestSeriesHeight) / 100;

                          showMoneyFlowTooltip(
                            item.key,
                            columnBounds.left +
                              columnBounds.width / 2 -
                              plotBounds.left,
                            anchorY,
                          );
                        }}
                        onBlur={(event) => {
                          if (
                            !(event.relatedTarget instanceof Node) ||
                            !event.currentTarget.contains(event.relatedTarget)
                          ) {
                            setMoneyFlowTooltip((current) =>
                              current?.itemKey === item.key ? null : current,
                            );
                          }
                        }}
                        onPointerLeave={() => {
                          setMoneyFlowTooltip((current) =>
                            current?.itemKey === item.key ? null : current,
                          );
                        }}
                      >
                        <div
                          className="dashboard-chart-bars dashboard-chart-bars--overlapped relative isolate block h-[calc(100%-17px)] w-full min-w-0 overflow-visible"
                        >
                          {item.space > 0 && (
                            <div
                              className="dashboard-chart-bar dashboard-chart-bar--space absolute bottom-0 left-1/2 block w-full max-w-none rounded-t-[8px] rounded-b-[5px] border border-[#dfe6ed] bg-[repeating-linear-gradient(145deg,#fffffa_0_5px,#dfe6ed_5px_7px)] opacity-90 transition-[height,filter] duration-[220ms] hover:brightness-[1.04] [transform:translateX(-50%)] motion-reduce:transition-none"
                              style={{
                                height: `${Math.min(88, Math.max(0, (item.space / moneyFlowScaleMaximum) * 100))}%`,
                                zIndex: 1,
                              }}
                              aria-hidden="true"
                            />
                          )}
                          {chartSeries.map((series, index) => (
                            <div
                              key={series.key}
                              className={`dashboard-chart-bar ${series.className} absolute bottom-0 left-1/2 block w-full max-w-none rounded-t-[8px] rounded-b-[5px] transition-[height,filter] duration-[220ms] hover:brightness-[1.04] [transform:translateX(-50%)] motion-reduce:transition-none ${series.key === "income" ? "border border-[#4b82ae] bg-gradient-to-t from-[#002a54] to-[#2f6fa8] shadow-[0_0_12px_rgba(47,111,168,0.22)]" : "bg-[#baff29]"}`}
                              style={{
                                height: `${Math.min(88, Math.max(0, (series.value / moneyFlowScaleMaximum) * 100))}%`,
                                zIndex: index + 2,
                              }}
                              onPointerEnter={(event) => {
                                const plot = moneyFlowPlotRef.current;
                                if (!plot) return;

                                const plotBounds = plot.getBoundingClientRect();
                                const barBounds =
                                  event.currentTarget.getBoundingClientRect();

                                showMoneyFlowTooltip(
                                  item.key,
                                  barBounds.left +
                                    barBounds.width / 2 -
                                    plotBounds.left,
                                  barBounds.top - plotBounds.top,
                                );
                              }}
                              aria-hidden="true"
                            />
                          ))}
                        </div>
                        <span className="dashboard-chart-month mt-2 block w-full min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-center text-[10px] leading-[1.4] tabular-nums text-[#b2c5d6] max-[760px]:text-[7px]">
                          {item.label}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {moneyFlowTooltip && (
                  <>
                    <span
                      className="pointer-events-none absolute z-[19] size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#2f6fa8] bg-[#080a0e] shadow-[0_0_0_3px_rgb(47_111_168_/_18%)]"
                      style={{
                        left: moneyFlowTooltip.anchorX,
                        top: moneyFlowTooltip.anchorY,
                      }}
                      aria-hidden="true"
                    />
                    {moneyFlowItems.map((item, itemIndex) =>
                      item.key === moneyFlowTooltip.itemKey ? (
                        <div
                          key={item.key}
                          id={`dashboard-money-flow-tooltip-${itemIndex}`}
                          className="dashboard-money-flow-tooltip pointer-events-none absolute z-[20] rounded-[14px] border border-[#293440] bg-[#11161d] p-3 text-[#fffffa] shadow-[0_18px_42px_rgb(0_0_0_/_48%),0_4px_12px_rgb(0_0_0_/_24%)]"
                          style={{
                            left: moneyFlowTooltip.left,
                            top: moneyFlowTooltip.top,
                            width: moneyFlowTooltip.width,
                          }}
                          role="tooltip"
                        >
                          <span className="mb-[9px] inline-flex max-w-full overflow-hidden text-ellipsis whitespace-nowrap rounded-full bg-[#baff29] px-[10px] py-[4px] text-[9px] font-bold text-[#002a54]">
                            {item.title}
                          </span>
                          <div className="flex items-center justify-between gap-3 text-[10px]">
                            <span className="inline-flex items-center gap-[7px] text-[#b0c1d0]">
                              <span className="size-[7px] rounded-full bg-[#2f6fa8]" />
                              Pemasukan
                            </span>
                            <strong className="whitespace-nowrap font-semibold text-[#fffffa]">
                              {formatCurrency(item.income, currency)}
                            </strong>
                          </div>
                          <div className="mt-[7px] flex items-center justify-between gap-3 text-[10px]">
                            <span className="inline-flex items-center gap-[7px] text-[#b0c1d0]">
                              <span className="size-[7px] rounded-full bg-[#baff29]" />
                              Pengeluaran
                            </span>
                            <strong className="whitespace-nowrap font-semibold text-[#fffffa]">
                              {formatCurrency(item.expense, currency)}
                            </strong>
                          </div>
                          {item.space > 0 && (
                            <div className="mt-[7px] flex items-center justify-between gap-3 text-[10px]">
                              <span className="inline-flex items-center gap-[7px] text-[#b0c1d0]">
                                <span className="size-[7px] rounded-full bg-[#91a9bc]" />
                                Alokasi
                              </span>
                              <strong className="whitespace-nowrap font-semibold text-[#fffffa]">
                                {formatCurrency(item.space, currency)}
                              </strong>
                            </div>
                          )}
                        </div>
                      ) : null,
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </article>
        <article
          className="dashboard-panel dashboard-remaining-panel flex min-h-[315px] min-w-0 flex-col gap-0 rounded-2xl border border-[#164d7c] bg-[#073a68] p-[14px] shadow-none min-[1051px]:min-h-[350px] max-[560px]:min-h-[290px]"
          data-dashboard-entrance
          aria-labelledby="dashboard-remaining-title"
        >
          <div className="dashboard-panel-heading flex min-h-5 items-center justify-between gap-[10px]">
            <div>
              <h3
                className="m-0 text-sm font-semibold text-[#fffffa]"
                id="dashboard-remaining-title"
              >
                Remaining Monthly
              </h3>
            </div>
            <Link
              className="dashboard-panel-link ml-auto inline-flex shrink-0 items-center gap-[5px] whitespace-nowrap text-[10px] font-medium text-[#d2dfeb] no-underline hover:text-[#fffffa]"
              to="/budgets"
            >
              Budget setting <span aria-hidden="true">→</span>
            </Link>
          </div>

          <div className="dashboard-remaining-main mt-5 flex items-center justify-between gap-[10px] max-[560px]:items-start">
            <div className="flex min-w-0 flex-col gap-[3px]">
              <strong className="dashboard-remaining-percent block text-5xl font-normal leading-none tracking-[-0.06em] text-[#fffffa]">
                {budgetTotals.remainingPercentage === null
                  ? "—"
                  : formatPercent(budgetTotals.remainingPercentage)}
              </strong>
              <span className="dashboard-remaining-percent-caption mt-[3px] block text-[9px] leading-[1.35] text-[#b2c5d6]">
                Monthly budget remaining
              </span>
              <div className="dashboard-reference-additional-stat mt-[9px] flex items-center gap-[5px] whitespace-nowrap text-[9px] text-[#b2c5d6]">
                <span aria-hidden="true">◈</span>
                <span>Additional AVG</span>
                <strong
                  className={
                    budgetUsageChange === null
                      ? "is-muted text-[#b2c5d6]"
                      : budgetUsageChange > 0
                        ? "is-negative text-[#c16b54]"
                        : "is-positive text-[#fffffa]"
                  }
                >
                  {budgetUsageChange === null
                    ? "—"
                    : `${budgetUsageChange > 0 ? "+" : ""}${budgetUsageChange.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`}
                </strong>
              </div>
            </div>
            <p className="dashboard-remaining-copy m-0 max-w-[150px] text-[10px] leading-[1.55] text-right text-[#d2dfeb]">
              {!budgetLoaded || budgetTotals.totalBudget <= 0
                ? "Tetapkan anggaran bulanan untuk mulai memantau kesehatan pengeluaran Anda."
                : budgetTotals.usagePercentage !== null &&
                    budgetTotals.usagePercentage > 100
                  ? "Pengeluaran telah melampaui total alokasi. Tinjau kembali prioritas dan penyesuaian anggaran Anda."
                  : budgetTotals.usagePercentage !== null &&
                      budgetTotals.usagePercentage >= 80
                    ? "Anggaran mulai mendekati batas. Pertahankan pengeluaran pada kategori prioritas hingga akhir periode."
                    : budgetTotals.usagePercentage !== null &&
                        budgetTotals.usagePercentage <= 50
                      ? "Kondisi anggaran terjaga dengan baik. Penggunaan masih terkendali dan sebagian besar alokasi belum terealisasi."
                      : "Penggunaan anggaran masih terkendali. Pantau pengeluaran secara berkala agar tetap sesuai rencana."}
            </p>
          </div>

          <div className="dashboard-reference-budget-tiles dashboard-reference-budget-tiles--top-budgets mt-auto grid h-[170px] grid-cols-3 items-end gap-1 pt-[9px] max-[560px]:h-[160px]">
            {topBudgetAllocations.length > 0 ? (
              topBudgetAllocations.map((budget, index) => {
                const usage = Math.max(0, toAmount(budget.usagePercentage));
                const cappedUsage = Math.min(100, usage);
                return (
                  <div
                    className={`dashboard-reference-budget-tile dashboard-reference-budget-tile--top-${index + 1} relative flex min-h-[104px] min-w-0 flex-col justify-start gap-[3px] overflow-hidden rounded-[9px] p-[9px_8px] ${index === 0 ? "bg-[#164d7c] text-[#f5f7f3]" : index === 1 ? "bg-[#baff29] text-[#002a54]" : "bg-[#073a68] text-[#f5f7f3]"} max-[560px]:p-[8px_6px]`}
                    key={budget.budgetId}
                    style={{ height: `${66 + cappedUsage * 0.34}%` }}
                  >
                    <strong className="text-[clamp(15px,1.4vw,19px)] font-medium leading-[1.1]">
                      {formatPercent(usage)}
                    </strong>
                    <span
                      className="overflow-hidden text-ellipsis whitespace-nowrap text-[10px] font-semibold"
                      title={budget.categoryName}
                    >
                      {budget.categoryName}
                    </span>
                    <small
                      className={`mt-auto overflow-hidden border-t border-white/20 pt-[5px] text-[8px] leading-[1.35] text-ellipsis whitespace-nowrap ${index === 1 ? "border-[#002a54]/[0.18]" : ""}`}
                    >
                      {formatCompactCurrency(budget.actualAmount, currency)} /{" "}
                      {formatCompactCurrency(budget.budgetAmount, currency)}
                    </small>
                    <div
                      className={`dashboard-reference-budget-track mt-[5px] h-[3px] rounded bg-[#164d7c]/20 ${index === 1 ? "bg-[#002a54]/[0.18]" : ""}`}
                    >
                      <i
                        className={`block h-full rounded-[inherit] bg-[#073a68] ${index === 1 ? "bg-[#002a54]" : ""}`}
                        style={{ width: `${cappedUsage}%` }}
                      />
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="dashboard-remaining-no-budgets col-span-full grid place-items-center rounded-[9px] border border-dashed border-[#164d7c] p-3 text-center text-[8px] text-[#b2c5d6]">
                {budgetLoaded
                  ? "Belum ada alokasi anggaran untuk periode ini."
                  : "Memuat alokasi anggaran…"}
              </div>
            )}
          </div>
        </article>
      </section>

      <section className="dashboard-transaction-modules-grid grid w-full min-w-0 grid-cols-[minmax(0,1.65fr)_minmax(300px,0.95fr)] items-stretch gap-3 max-[1050px]:grid-cols-1">
        <section
          className="dashboard-panel dashboard-recent-transactions min-w-0 self-stretch overflow-hidden rounded-2xl border border-[#164d7c] bg-[#073a68] p-0 shadow-none"
          data-dashboard-entrance
          aria-labelledby="dashboard-recent-transactions-title"
        >
          <div className="dashboard-panel-heading dashboard-recent-heading flex min-h-[46px] items-center justify-between gap-[10px] border-b border-[#164d7c] px-[14px]">
            <div>
              <h3
                className="m-0 text-sm font-semibold text-[#fffffa]"
                id="dashboard-recent-transactions-title"
              >
                Transaction History
              </h3>
              <p className="hidden">
                Lima transaksi terbaru dari aktivitas keuangan Anda.
              </p>
            </div>
            <Link
              className="dashboard-panel-link inline-flex shrink-0 items-center gap-1.5 text-[10px] font-bold text-[#fffffa] no-underline hover:text-[#fffffa]"
              to="/transactions"
            >
              Semua transaksi <span aria-hidden="true">→</span>
            </Link>
          </div>

          <div className="dashboard-recent-table-wrap w-full overflow-x-auto">
            <table className="dashboard-recent-table w-full min-w-[680px] border-collapse text-left">
              <thead>
                <tr>
                  <th className="h-9 whitespace-nowrap border-b border-[#164d7c] bg-[#073a68] px-3 text-[11px] font-semibold text-[#d2dfeb] align-middle">
                    Name
                  </th>
                  <th className="h-9 whitespace-nowrap border-b border-[#164d7c] bg-[#073a68] px-3 text-[11px] font-semibold text-[#d2dfeb] align-middle">
                    Date
                  </th>
                  <th className="h-9 whitespace-nowrap border-b border-[#164d7c] bg-[#073a68] px-3 text-[11px] font-semibold text-[#d2dfeb] align-middle">
                    Transaction
                  </th>
                  <th className="h-9 whitespace-nowrap border-b border-[#164d7c] bg-[#073a68] px-3 text-[11px] font-semibold text-[#d2dfeb] align-middle">
                    Amount
                  </th>
                  <th className="h-9 whitespace-nowrap border-b border-[#164d7c] bg-[#073a68] px-3 text-[11px] font-semibold text-[#d2dfeb] align-middle">
                    Status
                  </th>
                  <th className="h-9 whitespace-nowrap border-b border-[#164d7c] bg-[#073a68] px-3 text-[11px] font-semibold text-[#d2dfeb] align-middle">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {recentTransactionsLoading ? (
                  <tr>
                    <td
                      className="h-11 whitespace-nowrap border-b border-[#164d7c] px-3 text-xs text-[#d2dfeb] align-middle last:border-b-0"
                      colSpan={6}
                    >
                      <div
                        className="dashboard-recent-state px-3 py-6 text-center text-[#b2c5d6]"
                        role="status"
                      >
                        Memuat transaksi terbaru…
                      </div>
                    </td>
                  </tr>
                ) : recentTransactionsError ? (
                  <tr>
                    <td
                      className="h-11 whitespace-nowrap border-b border-[#164d7c] px-3 text-xs text-[#d2dfeb] align-middle last:border-b-0"
                      colSpan={6}
                    >
                      <div
                        className="dashboard-recent-state dashboard-recent-state--error px-3 py-6 text-center text-[#c56f63]"
                        role="status"
                      >
                        {recentTransactionsError}
                      </div>
                    </td>
                  </tr>
                ) : recentTransactions.length === 0 ? (
                  <tr>
                    <td
                      className="h-11 whitespace-nowrap border-b border-[#164d7c] px-3 text-xs text-[#d2dfeb] align-middle last:border-b-0"
                      colSpan={6}
                    >
                      <div className="dashboard-recent-state px-3 py-6 text-center text-[#b2c5d6]">
                        Belum ada transaksi aktif.
                      </div>
                    </td>
                  </tr>
                ) : (
                  recentTransactions.map((transaction) => {
                    const typeLabel =
                      transaction.type === "INCOME"
                        ? "Pemasukan"
                        : transaction.type === "EXPENSE"
                          ? "Pengeluaran"
                          : "Transfer";
                    const category = transaction.categoryId
                      ? transactionCategories.find(
                          (item) => item.id === transaction.categoryId,
                        )
                      : undefined;
                    const CategoryIcon = category
                      ? (CATEGORY_ICON_MAP[category.icon ?? ""] ?? Tag)
                      : Tag;
                    const categoryColor =
                      category?.color &&
                      /^#[0-9A-Fa-f]{6}$/.test(category.color)
                        ? category.color
                        : undefined;
                    const dateLabel = new Intl.DateTimeFormat("id-ID", {
                      day: "2-digit",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZone: "Asia/Jakarta",
                    }).format(new Date(transaction.transactionDate));
                    return (
                      <tr
                        className="transition-colors duration-[120ms] hover:bg-[#164d7c]"
                        key={transaction.id}
                      >
                        <td className="h-11 whitespace-nowrap border-b border-[#164d7c] px-3 text-xs text-[#d2dfeb] align-middle last:border-b-0">
                          <div className="dashboard-recent-name flex min-w-[160px] items-center gap-[9px]">
                            <span
                              className={`dashboard-recent-type-icon dashboard-recent-type-icon--${transaction.type.toLowerCase()} grid size-[25px] shrink-0 place-items-center rounded-[7px] bg-[#164d7c] font-extrabold text-[#fffffa] ${transaction.type === "EXPENSE" ? "bg-[#baff29] text-[#002a54]" : transaction.type === "TRANSFER" ? "bg-[#164d7c] text-[#b2c5d6]" : ""}`}
                              style={
                                transaction.type !== "TRANSFER" && categoryColor
                                  ? {
                                      color: categoryColor,
                                      backgroundColor: `${categoryColor}14`,
                                    }
                                  : undefined
                              }
                              aria-hidden="true"
                            >
                              {transaction.type === "TRANSFER" ? (
                                "⇄"
                              ) : (
                                <CategoryIcon size={15} strokeWidth={1.9} />
                              )}
                            </span>
                            <strong className="max-w-[220px] overflow-hidden text-ellipsis text-[12px] text-[#fffffa]">
                              {transaction.description?.trim() || typeLabel}
                            </strong>
                          </div>
                        </td>
                        <td className="h-11 whitespace-nowrap border-b border-[#164d7c] px-3 text-xs text-[#d2dfeb] align-middle last:border-b-0">
                          {dateLabel}
                        </td>
                        <td className="h-11 whitespace-nowrap border-b border-[#164d7c] px-3 text-xs text-[#d2dfeb] align-middle last:border-b-0">
                          <span
                            className={`dashboard-recent-type dashboard-recent-type--${transaction.type.toLowerCase()} inline-flex items-center rounded-md bg-[#164d7c] px-[7px] py-1 text-[10px] font-semibold text-[#fffffa] ${
                              transaction.type === "EXPENSE"
                                ? "bg-[#baff29] !text-[#002a54]"
                                : transaction.type === "TRANSFER"
                                  ? "bg-[#164d7c] text-[#b2c5d6]"
                                  : ""
                            }`}
                          >
                            {typeLabel}
                          </span>
                        </td>
                        <td className="h-11 whitespace-nowrap border-b border-[#164d7c] px-3 text-xs text-[#d2dfeb] align-middle last:border-b-0">
                          <strong
                            className={`dashboard-recent-amount dashboard-recent-amount--${transaction.type.toLowerCase()} text-[12px] text-[#fffffa] tabular-nums ${transaction.type === "INCOME" ? "text-[#fffffa]" : transaction.type === "EXPENSE" ? "text-[#fffffa]" : ""}`}
                          >
                            {transaction.type === "INCOME"
                              ? "+"
                              : transaction.type === "EXPENSE"
                                ? "−"
                                : ""}
                            {formatCurrency(
                              transaction.amount,
                              transaction.currency,
                            )}
                          </strong>
                        </td>
                        <td className="h-11 whitespace-nowrap border-b border-[#164d7c] px-3 text-xs text-[#d2dfeb] align-middle last:border-b-0">
                          <span
                            className={`dashboard-recent-status dashboard-recent-status--${transaction.status.toLowerCase()} inline-flex items-center rounded-md bg-[#164d7c] px-[7px] py-1 text-[10px] font-semibold text-[#fffffa] ${
                              transaction.status === "VOIDED"
                                ? "bg-[#fff1f1] text-[#ae4b4b]"
                                : ""
                            }`}
                          >
                            {transaction.status === "ACTIVE"
                              ? "Aktif"
                              : transaction.status === "VOIDED"
                                ? "Dibatalkan"
                                : transaction.status}
                          </span>
                        </td>
                        <td className="h-11 whitespace-nowrap border-b border-[#164d7c] px-3 text-xs text-[#d2dfeb] align-middle last:border-b-0">
                          <Link
                            className="dashboard-recent-action text-[10px] font-bold text-[#fffffa] no-underline hover:text-[#baff29] hover:underline"
                            to={`/transactions/${encodeURIComponent(transaction.id)}`}
                            aria-label={`Lihat transaksi ${transaction.description || typeLabel}`}
                          >
                            Detail <span aria-hidden="true">→</span>
                          </Link>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section
          className="dashboard-module-section min-w-0 self-stretch"
          aria-label="Transaksi berulang"
        >
          <RecurringPerformanceSection />
        </section>
      </section>
    </main>
  );
}
