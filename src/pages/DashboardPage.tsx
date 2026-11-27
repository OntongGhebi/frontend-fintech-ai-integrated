import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Tag } from "lucide-react";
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
  const [granularCashFlow, setGranularCashFlow] =
    useState<DashboardCashFlowResponse | null>(null);
  const [granularCashFlowLoading, setGranularCashFlowLoading] = useState(false);
  const [granularCashFlowError, setGranularCashFlowError] = useState<
    string | null
  >(null);
  const now = new Date();
  const [periodMode, setPeriodMode] = useState<"month" | "custom">("month");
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

  const handleApplyCustomRange = () => {
    if (!hasValidCustomRange) {
      setPeriodError("Tanggal mulai tidak boleh melebihi tanggal akhir.");
      return;
    }

    setPeriodError(null);
    setAppliedCustomRange({
      startDate: customStartDate,
      endDate: customEndDate,
    });
    setPeriodMode("custom");
  };

  const handleSelectMonth = (month: string) => {
    setSelectedMonth(month);
    setPeriodMode("month");
    setPeriodError(null);
  };

  const handleSelectYear = (year: string) => {
    setSelectedYear(year);
    setPeriodMode("month");
    setPeriodError(null);
  };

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
      className="dashboard-page flex w-full min-w-0 flex-col gap-[9px] text-[13px] leading-[1.5] text-[#202823] [&_svg]:shrink-0 [&_h1]:[overflow-wrap:anywhere] [&_h2]:[overflow-wrap:anywhere] [&_h3]:[overflow-wrap:anywhere] [&_h4]:[overflow-wrap:anywhere] [&_p]:[overflow-wrap:anywhere]"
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
            className="shrink-0 cursor-pointer border-0 bg-transparent py-1 text-xs font-bold text-[#a33f38] focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-[#347b67] disabled:cursor-wait disabled:opacity-[0.62]"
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
          className="dashboard-balance-card dashboard-reference-card relative flex min-h-[231px] min-w-0 flex-col overflow-hidden rounded-[17px] border border-[#ededed] bg-white p-[14px] text-[#171a18] shadow-none min-[821px]:max-[1050px]:col-span-full max-[560px]:min-h-[205px]"
          data-dashboard-entrance
        >
          <div className="dashboard-reference-card-top flex min-h-[15px] items-center justify-between gap-[5px] text-xs font-semibold text-[#252b27] max-[420px]:items-start max-[420px]:flex-col">
            <span>My Balance</span>
            <div
              className="dashboard-inline-period inline-flex min-w-0 items-center justify-end gap-1 max-[1100px]:flex-wrap max-[640px]:justify-end max-[420px]:w-full max-[420px]:justify-start"
              aria-label="Periode dashboard"
            >
              <label className="dashboard-inline-period-mode inline-flex min-w-0">
                <span className="sr-only">Jenis periode</span>
                <select
                  className="h-[25px] w-auto min-w-0 max-w-[82px] rounded-md border border-[#ecefec] bg-white px-[5px] py-[2px] text-[9px] leading-none text-[#626b65] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8bb8a2] max-[640px]:h-[27px] max-[640px]:text-[10px]"
                  aria-label="Jenis periode analitik"
                  value={periodMode}
                  onChange={(event) => {
                    setPeriodMode(event.target.value as "month" | "custom");
                    setPeriodError(null);
                  }}
                >
                  <option value="month">Bulanan</option>
                  <option value="custom">Kustom</option>
                </select>
              </label>
              {periodMode === "month" ? (
                <>
                  <label className="inline-flex min-w-0">
                    <span className="sr-only">Pilih bulan</span>
                    <select
                      className="h-[25px] w-auto min-w-0 max-w-full rounded-md border border-[#ecefec] bg-white px-[5px] py-[2px] text-[9px] leading-none text-[#626b65] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8bb8a2] max-[640px]:h-[27px] max-[640px]:text-[10px]"
                      aria-label="Pilih bulan"
                      value={selectedMonth}
                      onChange={(event) => setSelectedMonth(event.target.value)}
                    >
                      {Array.from({ length: 12 }, (_, index) => (
                        <option key={index} value={String(index)}>
                          {new Intl.DateTimeFormat("id-ID", {
                            month: "short",
                          }).format(new Date(2026, index, 1))}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="inline-flex min-w-0">
                    <span className="sr-only">Pilih tahun</span>
                    <select
                      className="h-[25px] w-auto min-w-0 max-w-full rounded-md border border-[#ecefec] bg-white px-[5px] py-[2px] text-[9px] leading-none text-[#626b65] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8bb8a2] max-[640px]:h-[27px] max-[640px]:text-[10px]"
                      aria-label="Pilih tahun"
                      value={selectedYear}
                      onChange={(event) => setSelectedYear(event.target.value)}
                    >
                      {Array.from(
                        { length: 8 },
                        (_, index) => now.getFullYear() - 5 + index,
                      ).map((year) => (
                        <option key={year} value={String(year)}>
                          {year}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              ) : (
                <>
                  <label className="inline-flex min-w-0">
                    <span className="sr-only">Tanggal mulai</span>
                    <input
                      className="h-[25px] w-auto min-w-0 max-w-full rounded-md border border-[#ecefec] bg-white px-[5px] py-[2px] text-[9px] leading-none text-[#626b65] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8bb8a2] max-[640px]:h-[27px] max-[640px]:text-[10px]"
                      aria-label="Tanggal mulai"
                      type="date"
                      value={customStartDate}
                      max={customEndDate || undefined}
                      onChange={(event) =>
                        setCustomStartDate(event.target.value)
                      }
                    />
                  </label>
                  <span
                    className="dashboard-inline-period-separator text-[10px] text-[#9aa19c]"
                    aria-hidden="true"
                  >
                    –
                  </span>
                  <label className="inline-flex min-w-0">
                    <span className="sr-only">Tanggal akhir</span>
                    <input
                      className="h-[25px] w-auto min-w-0 max-w-full rounded-md border border-[#ecefec] bg-white px-[5px] py-[2px] text-[9px] leading-none text-[#626b65] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8bb8a2] max-[640px]:h-[27px] max-[640px]:text-[10px]"
                      aria-label="Tanggal akhir"
                      type="date"
                      value={customEndDate}
                      min={customStartDate || undefined}
                      onChange={(event) => setCustomEndDate(event.target.value)}
                    />
                  </label>
                  <button
                    className="min-h-[25px] cursor-pointer whitespace-nowrap rounded-md border border-[#e8eee9] bg-[#f7faf7] px-1.5 py-[2px] text-[9px] font-semibold text-[#397e6d] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8bb8a2]"
                    type="button"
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
                    }}
                  >
                    Terapkan
                  </button>
                </>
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
            <span className="dashboard-reference-muted block text-[10px] font-normal text-[#777e79]">
              Total balance
            </span>
            {isLoading && !overview ? (
              <strong
                className="dashboard-reference-balance-value mt-[3px] mb-[13px] block max-w-full overflow-hidden text-ellipsis whitespace-nowrap text-[clamp(25px,2.35vw,37px)] font-medium leading-[1.1] tracking-[-0.055em] text-[#171a18] tabular-nums"
                aria-busy
              >
                Memuat…
              </strong>
            ) : overview ? (
              <AnimatedCurrencyValue
                className="dashboard-reference-balance-value mt-[3px] mb-[13px] block max-w-full overflow-hidden text-ellipsis whitespace-nowrap text-[clamp(25px,2.35vw,37px)] font-medium leading-[1.1] tracking-[-0.055em] text-[#171a18] tabular-nums"
                amount={overview.totalCurrentBalance}
                currency={currency}
              />
            ) : (
              <strong className="dashboard-reference-balance-value mt-[3px] mb-[13px] block max-w-full overflow-hidden text-ellipsis whitespace-nowrap text-[clamp(25px,2.35vw,37px)] font-medium leading-[1.1] tracking-[-0.055em] text-[#171a18] tabular-nums">
                —
              </strong>
            )}
            <div className="dashboard-reference-mini-stat mt-[6px] inline-flex min-h-[22px] min-w-0 items-center gap-[5px] whitespace-nowrap rounded-[7px] bg-[#f8f9f8] px-[7px] py-[3px] text-[10px] leading-[1.3] text-[#777e79]">
              <span
                className="dashboard-reference-mini-icon inline-grid size-[13px] shrink-0 place-items-center text-xs text-[#8d9290]"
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
            <div className="dashboard-reference-mini-stat mt-[6px] inline-flex min-h-[22px] min-w-0 items-center gap-[5px] whitespace-nowrap rounded-[7px] bg-[#f8f9f8] px-[7px] py-[3px] text-[10px] leading-[1.3] text-[#777e79]">
              <span
                className="dashboard-reference-mini-icon inline-grid size-[13px] shrink-0 place-items-center text-xs text-[#8d9290]"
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
          className="dashboard-stat-card dashboard-stat-card--lime dashboard-reference-card dashboard-reference-income-card relative flex min-h-[231px] min-w-0 flex-col overflow-hidden rounded-[17px] border border-[#ededed] bg-white p-[14px] text-[#171a18] shadow-none max-[560px]:min-h-[205px]"
          data-dashboard-entrance
        >
          <div className="dashboard-reference-card-top flex min-h-[15px] items-center justify-between gap-[5px] text-xs font-semibold text-[#252b27] max-[420px]:items-start max-[420px]:flex-col">
            <span>My Income</span>
            <span className="dashboard-reference-card-date inline-flex items-center gap-[5px] whitespace-nowrap text-[9px] font-medium text-[#555b57]">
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
              <span className="dashboard-reference-muted block text-[10px] font-normal text-[#777e79]">
                Total income
              </span>
              {summary ? (
                <AnimatedCurrencyValue
                  className="dashboard-reference-income-value mt-1 block max-w-full overflow-hidden text-ellipsis whitespace-nowrap text-[clamp(20px,2vw,29px)] font-medium tracking-[-0.05em] text-[#171a18]"
                  amount={summary.totalIncome}
                  currency={currency}
                />
              ) : (
                <strong className="dashboard-reference-income-value mt-1 block max-w-full overflow-hidden text-ellipsis whitespace-nowrap text-[clamp(20px,2vw,29px)] font-medium tracking-[-0.05em] text-[#171a18]">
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
                    className="min-h-[3px] w-[6px] rounded-t-[2px] bg-[#d9f0d9] nth-[3n]:bg-[#b5e5b4] nth-[3n+2]:bg-[#c6ebbd]"
                    style={{ height: `${Math.max(8, (amount / peak) * 100)}%` }}
                  />
                );
              })}
            </div>
          </div>

          <div className="dashboard-reference-income-stats flex flex-wrap gap-2 border-b border-[#f1f1f1] pb-[10px]">
            <div className="dashboard-reference-mini-stat inline-flex min-h-[22px] min-w-0 items-center gap-[5px] whitespace-nowrap rounded-[7px] bg-[#f8f9f8] px-[7px] py-[3px] text-[10px] leading-[1.3] text-[#777e79]">
              <span
                className="dashboard-reference-mini-icon inline-grid size-[13px] shrink-0 place-items-center text-xs text-[#8d9290]"
                aria-hidden="true"
              >
                ↗
              </span>
              <span>Change</span>
              <strong
                className={
                  incomeComparison && incomeComparison.difference < 0
                    ? "is-negative text-[#df7a83]"
                    : "text-[#42a982]"
                }
              >
                {incomeComparison?.percentage === null || !incomeComparison
                  ? "—"
                  : `${incomeComparison.difference > 0 ? "+" : ""}${formatPercent(incomeComparison.percentage)}`}
              </strong>
            </div>
            <div className="dashboard-reference-mini-stat inline-flex min-h-[22px] min-w-0 items-center gap-[5px] whitespace-nowrap rounded-[7px] bg-[#f8f9f8] px-[7px] py-[3px] text-[10px] leading-[1.3] text-[#777e79]">
              <span
                className="dashboard-reference-mini-icon inline-grid size-[13px] shrink-0 place-items-center text-xs text-[#8d9290]"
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
                  className="flex min-w-0 flex-col gap-[2px] border-l-2 border-[#d6eaa2] pl-2 first:border-l-[#c9dfcf] nth-[3n]:border-l-[#b5e5b4]"
                  key={category.categoryId}
                >
                  <span
                    className="overflow-hidden text-ellipsis whitespace-nowrap text-[10px] text-[#929894]"
                    title={category.categoryName}
                  >
                    {category.categoryName}
                  </span>
                  <strong className="overflow-hidden text-ellipsis whitespace-nowrap text-[10px] font-medium text-[#29342d]">
                    {formatCompactCurrency(category.totalAmount, currency)}
                  </strong>
                </div>
              ))
            ) : (
              <p className="col-span-full m-0 text-[10px] text-[#929894]">
                {isLoading
                  ? "Memuat kategori…"
                  : "Belum ada kategori pemasukan"}
              </p>
            )}
          </div>
        </article>

        <article
          className="dashboard-stat-card dashboard-stat-card--coral dashboard-reference-card dashboard-reference-expense-card relative flex min-h-[231px] min-w-0 flex-col overflow-hidden rounded-[17px] border border-[#ededed] bg-white p-[14px] text-[#171a18] shadow-none min-[561px]:max-[820px]:col-span-full max-[560px]:min-h-[205px]"
          data-dashboard-entrance
        >
          {summary ? (
            <AnimatedCurrencyValue
              className="dashboard-reference-expense-value mb-[3px] block max-w-full overflow-hidden text-ellipsis whitespace-nowrap text-[clamp(25px,2.3vw,36px)] font-medium tracking-[-0.055em] text-[#171a18]"
              amount={summary.totalExpense}
              currency={currency}
            />
          ) : (
            <strong className="dashboard-reference-expense-value mb-[3px] block max-w-full overflow-hidden text-ellipsis whitespace-nowrap text-[clamp(25px,2.3vw,36px)] font-medium tracking-[-0.055em] text-[#171a18]">
              —
            </strong>
          )}
          <span className="dashboard-reference-muted block text-[10px] font-normal text-[#777e79]">
            Total expense
          </span>

          <div className="dashboard-reference-expense-stats mt-[10px] flex flex-wrap gap-[6px]">
            <div className="dashboard-reference-mini-stat inline-flex min-h-[22px] min-w-0 items-center gap-[5px] whitespace-nowrap rounded-[7px] bg-[#f8f9f8] px-[7px] py-[3px] text-[10px] leading-[1.3] text-[#777e79]">
              <span
                className="dashboard-reference-mini-icon inline-grid size-[13px] shrink-0 place-items-center text-xs text-[#8d9290]"
                aria-hidden="true"
              >
                ↗
              </span>
              <span>Change</span>
              <strong
                className={
                  expenseComparison && expenseComparison.difference < 0
                    ? "is-negative text-[#df7a83]"
                    : "text-[#42a982]"
                }
              >
                {expenseComparison?.percentage === null || !expenseComparison
                  ? "—"
                  : `${expenseComparison.difference > 0 ? "+" : ""}${formatPercent(expenseComparison.percentage)}`}
              </strong>
            </div>
            <div className="dashboard-reference-mini-stat inline-flex min-h-[22px] min-w-0 items-center gap-[5px] whitespace-nowrap rounded-[7px] bg-[#f8f9f8] px-[7px] py-[3px] text-[10px] leading-[1.3] text-[#777e79]">
              <span
                className="dashboard-reference-mini-icon inline-grid size-[13px] shrink-0 place-items-center text-xs text-[#8d9290]"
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

          <div className="dashboard-reference-meter-labels mb-[6px] mt-4 flex justify-between text-[8px] text-[#737975]">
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
                  className={`h-full rounded-[10px] ${index < Math.ceil(percentage / (100 / 24)) ? "filled bg-[#a6d82d]" : "bg-[#f0f5df]"}`}
                />
              );
            })}
          </div>
          <div className="dashboard-reference-expense-footer mt-3 flex justify-between gap-2 text-[10px] text-[#727975]">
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
          className="dashboard-panel dashboard-money-flow flex min-h-[315px] min-w-0 flex-col rounded-2xl border border-[#ededed] bg-white p-[14px] shadow-none min-[1051px]:min-h-[350px]"
          data-dashboard-entrance
          aria-labelledby="dashboard-money-flow-title"
        >
          <div className="dashboard-panel-heading dashboard-panel-heading--money-flow flex min-h-5 items-center justify-between gap-[10px] max-[760px]:items-start max-[760px]:flex-col">
            <div className="dashboard-money-flow-title">
              <h3
                className="m-0 text-[11px] font-semibold text-[#292e2b]"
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
                <span className="inline-flex min-w-0 items-center gap-[5px] whitespace-nowrap text-[10px] text-[#858b87]">
                  <i
                    className="dashboard-legend-dot dashboard-legend-dot--income size-[9px] shrink-0 rounded-[3px] bg-[#397e6d]"
                    aria-hidden="true"
                  />
                  Income
                </span>

                <span className="inline-flex min-w-0 items-center gap-[5px] whitespace-nowrap text-[10px] text-[#858b87]">
                  <i
                    className="dashboard-legend-dot dashboard-legend-dot--expense size-[9px] shrink-0 rounded-[3px] bg-[#a6d82d]"
                    aria-hidden="true"
                  />
                  Expense
                </span>

                <span className="inline-flex min-w-0 items-center gap-[5px] whitespace-nowrap text-[10px] text-[#858b87]">
                  <i
                    className="dashboard-legend-dot dashboard-legend-dot--space size-[9px] shrink-0 rounded-[3px] border border-[#dcebe3] bg-[repeating-linear-gradient(145deg,#eff7f2_0_3px,#e4f0e9_3px_5px)]"
                    aria-hidden="true"
                  />
                  Space
                </span>
              </div>

              {periodMode === "month" ? (
                <label className="dashboard-period-select dashboard-granularity-select min-w-0 flex-[0_0_auto]">
                  <span className="sr-only">
                    Granularitas grafik Money Flow
                  </span>
                  <select
                    className="min-h-[27px] min-w-[82px] max-w-[96px] cursor-pointer rounded-md border-0 bg-[#f8f9f8] px-[7px] py-[3px] text-[9px] font-semibold text-[#555d58] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#347b67]"
                    aria-label="Granularitas grafik Money Flow"
                    defaultValue="WEEK"
                  >
                    <option value="WEEK">Weekly</option>
                  </select>
                </label>
              ) : (
                <label className="dashboard-period-select min-w-0 flex-[0_0_auto]">
                  <span className="sr-only">Rentang grafik</span>
                  <select
                    className="min-h-[27px] max-w-[145px] cursor-pointer rounded-md border-0 bg-[#f8f9f8] px-[7px] py-[3px] text-[9px] font-semibold text-[#555d58] outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#347b67]"
                    value={selectedPeriod}
                    onChange={(event) =>
                      setSelectedPeriod(event.target.value as "6" | "12")
                    }
                  >
                    <option value="6">6 bulan</option>
                    <option value="12">12 bulan</option>
                  </select>
                </label>
              )}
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
                  className="min-w-0 flex-1 animate-pulse rounded-t-[6px] bg-gradient-to-b from-[#f0f4ee] to-[#e6eee5] motion-reduce:animate-none"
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
              <strong className="mt-[11px] text-[13px] text-[#202823]">
                Grafik belum tersedia
              </strong>
              <p className="mt-[6px] max-w-[290px] text-xs leading-[1.65] text-[#849089]">
                {isMonthlyRange
                  ? granularCashFlowError
                  : (errorMessage ?? "Data grafik belum berhasil dimuat.")}
              </p>
            </div>
          ) : !hasMoneyFlowData ? (
            <div className="dashboard-empty-state flex min-h-[175px] flex-col items-center justify-center text-center">
              <span
                className="dashboard-empty-state-icon grid size-[38px] place-items-center rounded-[11px] bg-[#eaf5ef] text-xl text-[#347b67]"
                aria-hidden="true"
              >
                ↗
              </span>
              <strong className="mt-[11px] text-[13px] text-[#202823]">
                Belum ada aktivitas keuangan
              </strong>
              <p className="mt-[6px] max-w-[290px] text-xs leading-[1.65] text-[#849089]">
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
                className="dashboard-chart-plot relative h-[250px] w-full min-w-0 min-[1051px]:h-[280px] max-[760px]:h-[220px]"
                role="img"
                aria-label={
                  isMonthlyRange
                    ? `Grafik pemasukan dan pengeluaran secara mingguan, dengan total alokasi anggaran bulanan ${formatCurrency(activeMonthlySpace, currency)} sebagai referensi.`
                    : `Grafik perbandingan pemasukan, pengeluaran, dan total alokasi anggaran selama ${moneyFlowItems.length} bulan.`
                }
              >
                <div className="dashboard-chart-gridline dashboard-chart-gridline--one absolute inset-x-0 top-0 z-0 border-t border-dashed border-[#edf0ed] pointer-events-none" />
                <div className="dashboard-chart-gridline dashboard-chart-gridline--two absolute inset-x-0 top-1/2 z-0 border-t border-dashed border-[#edf0ed] pointer-events-none" />
                <div className="dashboard-chart-gridline dashboard-chart-gridline--three absolute inset-x-0 bottom-[27px] z-0 border-t border-solid border-[#edf0ed] pointer-events-none" />
                {isMonthlyRange && activeMonthlySpace > 0 && (
                  <div
                    className="dashboard-chart-space-reference absolute inset-x-0 z-[1] border-t-2 border-dashed border-[#b8cfc2] pointer-events-none"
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
                  {moneyFlowItems.map((item) => {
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

                    return (
                      <div
                        className="dashboard-chart-column flex h-full min-w-0 flex-col items-center justify-end gap-0"
                        key={item.key}
                      >
                        <div
                          className="dashboard-chart-bars dashboard-chart-bars--overlapped relative isolate block h-[calc(100%-17px)] w-full min-w-0 overflow-visible"
                          title={[
                            item.title,
                            `Pemasukan: ${formatCurrency(item.income, currency)}`,
                            `Pengeluaran: ${formatCurrency(item.expense, currency)}`,
                            `Alokasi anggaran bulanan: ${formatCurrency(item.space, currency)}`,
                          ].join(" — ")}
                        >
                          {item.space > 0 && (
                            <div
                              className="dashboard-chart-bar dashboard-chart-bar--space absolute bottom-0 left-1/2 block w-full max-w-none rounded-t-[8px] rounded-b-[5px] border border-[#dcebe3] bg-[repeating-linear-gradient(145deg,#f0f8f4_0_5px,#e7f2ed_5px_7px)] opacity-100 transition-[height,filter] duration-[220ms] hover:brightness-[1.04] [transform:translateX(-50%)] motion-reduce:transition-none"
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
                              className={`dashboard-chart-bar ${series.className} absolute bottom-0 left-1/2 block w-full max-w-none rounded-t-[8px] rounded-b-[5px] transition-[height,filter] duration-[220ms] hover:brightness-[1.04] [transform:translateX(-50%)] motion-reduce:transition-none ${series.key === "income" ? "bg-[#397e6d]" : "bg-[#a6d82d]"}`}
                              style={{
                                height: `${Math.min(88, Math.max(0, (series.value / moneyFlowScaleMaximum) * 100))}%`,
                                zIndex: index + 2,
                              }}
                              aria-hidden="true"
                            />
                          ))}
                        </div>
                        <span className="dashboard-chart-month mt-2 block w-full min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-center text-[8px] leading-[1.4] tabular-nums text-[#8d928e] max-[760px]:text-[7px]">
                          {item.label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </article>
        <article
          className="dashboard-panel dashboard-remaining-panel flex min-h-[315px] min-w-0 flex-col gap-0 rounded-2xl border border-[#ededed] bg-white p-[14px] shadow-none min-[1051px]:min-h-[350px] max-[560px]:min-h-[290px]"
          data-dashboard-entrance
          aria-labelledby="dashboard-remaining-title"
        >
          <div className="dashboard-panel-heading flex min-h-5 items-center justify-between gap-[10px]">
            <div>
              <h3
                className="m-0 text-[10px] font-semibold text-[#292e2b]"
                id="dashboard-remaining-title"
              >
                Remaining Monthly
              </h3>
            </div>
            <Link
              className="dashboard-panel-link ml-auto inline-flex shrink-0 items-center gap-[5px] whitespace-nowrap text-[10px] font-medium text-[#454d48] no-underline hover:text-[#347b67]"
              to="/budgets"
            >
              Budget setting <span aria-hidden="true">→</span>
            </Link>
          </div>

          <div className="dashboard-remaining-main mt-5 flex items-center justify-between gap-[10px] max-[560px]:items-start">
            <div className="flex min-w-0 flex-col gap-[3px]">
              <strong className="dashboard-remaining-percent block text-5xl font-normal leading-none tracking-[-0.06em] text-[#202722]">
                {budgetTotals.remainingPercentage === null
                  ? "—"
                  : formatPercent(budgetTotals.remainingPercentage)}
              </strong>
              <span className="dashboard-remaining-percent-caption mt-[3px] block text-[9px] leading-[1.35] text-[#858d87]">
                Monthly budget remaining
              </span>
              <div className="dashboard-reference-additional-stat mt-[9px] flex items-center gap-[5px] whitespace-nowrap text-[9px] text-[#777e79]">
                <span aria-hidden="true">◈</span>
                <span>Additional AVG</span>
                <strong
                  className={
                    budgetUsageChange === null
                      ? "is-muted text-[#8b928d]"
                      : budgetUsageChange > 0
                        ? "is-negative text-[#c16b54]"
                        : "is-positive text-[#268b68]"
                  }
                >
                  {budgetUsageChange === null
                    ? "—"
                    : `${budgetUsageChange > 0 ? "+" : ""}${budgetUsageChange.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`}
                </strong>
              </div>
            </div>
            <p className="dashboard-remaining-copy m-0 max-w-[150px] text-[10px] leading-[1.55] text-right text-[#525a55]">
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
                    className={`dashboard-reference-budget-tile dashboard-reference-budget-tile--top-${index + 1} relative flex min-h-[104px] min-w-0 flex-col justify-start gap-[3px] overflow-hidden rounded-[9px] p-[9px_8px] text-white ${index === 0 ? "bg-[#397e6d]" : index === 1 ? "bg-[#a6d82d] text-[#26351d]" : "bg-[#26b995]"} max-[560px]:p-[8px_6px]`}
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
                      className={`mt-auto overflow-hidden border-t border-white/20 pt-[5px] text-[8px] leading-[1.35] text-ellipsis whitespace-nowrap ${index === 1 ? "border-[#26351d]/[0.18]" : ""}`}
                    >
                      {formatCompactCurrency(budget.actualAmount, currency)} /{" "}
                      {formatCompactCurrency(budget.budgetAmount, currency)}
                    </small>
                    <div
                      className={`dashboard-reference-budget-track mt-[5px] h-[3px] rounded bg-white/25 ${index === 1 ? "bg-[#26351d]/[0.18]" : ""}`}
                    >
                      <i
                        className={`block h-full rounded-[inherit] bg-white ${index === 1 ? "bg-[#26351d]" : ""}`}
                        style={{ width: `${cappedUsage}%` }}
                      />
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="dashboard-remaining-no-budgets col-span-full grid place-items-center rounded-[9px] border border-dashed border-[#dce5de] p-3 text-center text-[8px] text-[#8b938d]">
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
          className="dashboard-panel dashboard-recent-transactions min-w-0 self-stretch overflow-hidden rounded-2xl border border-[#ededed] bg-white p-0 shadow-none"
          data-dashboard-entrance
          aria-labelledby="dashboard-recent-transactions-title"
        >
          <div className="dashboard-panel-heading dashboard-recent-heading flex min-h-[46px] items-center justify-between gap-[10px] border-b border-[#f0f0f0] px-[14px]">
            <div>
              <h3
                className="m-0 text-sm font-semibold text-[#292e2b]"
                id="dashboard-recent-transactions-title"
              >
                Transaction History
              </h3>
              <p className="hidden">
                Lima transaksi terbaru dari aktivitas keuangan Anda.
              </p>
            </div>
            <Link
              className="dashboard-panel-link inline-flex shrink-0 items-center gap-1.5 text-[10px] font-bold text-[#202823] no-underline hover:text-[#347b67]"
              to="/transactions"
            >
              Semua transaksi <span aria-hidden="true">→</span>
            </Link>
          </div>

          <div className="dashboard-recent-table-wrap w-full overflow-x-auto">
            <table className="dashboard-recent-table w-full min-w-[680px] border-collapse text-left">
              <thead>
                <tr>
                  <th className="h-9 whitespace-nowrap border-b border-[#ededed] bg-white px-3 text-[11px] font-semibold text-[#414843] align-middle">
                    Name
                  </th>
                  <th className="h-9 whitespace-nowrap border-b border-[#ededed] bg-white px-3 text-[11px] font-semibold text-[#414843] align-middle">
                    Date
                  </th>
                  <th className="h-9 whitespace-nowrap border-b border-[#ededed] bg-white px-3 text-[11px] font-semibold text-[#414843] align-middle">
                    Transaction
                  </th>
                  <th className="h-9 whitespace-nowrap border-b border-[#ededed] bg-white px-3 text-[11px] font-semibold text-[#414843] align-middle">
                    Amount
                  </th>
                  <th className="h-9 whitespace-nowrap border-b border-[#ededed] bg-white px-3 text-[11px] font-semibold text-[#414843] align-middle">
                    Status
                  </th>
                  <th className="h-9 whitespace-nowrap border-b border-[#ededed] bg-white px-3 text-[11px] font-semibold text-[#414843] align-middle">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {recentTransactionsLoading ? (
                  <tr>
                    <td
                      className="h-11 whitespace-nowrap border-b border-[#f0f0f0] px-3 text-xs text-[#626a65] align-middle last:border-b-0"
                      colSpan={6}
                    >
                      <div
                        className="dashboard-recent-state px-3 py-6 text-center text-[#849089]"
                        role="status"
                      >
                        Memuat transaksi terbaru…
                      </div>
                    </td>
                  </tr>
                ) : recentTransactionsError ? (
                  <tr>
                    <td
                      className="h-11 whitespace-nowrap border-b border-[#f0f0f0] px-3 text-xs text-[#626a65] align-middle last:border-b-0"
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
                      className="h-11 whitespace-nowrap border-b border-[#f0f0f0] px-3 text-xs text-[#626a65] align-middle last:border-b-0"
                      colSpan={6}
                    >
                      <div className="dashboard-recent-state px-3 py-6 text-center text-[#849089]">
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
                        className="transition-colors duration-[120ms] hover:bg-[#f8faf8]"
                        key={transaction.id}
                      >
                        <td className="h-11 whitespace-nowrap border-b border-[#f0f0f0] px-3 text-xs text-[#626a65] align-middle last:border-b-0">
                          <div className="dashboard-recent-name flex min-w-[160px] items-center gap-[9px]">
                            <span
                              className={`dashboard-recent-type-icon dashboard-recent-type-icon--${transaction.type.toLowerCase()} grid size-[25px] shrink-0 place-items-center rounded-[7px] bg-[#eff6f1] font-extrabold text-[#347b67] ${transaction.type === "EXPENSE" ? "bg-[#f4f7e8] text-[#7d9c2b]" : transaction.type === "TRANSFER" ? "bg-[#f0f3f5] text-[#687d8a]" : ""}`}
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
                            <strong className="max-w-[220px] overflow-hidden text-ellipsis text-[12px] text-[#202823]">
                              {transaction.description?.trim() || typeLabel}
                            </strong>
                          </div>
                        </td>
                        <td className="h-11 whitespace-nowrap border-b border-[#f0f0f0] px-3 text-xs text-[#626a65] align-middle last:border-b-0">
                          {dateLabel}
                        </td>
                        <td className="h-11 whitespace-nowrap border-b border-[#f0f0f0] px-3 text-xs text-[#626a65] align-middle last:border-b-0">
                          <span
                            className={`dashboard-recent-type dashboard-recent-type--${transaction.type.toLowerCase()} inline-flex items-center rounded-md bg-[#f1f7f3] px-[7px] py-1 text-[10px] font-semibold text-[#347b67] ${transaction.type === "EXPENSE" ? "bg-[#f5f8e9] text-[#78932d]" : transaction.type === "TRANSFER" ? "bg-[#f0f3f5] text-[#687d8a]" : ""}`}
                          >
                            {typeLabel}
                          </span>
                        </td>
                        <td className="h-11 whitespace-nowrap border-b border-[#f0f0f0] px-3 text-xs text-[#626a65] align-middle last:border-b-0">
                          <strong
                            className={`dashboard-recent-amount dashboard-recent-amount--${transaction.type.toLowerCase()} text-[12px] text-[#202823] tabular-nums ${transaction.type === "INCOME" ? "text-[#347b67]" : transaction.type === "EXPENSE" ? "text-[#a96659]" : ""}`}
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
                        <td className="h-11 whitespace-nowrap border-b border-[#f0f0f0] px-3 text-xs text-[#626a65] align-middle last:border-b-0">
                          <span
                            className={`dashboard-recent-status dashboard-recent-status--${transaction.status.toLowerCase()} inline-flex items-center rounded-md bg-[#f1f7f3] px-[7px] py-1 text-[10px] font-semibold text-[#347b67] ${transaction.status === "VOIDED" ? "bg-[#fff1f1] text-[#ae4b4b]" : ""}`}
                          >
                            {transaction.status === "ACTIVE"
                              ? "Aktif"
                              : transaction.status === "VOIDED"
                                ? "Dibatalkan"
                                : transaction.status}
                          </span>
                        </td>
                        <td className="h-11 whitespace-nowrap border-b border-[#f0f0f0] px-3 text-xs text-[#626a65] align-middle last:border-b-0">
                          <Link
                            className="dashboard-recent-action text-[10px] font-bold text-[#347b67] no-underline hover:text-[#225d4d] hover:underline"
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
