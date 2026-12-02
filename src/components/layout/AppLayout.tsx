import { useState } from "react";
import {
  Link,
  NavLink,
  Outlet,
  useLocation,
  useNavigate,
} from "react-router-dom";
import {
  ArrowLeftRight,
  ChartNoAxesCombined,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Crown,
  HandCoins,
  Headset,
  HeartPulse,
  Lightbulb,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PiggyBank,
  ReceiptText,
  Repeat,
  Tags,
  Wallet,
  Workflow,
  X,
} from "lucide-react";

import { useAuth } from "../../contexts/AuthContext";
import { GlobalSearch } from "./GlobalSearch";
import { AIAssistantWidget } from "../ai-assistant/AIAssistantWidget";
import { NotificationBell } from "./NotificationBell";

interface NavigationItem {
  label: string;
  icon: typeof LayoutDashboard;
  to: string;
  end?: boolean;
}

interface NavigationDropdownProps {
  title: string;
  icon: typeof LayoutDashboard;
  items: NavigationItem[];
  isOpen: boolean;
  isActive: boolean;
  onToggle: () => void;
  onNavigate: () => void;
}

const primaryNavigation: NavigationItem[] = [
  {
    label: "Dashboard",
    icon: LayoutDashboard,
    to: "/",
    end: true,
  },
];

const financeNavigation: NavigationItem[] = [
  { label: "Transactions", icon: HandCoins, to: "/transactions" },
  { label: "Accounts", icon: Wallet, to: "/accounts" },
  { label: "Budgets", icon: PiggyBank, to: "/budgets" },
  {
    label: "Recurring",
    icon: Repeat,
    to: "/recurring-transactions",
  },
  { label: "Categories", icon: Tags, to: "/categories" },
];

const insightsNavigation: NavigationItem[] = [
  {
    label: "Financial Well-being",
    icon: HeartPulse,
    to: "/financial-well-being",
  },
  {
    label: "Budget Recommendations",
    icon: Lightbulb,
    to: "/budget-recommendations",
  },
  {
    label: "Reports & Analytics",
    icon: ChartNoAxesCombined,
    to: "/reports",
  },
];

const workspaceNavigation: NavigationItem[] = [
  { label: "Subscription", icon: CreditCard, to: "/subscription" },
  { label: "Payments", icon: ReceiptText, to: "/payments" },
  { label: "Integrations", icon: Workflow, to: "/integrations" },
];

/* =========================================================
   PAGE HEADING
========================================================= */

function getPageHeading(pathname: string) {
  if (pathname === "/financial-well-being") {
    return {
      title: "Financial Well-being",
      description:
        "Pahami kesehatan keuangan dan tentukan langkah pengelolaan berikutnya.",
    };
  }

  if (pathname === "/budget-recommendations") {
    return {
      title: "Rekomendasi Anggaran",
      description:
        "Tinjau usulan penyesuaian anggaran berdasarkan kondisi keuangan Anda.",
    };
  }

  if (pathname === "/transactions/new") {
    return {
      title: "Tambah transaksi",
      description: "Catat pemasukan atau pengeluaran keuanganmu.",
    };
  }

  if (pathname === "/transactions/transfer") {
    return {
      title: "Transfer dana",
      description: "Pindahkan dana antar akun keuanganmu.",
    };
  }

  if (pathname.startsWith("/transactions/") && pathname.endsWith("/edit")) {
    return {
      title: "Edit transaksi",
      description: "Perbarui informasi transaksi yang tercatat.",
    };
  }

  if (pathname.startsWith("/transactions/")) {
    return {
      title: "Detail transaksi",
      description: "Lihat informasi dan aktivitas transaksi.",
    };
  }

  if (pathname === "/transactions") {
    return {
      title: "Transactions",
      description: "Kelola pemasukan, pengeluaran, dan perpindahan dana.",
    };
  }

  if (pathname === "/notifications") {
    return {
      title: "Notifications",
      description: "Pantau pembaruan penting dan aktivitas akun Anda.",
    };
  }

  if (pathname === "/accounts") {
    return {
      title: "Accounts",
      description: "Kelola rekening dan sumber dana keuanganmu.",
    };
  }

  if (pathname.startsWith("/accounts/")) {
    return {
      title: "Detail akun",
      description: "Lihat saldo dan informasi akun keuanganmu.",
    };
  }

  if (pathname === "/budgets") {
    return {
      title: "Budgets",
      description: "Kelola batas pengeluaran dan pantau pemakaian anggaran.",
    };
  }

  if (pathname === "/reports") {
    return {
      title: "Reports & Analytics",
      description: "Analisis pemasukan, pengeluaran, dan performa keuangan.",
    };
  }

  if (pathname === "/categories") {
    return {
      title: "Categories",
      description: "Kelola kategori pemasukan dan pengeluaran transaksi.",
    };
  }

  if (pathname === "/plans") {
    return {
      title: "Pilih Paket",
      description:
        "Pilih paket yang sesuai dengan kebutuhan pengelolaan keuanganmu.",
    };
  }

  if (pathname === "/subscription") {
    return {
      title: "Subscription",
      description:
        "Pantau paket aktif, masa langganan, dan riwayat aktivitas akunmu.",
    };
  }

  if (pathname === "/payments") {
    return {
      title: "Payments",
      description: "Lihat riwayat pembayaran dan status pembayaran.",
    };
  }

  if (pathname === "/integrations") {
    return {
      title: "Integrations",
      description: "Kelola integrasi Telegram dan AI Assistant.",
    };
  }

  if (pathname === "/settings") {
    return {
      title: "Settings",
      description: "Kelola profil, preferensi, dan keamanan akun Anda.",
    };
  }

  if (pathname === "/helpdesk") {
    return {
      title: "Helpdesk",
      description: "Temukan bantuan dan dukungan untuk penggunaan aplikasi.",
    };
  }

  if (
    pathname === "/recurring-transactions" ||
    pathname.startsWith("/recurring-transactions/")
  ) {
    return {
      title: "Recurring Transactions",
      description: "Kelola transaksi terjadwal untuk kebutuhan rutin.",
    };
  }

  return {
    title: "Dashboard",
    description: "Pantau dan evaluasi performa keuanganmu.",
  };
}

function isPathInNavigation(
  pathname: string,
  items: NavigationItem[],
): boolean {
  return items.some(
    (item) =>
      pathname === item.to || (!item.end && pathname.startsWith(`${item.to}/`)),
  );
}

/* =========================================================
   SHARED NAVIGATION STYLES
========================================================= */

const navLinkClass = [
  "relative flex w-full min-w-0 min-h-[31px] items-center gap-2",
  "rounded-[7px] border border-transparent px-2",
  "font-[inherit] text-left text-[10px] font-medium",
  "text-[#85898e] no-underline",
  "transition-[background,color,border-color] duration-150 ease-in-out",
  "[&>svg]:h-[15px] [&>svg]:w-[15px] [&>svg]:shrink-0",
  "[&>svg]:text-[#92999a] [&>svg]:[stroke-width:1.8]",
  "[&>span]:min-w-0 [&>span]:overflow-hidden",
  "[&>span]:text-ellipsis [&>span]:whitespace-nowrap",
  "hover:bg-[#f8f9f8] hover:text-[#242b26]",
  "hover:[&>svg]:text-[#59635d]",
  "[&.is-active]:border-[#f0f0f0]",
  "[&.is-active]:bg-[#f5f6f5]",
  "[&.is-active]:font-semibold [&.is-active]:text-[#181d19]",
  "[&.is-active]:[&>svg]:text-[#202722]",
  "focus-visible:outline-2 focus-visible:outline-[#a6d82d]",
  "focus-visible:outline-offset-2",
].join(" ");

const navGroupToggleClass = [
  "relative flex min-h-[38px] w-full min-w-0 items-center",
  "justify-between gap-2 rounded-[7px] border border-transparent",
  "bg-transparent px-2 py-0 text-left font-[inherit]",
  "text-[10px] font-medium text-[#85898e]",
  "transition-[background,color,border-color] duration-150 ease-in-out",
  "hover:bg-[#f8f9f8] hover:text-[#242b26]",
  "hover:[&>span>svg]:text-[#59635d]",
  "[&>span>svg]:text-[#92999a]",
  "[&>span>svg]:[stroke-width:1.8]",
  "[&>svg]:shrink-0 [&>svg]:text-[#92999a]",
  "[&>svg]:[stroke-width:1.8]",
  "[&.is-active]:bg-[#f8f9f8] [&.is-active]:text-[#242b26]",
  "focus-visible:outline-2 focus-visible:outline-[#a6d82d]",
  "focus-visible:outline-offset-2",
].join(" ");

function NavigationDropdown({
  title,
  icon: GroupIcon,
  items,
  isOpen,
  isActive,
  onToggle,
  onNavigate,
}: NavigationDropdownProps) {
  return (
    <section className="flex min-w-0 flex-col gap-0" aria-label={title}>
      <button
        type="button"
        className={`${navGroupToggleClass}${isActive ? " is-active" : ""}`}
        aria-expanded={isOpen}
        onClick={onToggle}
      >
        <span className="inline-flex min-w-0 items-center gap-2">
          <GroupIcon size={18} strokeWidth={1.8} aria-hidden="true" />
          <span className="overflow-hidden text-ellipsis whitespace-nowrap">
            {title}
          </span>
        </span>

        {isOpen ? (
          <ChevronDown size={16} aria-hidden="true" />
        ) : (
          <ChevronRight size={16} aria-hidden="true" />
        )}
      </button>

      {isOpen && (
        <div className="mt-[2px] ml-[10px] flex flex-col gap-[2px] border-l border-[#e8e8e8] pl-[7px]">
          {items.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end ?? false}
                className={({ isActive: linkIsActive }) =>
                  `${navLinkClass} !min-h-[35px] !pl-[7px] !text-[9px]${linkIsActive ? " is-active" : ""}`
                }
                onClick={onNavigate}
              >
                <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      )}
    </section>
  );
}

/* =========================================================
   APP LAYOUT
========================================================= */

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  const [mobileNavState, setMobileNavState] = useState({
    pathname: location.pathname,
    isOpen: false,
  });

  const activeGroup = (() => {
    if (isPathInNavigation(location.pathname, financeNavigation)) {
      return "finance";
    }

    if (isPathInNavigation(location.pathname, insightsNavigation)) {
      return "insights";
    }

    if (isPathInNavigation(location.pathname, workspaceNavigation)) {
      return "workspace";
    }

    return null;
  })();

  const [expandedGroupState, setExpandedGroupState] = useState<{
    pathname: string;
    group: string | null;
  }>({
    pathname: location.pathname,
    group: activeGroup,
  });

  const expandedGroup =
    expandedGroupState.pathname === location.pathname
      ? expandedGroupState.group
      : activeGroup;

  const isMobileNavOpen =
    mobileNavState.pathname === location.pathname && mobileNavState.isOpen;

  const setIsMobileNavOpen = (
    next: boolean | ((isOpen: boolean) => boolean),
  ) => {
    setMobileNavState((current) => ({
      pathname: location.pathname,
      isOpen:
        typeof next === "function"
          ? next(current.pathname === location.pathname && current.isOpen)
          : next,
    }));
  };

  const closeMobileNavigation = () => {
    setIsMobileNavOpen(false);
  };

  const toggleNavigationGroup = (group: string) => {
    setExpandedGroupState({
      pathname: location.pathname,
      group: expandedGroup === group ? null : group,
    });
  };

  async function handleLogout() {
    if (isLoggingOut) return;

    setIsLoggingOut(true);
    setLogoutError("");

    try {
      await logout();
      navigate("/login", { replace: true });
    } catch {
      setLogoutError("Logout mengalami kendala. Silakan coba kembali.");
    } finally {
      setIsLoggingOut(false);
    }
  }

  const displayName = user?.name?.trim() || "Pengguna";
  const initial = displayName.charAt(0).toUpperCase();
  const pageHeading = getPageHeading(location.pathname);

  const showTransactionActions =
    location.pathname === "/" || location.pathname === "/transactions";

  return (
    <div
      className={[
        "grid min-h-screen w-full max-w-none grid-cols-[208px_minmax(0,1fr)]",
        "m-0 overflow-clip rounded-none border-0 bg-white shadow-none",
        "[&_*]:box-border",
        "min-[1400px]:grid-cols-[255px_minmax(0,1fr)]",
        "max-[1050px]:grid-cols-[180px_minmax(0,1fr)]",
        "max-[820px]:block max-[820px]:w-full",
      ].join(" ")}
    >
      {isMobileNavOpen && (
        <button
          type="button"
          className={[
            "fixed inset-0 z-[1001] hidden border-0",
            "bg-[rgb(19_28_48_/_36%)] backdrop-blur-[2px]",
            "max-[900px]:block",
          ].join(" ")}
          aria-label="Tutup navigasi"
          onClick={closeMobileNavigation}
        />
      )}

      {/* Sidebar */}
      <aside
        className={[
          "sticky top-0 flex h-screen min-h-screen w-[208px]",
          "flex-col overflow-y-auto border-r border-[#edf0eb]",
          "bg-white px-[13px] py-5",
          "min-[1400px]:w-[255px] min-[1400px]:min-w-[255px]",
          "min-[1400px]:px-4 min-[1400px]:pt-[22px] min-[1400px]:pb-[17px]",
          "max-[1050px]:w-[180px]",
          "max-[900px]:fixed max-[900px]:inset-y-0 max-[900px]:left-0",
          "max-[900px]:z-[1002] max-[900px]:w-[min(290px,calc(100vw-48px))]",
          "max-[900px]:min-w-0 max-[900px]:px-4 max-[900px]:pt-[18px]",
          "max-[900px]:pb-4 max-[900px]:shadow-[18px_0_50px_rgb(19_28_48_/_12%)]",
          "max-[900px]:-translate-x-[105%] max-[900px]:invisible",
          "max-[900px]:transition-[transform,visibility] max-[900px]:duration-200",
          "max-[900px]:[&.is-mobile-open]:visible",
          "max-[900px]:[&.is-mobile-open]:translate-x-0",
          "motion-reduce:transition-none",
        ].join(" ")}
      >
        <div
          className={[
            "hidden items-center justify-between px-[6px] pb-[17px]",
            "text-[10px] font-bold tracking-[0.12em] text-[#8a94a6]",
            "max-[900px]:flex",
          ].join(" ")}
        >
          <span>NAVIGATION</span>

          <button
            type="button"
            className={[
              "inline-grid h-[27px] w-[27px] shrink-0 place-items-center",
              "rounded-[7px] border border-transparent bg-transparent",
              "text-[#92999a] hover:bg-[#f5f6f5] hover:text-[#242b26]",
              "focus-visible:outline-2 focus-visible:outline-[#a6d82d]",
              "focus-visible:outline-offset-2",
            ].join(" ")}
            aria-label="Tutup navigasi"
            onClick={closeMobileNavigation}
          >
            <X size={19} aria-hidden="true" />
          </button>
        </div>

        {/* Brand */}
        <div className="mb-0 flex min-h-[39px] min-w-0 items-center gap-1 px-[3px]">
          <NavLink
            to="/"
            className="flex min-w-0 flex-1 items-center gap-[10px] p-0 text-[#171a18] no-underline"
            aria-label="Fintech AI dashboard"
            onClick={closeMobileNavigation}
          >
            <span
              className="relative grid h-[25px] w-[23px] shrink-0 place-items-center rounded bg-[#a6d82d] text-[13px] font-extrabold text-[#19220c]"
              aria-hidden="true"
            >
              F
            </span>

            <span className="flex min-w-0 flex-col gap-[2px]">
              <strong className="overflow-hidden text-ellipsis whitespace-nowrap text-[15px] font-bold tracking-[-0.4px] text-[#202722]">
                Fintech AI
              </strong>
              <span className="overflow-hidden text-ellipsis whitespace-nowrap text-[9px] text-[#96999e]">
                Personal Finance
              </span>
            </span>
          </NavLink>
        </div>

        {/* Global search */}
        <div
          className={[
            "relative z-[30] mt-[15px] mb-[17px] w-full min-w-0 pb-[18px]",
            "[&_.global-search-results]:left-0",
            "[&_.global-search-results]:w-[min(360px,calc(100vw-32px))]",
            "max-[768px]:[&_.global-search-results]:absolute",
            "max-[768px]:[&_.global-search-results]:top-[calc(100%+4px)]",
            "max-[768px]:[&_.global-search-results]:right-0",
            "max-[768px]:[&_.global-search-results]:bottom-auto",
            "max-[768px]:[&_.global-search-results]:left-0",
            "max-[768px]:[&_.global-search-results]:w-full",
            "max-[768px]:[&_.global-search-results]:max-h-[55vh]",
            "max-[820px]:mt-3 max-[820px]:mb-[13px]",
          ].join(" ")}
        >
          <GlobalSearch onNavigate={closeMobileNavigation} />
        </div>

        {/* Main navigation */}
        <nav
          className="flex min-h-0 flex-col gap-[3px] pb-[15px]"
          aria-label="Navigasi utama"
        >
          <div className="mb-[3px] flex flex-col gap-[3px]">
            {primaryNavigation.map((item) => {
              const Icon = item.icon;

              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end ?? false}
                  className={({ isActive }) =>
                    `${navLinkClass}${isActive ? " is-active" : ""}`
                  }
                  onClick={closeMobileNavigation}
                >
                  <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </div>

          <NavigationDropdown
            title="Finance"
            icon={HandCoins}
            items={financeNavigation}
            isOpen={expandedGroup === "finance"}
            isActive={isPathInNavigation(location.pathname, financeNavigation)}
            onToggle={() => toggleNavigationGroup("finance")}
            onNavigate={closeMobileNavigation}
          />

          <NavigationDropdown
            title="Insights"
            icon={ChartNoAxesCombined}
            items={insightsNavigation}
            isOpen={expandedGroup === "insights"}
            isActive={isPathInNavigation(location.pathname, insightsNavigation)}
            onToggle={() => toggleNavigationGroup("insights")}
            onNavigate={closeMobileNavigation}
          />

          <NavigationDropdown
            title="Workspace"
            icon={Workflow}
            items={workspaceNavigation}
            isOpen={expandedGroup === "workspace"}
            isActive={isPathInNavigation(
              location.pathname,
              workspaceNavigation,
            )}
            onToggle={() => toggleNavigationGroup("workspace")}
            onNavigate={closeMobileNavigation}
          />
        </nav>

        {/* Sidebar bottom */}
        <div
          className={[
            "mt-auto flex shrink-0 flex-col gap-[5px]",
            "border-t border-[#edf0eb] pt-[13px]",
            "max-[820px]:pb-3",
            "max-[560px]:pt-[14px]",
          ].join(" ")}
        >
          <NavLink
            to="/helpdesk"
            className={({ isActive }) =>
              [
                "flex min-h-[35px] w-full items-center gap-[10px]",
                "rounded-lg border border-transparent px-[10px]",
                "bg-transparent text-left font-[inherit] text-[12px]",
                "font-medium text-[#626d64] no-underline",
                "transition-[color,background-color,border-color] duration-150",
                "hover:bg-[#f5f7f1] hover:text-[#526c25]",
                "focus-visible:outline-2 focus-visible:outline-[#a6d82d]",
                "focus-visible:outline-offset-2",
                isActive
                  ? "is-active border-[#e6edda] bg-[#f2f6e9] text-[#526c25]"
                  : "",
              ].join(" ")
            }
            onClick={closeMobileNavigation}
          >
            <Headset size={18} strokeWidth={1.8} aria-hidden="true" />
            <span>Helpdesk</span>
          </NavLink>

          <button
            type="button"
            className={[
              "flex min-h-[35px] w-full items-center gap-[10px]",
              "rounded-lg border border-transparent px-[10px]",
              "bg-transparent text-left font-[inherit] text-[12px]",
              "font-medium text-[#737b75] transition-[color,background-color,border-color]",
              "duration-150 hover:bg-[#fff3f1] hover:text-[#c25c4e]",
              "disabled:cursor-not-allowed disabled:opacity-60",
              "focus-visible:outline-2 focus-visible:outline-[rgb(166_216_45_/_45%)]",
              "focus-visible:outline-offset-[3px]",
            ].join(" ")}
            onClick={() => void handleLogout()}
            disabled={isLoggingOut}
          >
            {isLoggingOut ? (
              <span
                className="inline-flex w-[18px] justify-center text-[17px]"
                aria-hidden="true"
              >
                …
              </span>
            ) : (
              <LogOut size={18} strokeWidth={1.8} aria-hidden="true" />
            )}
            <span>{isLoggingOut ? "Logging out..." : "Logout"}</span>
          </button>

          {logoutError && (
            <p
              className="m-0 px-[9px] text-[10px] leading-[1.5] text-[#c65353]"
              role="alert"
            >
              {logoutError}
            </p>
          )}

          <div
            className={[
              "mt-[7px] rounded-xl border border-[#edf0e7]",
              "bg-[#f8f9f6] px-[11px] pt-[13px] pb-3",
              "max-[560px]:px-[10px] max-[560px]:py-3",
            ].join(" ")}
          >
            <div className="flex items-center justify-between gap-[7px]">
              <strong className="text-[12px] font-bold text-[#252d27]">
                Upgrade Pro!
              </strong>
              <Crown
                size={17}
                strokeWidth={1.9}
                className="shrink-0 text-[#a6c83b]"
                aria-hidden="true"
              />
            </div>

            <p className="mt-2 mb-3 text-[10px] leading-[1.55] text-[#858d85]">
              Tingkatkan pengalaman finansial dengan fitur dan analisis yang
              lebih lengkap.
            </p>

            <div className="flex items-center gap-[11px]">
              <NavLink
                to="/plans"
                className={[
                  "inline-flex min-h-[30px] items-center justify-center gap-[5px]",
                  "rounded-[7px] border border-[#a6d82d] bg-[#a6d82d]",
                  "px-[10px] text-[10px] font-bold text-[#263512] no-underline",
                  "transition-[background-color,border-color,transform] duration-150",
                  "hover:-translate-y-px hover:border-[#94c322] hover:bg-[#94c322]",
                  "focus-visible:outline-2 focus-visible:outline-[rgb(166_216_45_/_45%)]",
                  "focus-visible:outline-offset-[3px]",
                ].join(" ")}
                onClick={closeMobileNavigation}
              >
                <Crown size={13} aria-hidden="true" />
                <span>Upgrade</span>
              </NavLink>

              <NavLink
                to="/subscription"
                className={[
                  "text-[10px] font-medium text-[#737d73] no-underline",
                  "hover:text-[#526c25] hover:underline",
                  "focus-visible:outline-2 focus-visible:outline-[rgb(166_216_45_/_45%)]",
                  "focus-visible:outline-offset-[3px]",
                ].join(" ")}
                onClick={closeMobileNavigation}
              >
                Learn more
              </NavLink>
            </div>
          </div>
        </div>
      </aside>

      {/* Main content */}
      <div
        className={[
          "flex min-h-screen w-full min-w-0 flex-col overflow-hidden",
          "bg-[#080a0e]",
          "min-[1400px]:pr-2 min-[1400px]:pl-2",
        ].join(" ")}
      >
        <header
          className={[
            "sticky top-0 z-[30] flex min-h-[64px] w-full min-w-0",
            "flex-row flex-nowrap items-center justify-between gap-3",
            "border-b border-[#edf0eb] bg-white px-8 py-[9px]",
            "max-[820px]:relative max-[820px]:min-h-[60px]",
            "max-[820px]:gap-2 max-[820px]:px-[18px]",
            "max-[820px]:py-2",
            "max-[560px]:min-h-[56px] max-[560px]:px-3",
            "max-[560px]:py-[7px]",
            "[&_*]:box-border",
            "[&_.topbar-heading-group]:flex",
            "[&_.topbar-heading-group]:min-w-0",
            "[&_.topbar-heading-group]:max-w-none",
            "[&_.topbar-heading-group]:flex-[1_1_0%]",
            "[&_.topbar-heading-group]:flex-row",
            "[&_.topbar-heading-group]:items-center",
            "[&_.topbar-heading-group]:gap-[10px]",
            "[&_.topbar-title]:min-w-0",
            "[&_.topbar-title]:max-w-full",
            "[&_.topbar-title]:flex-[1_1_0%]",
            "[&_.topbar-title_h1]:overflow-hidden",
            "[&_.topbar-title_h1]:text-ellipsis",
            "[&_.topbar-title_h1]:whitespace-nowrap",
            "[&_.topbar-title_h1]:m-0",
            "[&_.topbar-title_h1]:mb-0",
            "[&_.topbar-title_h1]:mt-px",
            "[&_.topbar-title_h1]:text-[16px]",
            "[&_.topbar-title_h1]:font-bold",
            "[&_.topbar-title_h1]:leading-[1.25]",
            "[&_.topbar-title_h1]:tracking-[-0.3px]",
            "[&_.topbar-title_h1]:text-[#202722]",
            "[&_.topbar-title_p]:mt-[2px]",
            "[&_.topbar-title_p]:mb-0",
            "[&_.topbar-title_p]:overflow-hidden",
            "[&_.topbar-title_p]:text-ellipsis",
            "[&_.topbar-title_p]:whitespace-nowrap",
            "[&_.topbar-title_p]:text-[10px]",
            "[&_.topbar-title_p]:leading-[1.35]",
            "[&_.topbar-title_p]:text-[#96999e]",
            "[&_.topbar-title_.eyebrow]:hidden",
            "[&_.topbar-actions]:!flex",
            "[&_.topbar-actions]:!w-max",
            "[&_.topbar-actions]:!min-w-max",
            "[&_.topbar-actions]:!max-w-none",
            "[&_.topbar-actions]:!flex-[0_0_auto]",
            "[&_.topbar-actions]:!flex-row",
            "[&_.topbar-actions]:!flex-nowrap",
            "[&_.topbar-actions]:!items-center",
            "[&_.topbar-actions]:!justify-end",
            "[&_.topbar-actions]:!gap-2",
            "[&_.topbar-actions]:!ml-auto",
            "max-[900px]:gap-2",
            "max-[900px]:[&_.topbar-actions]:!gap-[6px]",
            "max-[900px]:[&_.layout-transaction-actions]:!gap-[5px]",
            "max-[900px]:[&_.layout-account-actions]:!gap-[5px]",
            "max-[600px]:gap-[6px]",
            "max-[600px]:[&_.topbar-heading-group]:!gap-[6px]",
            "max-[600px]:[&_.topbar-title_h1]:!text-[18px]",
            "max-[600px]:[&_.topbar-title_p]:!hidden",
            "max-[600px]:[&_.topbar-title_.eyebrow]:!hidden",
            "max-[600px]:[&_.topbar-actions]:!gap-[5px]",
            "max-[600px]:[&_.layout-transaction-actions]:!gap-1",
            "max-[600px]:[&_.layout-account-actions]:!gap-1",
            "max-[380px]:gap-1",
            "max-[380px]:[&_.topbar-heading-group]:!gap-1",
            "max-[380px]:[&_.topbar-title_h1]:!text-[15px]",
            "max-[380px]:[&_.topbar-actions]:!gap-1",
            "max-[380px]:[&_.layout-transaction-actions]:!gap-[3px]",
            "max-[380px]:[&_.layout-account-actions]:!gap-[3px]",
          ].join(" ")}
        >
          <div className="topbar-heading-group">
            <button
              type="button"
              className={[
                "hidden h-[38px] w-[38px] shrink-0 items-center justify-center",
                "rounded-[10px] border border-[#e9edf2] bg-white text-[#394357]",
                "max-[900px]:inline-flex",
                "focus-visible:outline-2 focus-visible:outline-[rgb(77_104_219_/_30%)]",
                "focus-visible:outline-offset-2",
              ].join(" ")}
              aria-label={isMobileNavOpen ? "Tutup navigasi" : "Buka navigasi"}
              aria-expanded={isMobileNavOpen}
              onClick={() => setIsMobileNavOpen((open) => !open)}
            >
              <Menu size={21} aria-hidden="true" />
            </button>

            <div className="topbar-title flex min-w-0 flex-1 flex-col gap-[2px]">
              <span className="eyebrow mb-0 text-[10px] leading-[1.2]">
                PERSONAL FINANCE
              </span>
              <h1>{pageHeading.title}</h1>
              <p>{pageHeading.description}</p>
            </div>
          </div>

          <div className="topbar-actions layout-topbar-actions">
            {showTransactionActions && (
              <div className="layout-transaction-actions inline-flex shrink-0 flex-row flex-nowrap items-center justify-end gap-2">
                <Link
                  to="/transactions/transfer"
                  className={[
                    "inline-flex h-10 min-h-10 shrink-0 items-center justify-center",
                    "gap-[9px] whitespace-nowrap rounded-[10px]",
                    "border border-[#e5e9f0] bg-white px-3",
                    "text-[12px] font-semibold text-[#4e596c] no-underline",
                    "hover:bg-[#f7f8fb] hover:text-[#1f293b]",
                    "max-[600px]:!h-[38px] max-[600px]:!min-h-[38px]",
                    "max-[600px]:!w-9 max-[600px]:!min-w-9 max-[600px]:!max-w-9",
                    "max-[600px]:!flex-[0_0_36px] max-[600px]:!gap-0 max-[600px]:!p-0",
                    "max-[380px]:!h-[35px] max-[380px]:!min-h-[35px]",
                    "max-[380px]:!w-[30px] max-[380px]:!min-w-[30px]",
                    "max-[380px]:!max-w-[30px] max-[380px]:!flex-[0_0_30px]",
                    "focus-visible:outline-2 focus-visible:outline-[rgb(77_104_219_/_30%)]",
                    "focus-visible:outline-offset-2",
                  ].join(" ")}
                  aria-label="Transfer dana antar rekening"
                  title="Transfer dana"
                >
                  <ArrowLeftRight size={17} aria-hidden="true" />
                  <span className="max-[600px]:hidden">Transfer</span>
                </Link>

                <Link
                  to="/transactions/new"
                  className={[
                    "inline-flex h-10 min-h-10 shrink-0 items-center justify-center",
                    "gap-[9px] whitespace-nowrap rounded-[10px]",
                    "border border-[#293aab] bg-[#3448bd] px-[14px]",
                    "text-[12px] font-semibold text-white no-underline",
                    "shadow-[0_2px_5px_rgb(52_72_189_/_13%)]",
                    "hover:bg-[#293da9] hover:text-white",
                    "max-[600px]:!h-[38px] max-[600px]:!min-h-[38px]",
                    "max-[600px]:!w-9 max-[600px]:!min-w-9 max-[600px]:!max-w-9",
                    "max-[600px]:!flex-[0_0_36px] max-[600px]:!gap-0 max-[600px]:!p-0",
                    "max-[380px]:!h-[35px] max-[380px]:!min-h-[35px]",
                    "max-[380px]:!w-[30px] max-[380px]:!min-w-[30px]",
                    "max-[380px]:!max-w-[30px] max-[380px]:!flex-[0_0_30px]",
                    "focus-visible:outline-2 focus-visible:outline-[rgb(77_104_219_/_30%)]",
                    "focus-visible:outline-offset-2",
                  ].join(" ")}
                  aria-label="Tambah transaksi baru"
                  title="Tambah transaksi"
                >
                  <span
                    className={[
                      "text-[19px] font-normal leading-none",
                      "max-[600px]:inline-flex max-[600px]:items-center",
                      "max-[600px]:justify-center max-[600px]:text-[22px]",
                    ].join(" ")}
                    aria-hidden="true"
                  >
                    +
                  </span>
                  <span className="max-[600px]:hidden">Tambah transaksi</span>
                </Link>
              </div>
            )}

            <div className="layout-account-actions inline-flex shrink-0 flex-row flex-nowrap items-center justify-end gap-2">
              {/* Dark mode placeholder */}
              <button
                type="button"
                className={[
                  "inline-flex min-h-[38px] items-center justify-center gap-2",
                  "whitespace-nowrap rounded-[9px] border border-[#edf0eb]",
                  "bg-white px-[11px] text-[11px] font-medium text-[#657064]",
                  "cursor-not-allowed opacity-75",
                  "max-[820px]:!h-[38px] max-[820px]:!min-h-[38px]",
                  "max-[820px]:!w-[38px] max-[820px]:!min-w-[38px]",
                  "max-[820px]:!p-0",
                  "max-[820px]:[&>span]:hidden",
                  "focus-visible:outline-2 focus-visible:outline-[rgb(166_216_45_/_45%)]",
                  "focus-visible:outline-offset-[3px]",
                ].join(" ")}
                disabled
                aria-label="Dark mode segera hadir"
                title="Dark mode segera hadir"
              >
                <Moon
                  size={19}
                  strokeWidth={1.8}
                  className="shrink-0 text-[#89957b]"
                  aria-hidden="true"
                />
                <span>Dark mode</span>
                <span className="rounded-[5px] bg-[#f2f4ed] px-[5px] py-[3px] text-[8px] font-bold uppercase tracking-[0.02em] text-[#8a9580]">
                  Soon
                </span>
              </button>

              <NotificationBell />

              <NavLink
                to="/settings"
                className={({ isActive }) =>
                  [
                    "layout-topbar-profile inline-flex h-10 min-h-10 shrink-0",
                    "w-auto min-w-10 max-w-[220px] flex-row flex-nowrap",
                    "items-center justify-center gap-[7px]",
                    "rounded-none border-0 border-l border-solid",
                    "border-l-[#e9edf2] bg-transparent py-0 pr-0 pl-[10px]",
                    "text-inherit no-underline",
                    "max-[900px]:!h-10 max-[900px]:!min-h-10",
                    "max-[900px]:!w-10 max-[900px]:!min-w-10",
                    "max-[900px]:!max-w-10 max-[900px]:!justify-center",
                    "max-[900px]:!border-l-0 max-[900px]:!p-0",
                    "max-[900px]:[&_.layout-topbar-profile-copy]:!hidden",
                    "max-[900px]:[&>svg]:!hidden",
                    "max-[600px]:!h-[38px] max-[600px]:!min-h-[38px]",
                    "max-[600px]:!w-9 max-[600px]:!min-w-9",
                    "max-[600px]:!max-w-9 max-[600px]:!flex-[0_0_36px]",
                    "max-[600px]:!p-0",
                    "max-[380px]:!h-[35px] max-[380px]:!min-h-[35px]",
                    "max-[380px]:!w-8 max-[380px]:!min-w-8",
                    "max-[380px]:!max-w-8 max-[380px]:!flex-[0_0_32px]",
                    "hover:[&_.layout-topbar-profile-copy_strong]:text-[#4055c2]",
                    "focus-visible:outline-2 focus-visible:outline-[rgb(77_104_219_/_30%)]",
                    "focus-visible:outline-offset-2",
                    isActive
                      ? "is-active [&_.layout-topbar-profile-copy_strong]:text-[#4055c2]"
                      : "",
                  ].join(" ")
                }
                aria-label="Buka pengaturan akun"
                title="Profil dan pengaturan"
              >
                <div
                  className={[
                    "layout-avatar layout-avatar-small grid h-[35px] w-[35px]",
                    "shrink-0 flex-[0_0_35px] place-items-center rounded-full",
                    "bg-[#e9edff] text-[12px] font-bold text-[#4356b7]",
                    "max-[600px]:!h-[30px] max-[600px]:!w-[30px]",
                    "max-[600px]:!min-w-[30px] max-[600px]:!flex-[0_0_30px]",
                    "max-[380px]:!h-[27px] max-[380px]:!w-[27px]",
                    "max-[380px]:!min-w-[27px] max-[380px]:!flex-[0_0_27px]",
                    "max-[380px]:!text-[11px]",
                  ].join(" ")}
                  aria-hidden="true"
                >
                  {initial}
                </div>

                <div className="layout-topbar-profile-copy flex min-w-0 flex-col gap-[2px] overflow-hidden">
                  <strong className="overflow-hidden text-ellipsis whitespace-nowrap text-[9px] font-semibold text-[#292e2b]">
                    {displayName}
                  </strong>
                  <span className="overflow-hidden text-ellipsis whitespace-nowrap text-[8px] text-[#989da0]">
                    {user?.email || "Pengaturan akun"}
                  </span>
                </div>

                <ChevronDown
                  size={15}
                  className="shrink-0 text-[#8a94a6]"
                  aria-hidden="true"
                />
              </NavLink>
            </div>
          </div>
        </header>

        <main
          className={[
            "min-w-0 w-full flex-1 px-8 py-7",
            "min-[1400px]:px-8",
            "max-[1050px]:p-6",
            "max-[820px]:px-[18px] max-[820px]:py-5",
            "max-[560px]:px-3 max-[560px]:py-4",
          ].join(" ")}
        >
          <Outlet />
        </main>

        <footer className="hidden">
          <span>Fintech AI</span>
          <span>Personal finance workspace · IDR</span>
        </footer>
      </div>

      <AIAssistantWidget />
    </div>
  );
}
