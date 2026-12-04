import type { CSSProperties, ReactNode } from "react";

import {
  Area,
  AreaChart,
} from "../charts/area-chart";
import { AreaChartLoading } from "../charts/area-chart-loading";
import { ChartTooltip } from "../charts/tooltip/chart-tooltip";
import { Grid } from "../charts/grid";
import { XAxis } from "../charts/x-axis";
import { Ring } from "../charts/ring";
import { RingCenter } from "../charts/ring-center";
import { RingChart } from "../charts/ring-chart";
import { RingGrid } from "../charts/ring-grid";
import {
  SankeyChart,
  SankeyLink,
  SankeyNode,
  SankeyTooltip,
  type SankeyData,
} from "../charts/sankey";

type AnalyticsItem = {
  categoryId?: string | null;
  categoryName?: string | null;
  accountId?: string | null;
  accountName?: string | null;
  totalAmount?: number | string | null;
  transactionCount?: number | null;
  percentage?: number | null;
};

type MonthlyItem = {
  month?: string;
  income?: number | string | null;
  expense?: number | string | null;
  netCashFlow?: number | string | null;
  transactionCount?: number | null;
  savingsRate?: number | string | null;
};

type DailyTrendItem = {
  date: string;
  income: number | string;
  expense: number | string;
  netCashFlow: number | string;
  transactionCount: number;
};

type CategoryAccountFlow = {
  categoryId: string | null;
  categoryName: string;
  accountId: string;
  accountName: string;
  type: "INCOME" | "EXPENSE";
  totalAmount: string | number;
  transactionCount: number;
};

type AnalyticsSource = {
  monthlyFinancialSummary?: {
    months?: MonthlyItem[];
  } | null;
  dailyFinancialTrend?: DailyTrendItem[];
  categoryAnalytics?: {
    categories?: AnalyticsItem[];
    totalAmount?: number | string;
  } | null;
  categoryAccountFlows?: CategoryAccountFlow[];
};

type ReportAnalyticsProps = {
  report: AnalyticsSource | null;
  isLoading: boolean;
};

const chartTheme = {
  "--chart-1": "#baff29",
  "--chart-2": "#7da5c2",
  "--chart-3": "#164d7c",
  "--chart-4": "#9bb2c4",
  "--chart-5": "#526579",
  "--chart-positive": "#baff29",
  "--chart-negative": "#ef7d7d",
  "--chart-background": "#11161d",
  "--chart-foreground": "#fffffa",
  "--chart-foreground-muted": "#9bb2c4",
  "--chart-line-primary": "#baff29",
  "--chart-line-secondary": "#7da5c2",
  "--chart-crosshair": "#baff29",
  "--chart-grid": "#293440",
  "--chart-label": "#9bb2c4",
  "--chart-tooltip-background": "#0b1016",
  "--chart-tooltip-foreground": "#fffffa",
  "--chart-tooltip-muted": "#9bb2c4",
  "--chart-scale-mix": "#11161d",
  "--background": "#11161d",
  "--foreground": "#fffffa",
  "--border": "#293440",
  "--popover": "#0b1016",
  "--popover-foreground": "#fffffa",
  "--muted-foreground": "#64748b",
} as CSSProperties;

const formatIDR = (value: number): string =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);

const toNumber = (value: number | string | null | undefined): number => {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }

  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  return 0;
};

const formatMonth = (value: string | undefined): string => {
  if (!value) {
    return "-";
  }

  const match = value.match(/^(\d{4})-(\d{2})/);

  if (match) {
    return new Intl.DateTimeFormat("id-ID", {
      month: "short",
      year: "2-digit",
    }).format(new Date(Number(match[1]), Number(match[2]) - 1, 1));
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("id-ID", {
        month: "short",
        year: "2-digit",
      }).format(date);
};

function EmptyChart({ message }: { message: string }) {
  return (
    <div className="flex min-h-52 items-center justify-center rounded-xl border border-[#293440] bg-[#0b1016] px-5 text-center text-sm text-[#9bb2c4]">
      {message}
    </div>
  );
}

function AnalyticsCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-[15px] border border-[#293440] bg-[#11161d] p-5 text-[#fffffa] shadow-[0_12px_30px_rgb(0_0_0_/_16%)] sm:p-6">
      <div className="mb-4">
        <h3 className="text-base font-semibold text-[#fffffa]">{title}</h3>
        <p className="mt-1 text-sm text-[#9bb2c4]">{description}</p>
      </div>
      {children}
    </section>
  );
}

function getMonthDate(value: string | undefined): string {
  const match = value?.match(/^(\d{4})-(\d{2})/);

  if (match) {
    return `${match[1]}-${match[2]}-01T00:00:00.000Z`;
  }

  const parsed = value ? new Date(value) : null;

  return parsed && !Number.isNaN(parsed.getTime())
    ? parsed.toISOString()
    : "";
}

function getDayDate(value: string): string {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? `${value}T00:00:00.000Z`
    : value;
}

function formatDay(value: string): string {
  const date = new Date(getDayDate(value));

  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat("id-ID", {
        day: "2-digit",
        month: "short",
        timeZone: "UTC",
      }).format(date);
}

function buildSankeyData(flows: CategoryAccountFlow[]): {
  chart: SankeyData;
  details: Array<{
    categoryName: string;
    accountName: string;
    income: number;
    expense: number;
    transactionCount: number;
  }>;
} {
  const categories = new Map<string, { name: string; total: number }>();
  const accounts = new Map<string, { name: string; total: number }>();
  const groupedFlows = new Map<
    string,
    {
      categoryKey: string;
      accountKey: string;
      categoryName: string;
      accountName: string;
      income: number;
      expense: number;
      transactionCount: number;
    }
  >();

  for (const flow of flows) {
    const categoryKey = `category:${flow.categoryId ?? "uncategorized"}`;
    const accountKey = `account:${flow.accountId}`;
    const amount = Math.max(0, toNumber(flow.totalAmount));
    const categoryName = flow.categoryName?.trim() || "Tanpa kategori";
    const accountName = flow.accountName?.trim() || "Akun tidak tersedia";
    const key = `${categoryKey}\u0000${accountKey}`;

    const category = categories.get(categoryKey) ?? {
      name: categoryName,
      total: 0,
    };
    category.total += amount;
    categories.set(categoryKey, category);

    const account = accounts.get(accountKey) ?? {
      name: accountName,
      total: 0,
    };
    account.total += amount;
    accounts.set(accountKey, account);

    const grouped = groupedFlows.get(key) ?? {
      categoryKey,
      accountKey,
      categoryName,
      accountName,
      income: 0,
      expense: 0,
      transactionCount: 0,
    };
    if (flow.type === "INCOME") {
      grouped.income += amount;
    } else {
      grouped.expense += amount;
    }
    grouped.transactionCount += flow.transactionCount;
    groupedFlows.set(key, grouped);
  }

  const categoryEntries = [...categories.entries()];
  const accountEntries = [...accounts.entries()];
  const nodes = [
    ...categoryEntries.map(([id, category]) => ({
      name: category.name,
      category: "source" as const,
      id,
      totalAmount: category.total,
    })),
    ...accountEntries.map(([id, account]) => ({
      name: account.name,
      category: "outcome" as const,
      id,
      totalAmount: account.total,
    })),
  ];
  const nodeIndexes = new Map(nodes.map((node, index) => [node.id, index]));
  const details = [...groupedFlows.values()].sort(
    (first, second) =>
      second.income +
      second.expense -
      (first.income + first.expense),
  );

  return {
    chart: {
      nodes,
      links: details.map((flow) => ({
        source: nodeIndexes.get(flow.categoryKey) ?? 0,
        target: nodeIndexes.get(flow.accountKey) ?? 0,
        value: flow.income + flow.expense,
      })),
    },
    details,
  };
}

export function ReportAnalytics({ report, isLoading }: ReportAnalyticsProps) {
  const monthlyItems = report?.monthlyFinancialSummary?.months ?? [];
  const dailyItems = report?.dailyFinancialTrend ?? [];
  const hasDailyTrend = dailyItems.length > 0;
  const monthlyData = monthlyItems.map((item) => {
    const income = toNumber(item.income);
    const expense = toNumber(item.expense);

    return {
      date: getMonthDate(item.month),
      income,
      total: income + expense,
    };
  });
  const dailyData = dailyItems.map((item) => {
    const income = toNumber(item.income);
    const expense = toNumber(item.expense);

    return {
      date: getDayDate(item.date),
      income,
      total: income + expense,
    };
  });
  const trendData = hasDailyTrend ? dailyData : monthlyData;
  const trendLabels = hasDailyTrend
    ? dailyItems.map((item) => formatDay(item.date))
    : monthlyItems.map((item) => formatMonth(item.month));
  const categories = (report?.categoryAnalytics?.categories ?? [])
    .map((item) => ({
      id: item.categoryId ?? item.categoryName ?? "uncategorized",
      name: item.categoryName?.trim() || "Tanpa kategori",
      amount: Math.max(0, toNumber(item.totalAmount)),
      transactions: toNumber(item.transactionCount),
    }))
    .filter((item) => item.amount > 0)
    .sort((first, second) => second.amount - first.amount);
  const categoryTotal =
    toNumber(report?.categoryAnalytics?.totalAmount) ||
    categories.reduce((total, category) => total + category.amount, 0);
  const ringData = categories.map((category, index) => ({
    label: category.name,
    value: category.amount,
    maxValue: categoryTotal || category.amount,
    color: ["#baff29", "#7da5c2", "#5a8bb5", "#9bb2c4", "#526579"][
      index % 5
    ],
  }));
  const { chart: sankeyData, details: sankeyDetails } = buildSankeyData(
    report?.categoryAccountFlows ?? [],
  );

  return (
    <div
      className="space-y-6"
      style={chartTheme}
      aria-busy={isLoading}
      aria-label="Analitik laporan keuangan"
    >
      <AnalyticsCard
        title="Tren keuangan"
        description={`Pemasukan dan pengeluaran ${hasDailyTrend ? "per hari" : "per bulan"}; selisih area menunjukkan nominal pengeluaran.`}
      >
        {isLoading && trendData.length === 0 ? (
          <AreaChartLoading
            className="w-full"
            aspectRatio="2.6 / 1"
            label="Memuat tren keuangan..."
            stroke="#baff29"
            gridStroke="#293440"
          />
        ) : trendData.length === 0 ? (
          <EmptyChart message="Belum ada data transaksi untuk periode laporan ini." />
        ) : (
          <>
            <AreaChart
              data={trendData}
              xDataKey="date"
              status={isLoading ? "loading" : "ready"}
              aspectRatio="2.6 / 1"
              margin={{ top: 16, right: 12, bottom: 4, left: 12 }}
              className="w-full"
            >
              <Grid horizontal stroke="#293440" />
              <Area
                dataKey="total"
                fill="#7da5c2"
                fillOpacity={0.16}
                stroke="#7da5c2"
                strokeWidth={2}
                showMarkers={trendData.length <= 8}
              />
              <Area
                dataKey="income"
                fill="#baff29"
                fillOpacity={0.62}
                stroke="#719d00"
                strokeWidth={2}
                showMarkers={trendData.length <= 8}
              />
              <ChartTooltip
                dateLabels={trendLabels}
                rows={(point) => {
                  const income = toNumber(point.income as number | string);
                  const total = toNumber(point.total as number | string);

                  return [
                    {
                      color: "#719d00",
                      label: "Pemasukan",
                      value: formatIDR(income),
                    },
                    {
                      color: "#7da5c2",
                      label: "Pengeluaran",
                      value: formatIDR(Math.max(0, total - income)),
                    },
                  ];
                }}
              />
              <XAxis
                labels={trendLabels}
                hoverEffect="highlight"
                labelClassName="text-xs text-[#9bb2c4]"
              />
            </AreaChart>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#b0c1d0]">
              <span className="inline-flex items-center gap-2">
                <span className="size-2.5 rounded-full bg-[#baff29]" />
                Pemasukan
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="size-2.5 rounded-full bg-[#7da5c2]" />
                Pengeluaran
              </span>
            </div>
          </>
        )}
      </AnalyticsCard>

      <div className="grid gap-6 xl:grid-cols-2">
        <AnalyticsCard
          title="Aliran kategori ke akun"
          description="Relasi nominal transaksi aktual dari setiap kategori ke akun yang digunakan."
        >
          {sankeyData.links.length === 0 ? (
            <EmptyChart message="Belum ada hubungan kategori dan akun pada periode ini." />
          ) : (
            <div className="w-full" style={{ aspectRatio: "1.65 / 1" }}>
              <SankeyChart
                data={sankeyData}
                margin={{ top: 20, right: 112, bottom: 20, left: 112 }}
                nodePadding={18}
                nodeWidth={12}
                animationDuration={900}
              >
                <SankeyLink strokeOpacity={0.56} />
                <SankeyNode
                  showValueLabels={false}
                  labelColor="#9bb2c4"
                  getNodeColor={(node) =>
                    node.category === "source" ? "#baff29" : "#7da5c2"
                  }
                />
                <SankeyTooltip
                  formatValue={formatIDR}
                  nodeContent={({ node }) => (
                    <div className="space-y-1 px-3 py-2 text-sm">
                      <strong className="block text-ghost-white">
                        {node.name}
                      </strong>
                      <span className="text-xs text-[#9bb2c4]">
                        {node.category === "source" ? "Kategori" : "Akun"}
                      </span>
                    </div>
                  )}
                  linkContent={({ index }) => {
                    const flow = sankeyDetails[index];

                    if (!flow) {
                      return null;
                    }

                    return (
                      <div className="space-y-2 px-3 py-2 text-sm">
                        <strong className="block text-ghost-white">
                          {flow.categoryName} → {flow.accountName}
                        </strong>
                        {flow.income > 0 && (
                          <span className="flex justify-between gap-5 text-xs text-[#d3dee7]">
                            Pemasukan <strong>{formatIDR(flow.income)}</strong>
                          </span>
                        )}
                        {flow.expense > 0 && (
                          <span className="flex justify-between gap-5 text-xs text-[#d3dee7]">
                            Pengeluaran <strong>{formatIDR(flow.expense)}</strong>
                          </span>
                        )}
                        <span className="block border-t border-[#293440] pt-1 text-xs text-[#9bb2c4]">
                          {flow.transactionCount.toLocaleString("id-ID")} transaksi
                        </span>
                      </div>
                    );
                  }}
                  className="rounded-xl border border-[#293440] bg-[#0b1016] text-[#fffffa] shadow-xl"
                />
              </SankeyChart>
            </div>
          )}
        </AnalyticsCard>

        <AnalyticsCard
          title="Proporsi kategori"
          description="Nominal masing-masing kategori sebagai bagian dari total."
        >
          {ringData.length === 0 ? (
            <EmptyChart message="Belum ada nominal kategori untuk ditampilkan." />
          ) : (
            <>
              <div className="grid items-center gap-5 md:grid-cols-[minmax(210px,0.95fr)_minmax(240px,1.05fr)] md:gap-7">
                <RingChart
                  data={ringData}
                  className="mx-auto w-full max-w-[330px]"
                  strokeWidth={11}
                  ringGap={7}
                  baseInnerRadius={52}
                >
                  <RingGrid
                    showLabels={false}
                    stroke="#fffffa"
                    strokeOpacity={0.08}
                  />
                  {ringData.map((item, index) => (
                    <Ring
                      key={`${item.label}-${index}`}
                      index={index}
                      color={item.color}
                      showGlow={false}
                    />
                  ))}
                  <RingCenter
                    defaultLabel="Total kategori"
                    prefix="Rp"
                    formatOptions={{
                      notation: "compact",
                      maximumFractionDigits: 1,
                    }}
                    valueClassName="font-semibold tracking-tight text-[#fffffa]"
                    labelClassName="text-xs text-[#9bb2c4]"
                  />
                </RingChart>
                <div className="space-y-4">
                  {categories.map((category, index) => {
                    const percentage =
                      categoryTotal > 0
                        ? (category.amount / categoryTotal) * 100
                        : 0;

                    return (
                      <div
                        key={`${category.id}-${index}`}
                        className="space-y-2"
                      >
                        <div className="flex items-center justify-between gap-3 text-sm">
                          <span className="flex min-w-0 items-center gap-2 text-[#d3dee7]">
                            <span
                              className="size-2.5 shrink-0 rounded-full"
                              style={{
                                backgroundColor: ringData[index]?.color,
                              }}
                            />
                            <span className="truncate">{category.name}</span>
                          </span>
                          <span className="shrink-0 text-right">
                            <strong className="font-medium text-[#fffffa]">
                              {formatIDR(category.amount)}
                            </strong>
                            <span className="ml-2 text-xs text-[#9bb2c4]">
                              {percentage.toFixed(0)}%
                            </span>
                          </span>
                        </div>
                        <div className="h-[7px] overflow-hidden rounded-full bg-[#252a30]">
                          <div
                            className="h-full rounded-full transition-[width] duration-500"
                            style={{
                              width: `${Math.min(percentage, 100)}%`,
                              backgroundColor: ringData[index]?.color,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </AnalyticsCard>
      </div>
    </div>
  );
}
