import { useEffect, useRef, useState } from "react";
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
  Settings2,
  ShieldCheck,
  Tags,
  UserRound,
  Wallet,
  Workflow,
  X,
} from "lucide-react";

import { useAuth } from "../../contexts/AuthContext";
import { GlobalSearch } from "./GlobalSearch";
import {
  AIAssistantWidget,
  type AIAssistantWidgetHandle,
} from "../ai-assistant/AIAssistantWidget";
import { NotificationBell } from "./NotificationBell";
import { MobileActionMenu } from "./MobileActionMenu";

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

  if (pathname === "/profile") {
    return {
      title: "Profil",
      description: "Kelola informasi profil dan detail akun Anda.",
    };
  }

  if (pathname === "/change-password") {
    return {
      title: "Ganti kata sandi",
      description: "Perbarui kata sandi untuk menjaga keamanan akun Anda.",
    };
  }

  if (pathname === "/preferences") {
    return {
      title: "Preferensi",
      description: "Atur bahasa, mata uang, zona waktu, dan format aplikasi.",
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
  "text-[#b0c1d0] no-underline",
  "transition-[background,color,border-color] duration-150 ease-in-out",
  "[&>svg]:h-[15px] [&>svg]:w-[15px] [&>svg]:shrink-0",
  "[&>svg]:text-[#91a9bc] [&>svg]:[stroke-width:1.8]",
  "[&>span]:min-w-0 [&>span]:overflow-hidden",
  "[&>span]:text-ellipsis [&>span]:whitespace-nowrap",
  "hover:bg-[#1d2732] hover:text-[#fffffa]",
  "hover:[&>svg]:text-[#baff29]",
  "[&.is-active]:border-[rgb(186_255_41_/_24%)]",
  "[&.is-active]:bg-[rgb(186_255_41_/_10%)]",
  "[&.is-active]:font-semibold [&.is-active]:text-[#baff29]",
  "[&.is-active]:shadow-[inset_3px_0_0_#baff29]",
  "[&.is-active]:[&>svg]:text-[#baff29]",
  "focus-visible:outline-2 focus-visible:outline-[#baff29]",
  "focus-visible:outline-offset-2",
].join(" ");

const navGroupToggleClass = [
  "relative flex min-h-[38px] w-full min-w-0 items-center",
  "justify-between gap-2 rounded-[7px] border border-transparent",
  "bg-transparent px-2 py-0 text-left font-[inherit]",
  "text-[10px] font-medium text-[#b0c1d0]",
  "transition-[background,color,border-color] duration-150 ease-in-out",
  "hover:bg-[#1d2732] hover:text-[#fffffa]",
  "hover:[&>span>svg]:text-[#baff29]",
  "[&>span>svg]:text-[#91a9bc]",
  "[&>span>svg]:[stroke-width:1.8]",
  "[&>svg]:shrink-0 [&>svg]:text-[#91a9bc]",
  "[&>svg]:[stroke-width:1.8]",
  "[&.is-active]:bg-[rgb(186_255_41_/_7%)] [&.is-active]:text-[#baff29]",
  "[&.is-active]:[&>span>svg]:text-[#baff29]",
  "[&.is-active]:[&>svg]:text-[#baff29]",
  "focus-visible:outline-2 focus-visible:outline-[#baff29]",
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
        <div className="mt-[2px] ml-[10px] flex flex-col gap-[2px] border-l border-[#31516b] pl-[7px]">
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

function ProfileDropdown({
  displayName,
  email,
  initial,
}: {
  displayName: string;
  email: string;
  initial: string;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (!dropdownRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setIsOpen(false);
      triggerRef.current?.focus();
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    dropdownRef.current?.querySelector<HTMLElement>("nav a")?.focus();
  }, [isOpen]);

  const menuItemClassName =
    "flex min-h-10 w-full items-center gap-[10px] rounded-[9px] border border-transparent bg-transparent px-[10px] text-left text-[12px] font-medium !text-[#91a9bc] no-underline transition-colors hover:bg-[#1d2732] hover:!text-[#baff29] focus-visible:!text-[#baff29] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2 [&>svg]:shrink-0 [&>svg]:text-[#91a9bc] hover:[&>svg]:text-[#baff29] focus-visible:[&>svg]:text-[#baff29]";

  return (
    <div ref={dropdownRef} className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        className={[
          "layout-topbar-profile inline-flex h-10 min-h-10 shrink-0",
          "w-auto min-w-10 max-w-[220px] flex-row flex-nowrap",
          "cursor-pointer items-center justify-center gap-[7px]",
          "rounded-none border-0 border-l border-solid",
          "border-l-[#31516b] bg-transparent py-0 pr-0 pl-[10px]",
          "text-inherit",
          "max-[900px]:!h-10 max-[900px]:!min-h-10",
          "max-[900px]:!w-10 max-[900px]:!min-w-10",
          "max-[900px]:!max-w-10 max-[900px]:!justify-center",
          "max-[900px]:!border-l-0 max-[900px]:!p-0",
          "max-[900px]:[&_.layout-topbar-profile-copy]:!hidden",
          "max-[900px]:[&>svg]:!hidden",
          "max-[600px]:!h-8 max-[600px]:!min-h-8",
          "max-[600px]:!w-8 max-[600px]:!min-w-8",
          "max-[600px]:!max-w-8 max-[600px]:!flex-[0_0_32px]",
          "max-[600px]:!p-0",
          "max-[380px]:!h-7 max-[380px]:!min-h-7",
          "max-[380px]:!w-7 max-[380px]:!min-w-7",
          "max-[380px]:!max-w-7 max-[380px]:!flex-[0_0_28px]",
          "hover:[&_.layout-topbar-profile-copy_strong]:text-[#baff29]",
          "focus-visible:outline-2 focus-visible:outline-[rgb(186_255_41_/_45%)]",
          "focus-visible:outline-offset-2",
          isOpen
            ? "[&_.layout-topbar-profile-copy_strong]:text-[#baff29]"
            : "",
        ].join(" ")}
        aria-label="Buka menu profil"
        aria-expanded={isOpen}
        aria-controls={isOpen ? "profile-dropdown" : undefined}
        onClick={() => setIsOpen((open) => !open)}
      >
        <span
          className={[
            "layout-avatar layout-avatar-small grid h-[35px] w-[35px]",
            "shrink-0 flex-[0_0_35px] place-items-center rounded-full",
            "border border-[rgb(186_255_41_/_24%)] bg-[#0b3b64] text-[12px] font-bold text-[#baff29]",
            "max-[600px]:!h-[26px] max-[600px]:!w-[26px]",
            "max-[600px]:!min-w-[26px] max-[600px]:!flex-[0_0_26px]",
            "max-[380px]:!h-6 max-[380px]:!w-6",
            "max-[380px]:!min-w-6 max-[380px]:!flex-[0_0_24px]",
            "max-[380px]:!text-[11px]",
          ].join(" ")}
          aria-hidden="true"
        >
          {initial}
        </span>

        <span className="layout-topbar-profile-copy flex min-w-0 flex-col gap-[2px] overflow-hidden">
          <strong className="overflow-hidden text-ellipsis whitespace-nowrap text-[9px] font-semibold text-[#fffffa]">
            {displayName}
          </strong>
          <span className="overflow-hidden text-ellipsis whitespace-nowrap text-[8px] text-[#9bb2c4]">
            {email || "Pengaturan akun"}
          </span>
        </span>

        <ChevronDown
          size={15}
          className={`shrink-0 text-[#91a9bc] transition-transform duration-150 ${isOpen ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          id="profile-dropdown"
          className="absolute top-[calc(100%+10px)] right-0 z-[1300] w-[min(260px,calc(100vw-24px))] rounded-2xl border border-[#293440] bg-[#11161d] p-2 shadow-[0_18px_48px_rgb(0_0_0_/_48%)]"
          aria-label="Menu profil"
        >
          <div className="border-b border-[#293440] px-[10px] pt-2 pb-[10px]">
            <p className="m-0 truncate text-[12px] font-semibold text-[#fffffa]">
              {displayName}
            </p>
            <p className="mt-1 mb-0 truncate text-[10px] text-[#9bb2c4]">
              {email}
            </p>
          </div>

          <nav className="grid gap-1 py-2" aria-label="Menu akun">
            <NavLink
              to="/profile"
              className={menuItemClassName}
              onClick={() => setIsOpen(false)}
            >
              <UserRound size={17} aria-hidden="true" />
              <span>Profil</span>
            </NavLink>

            <div className="flex min-h-10 items-center gap-[10px] rounded-[9px] px-[10px] text-[12px] font-medium text-[#657687]">
              <Moon size={17} className="shrink-0" aria-hidden="true" />
              <span className="flex-1">Dark mode</span>
              <span className="rounded-[5px] border border-[#293440] bg-[#0b1016] px-[6px] py-[3px] text-[8px] font-bold uppercase tracking-[0.04em] text-[#91a9bc]">
                Soon
              </span>
            </div>

            <NavLink
              to="/change-password"
              className={menuItemClassName}
              onClick={() => setIsOpen(false)}
            >
              <ShieldCheck size={17} aria-hidden="true" />
              <span>Ganti kata sandi</span>
            </NavLink>
            <NavLink
              to="/preferences"
              className={menuItemClassName}
              onClick={() => setIsOpen(false)}
            >
              <Settings2 size={17} aria-hidden="true" />
              <span>Preferensi</span>
            </NavLink>

          </nav>
        </div>
      )}
    </div>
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
  const mobileActionTriggerRef = useRef<HTMLButtonElement | null>(null);
  const assistantRef = useRef<AIAssistantWidgetHandle | null>(null);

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
        "m-0 overflow-clip rounded-none border-0 bg-[#080a0e] shadow-none",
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
          "flex-col overflow-y-auto border-r border-[#293440]",
          "bg-[#080a0e] px-[13px] py-5 text-[#fffffa]",
          "min-[1400px]:w-[255px] min-[1400px]:min-w-[255px]",
          "min-[1400px]:px-4 min-[1400px]:pt-[22px] min-[1400px]:pb-[17px]",
          "max-[1050px]:w-[180px]",
          "max-[900px]:fixed max-[900px]:inset-y-0 max-[900px]:left-0",
          "max-[900px]:z-[1002] max-[900px]:w-[min(290px,calc(100vw-48px))]",
          "max-[900px]:min-w-0 max-[900px]:px-4 max-[900px]:pt-[18px]",
          "max-[900px]:pb-4 max-[900px]:shadow-[18px_0_50px_rgb(0_0_0_/_42%)]",
          "max-[900px]:-translate-x-[105%] max-[900px]:invisible",
          "max-[900px]:transition-[transform,visibility] max-[900px]:duration-200",
          "max-[900px]:[&.is-mobile-open]:visible",
          "max-[900px]:[&.is-mobile-open]:translate-x-0",
          "motion-reduce:transition-none",
          isMobileNavOpen ? "is-mobile-open" : "",
        ].join(" ")}
      >
        <div
          className={[
            "hidden items-center justify-between px-[6px] pb-[17px]",
            "text-[10px] font-bold tracking-[0.12em] text-[#b0c1d0]",
            "max-[900px]:flex",
          ].join(" ")}
        >
          <span>NAVIGATION</span>

          <button
            type="button"
            className={[
              "inline-grid h-[27px] w-[27px] shrink-0 place-items-center",
              "rounded-[7px] border border-transparent bg-transparent",
              "text-[#b0c1d0] hover:bg-[#1d2732] hover:text-[#fffffa]",
              "focus-visible:outline-2 focus-visible:outline-[#baff29]",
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
            className="flex min-w-0 flex-1 items-center gap-[10px] p-0 text-[#fffffa] no-underline"
            aria-label="Fintech AI dashboard"
            onClick={closeMobileNavigation}
          >
            <span
              className="relative grid h-[25px] w-[23px] shrink-0 place-items-center rounded bg-[#baff29] text-[13px] font-extrabold text-[#002a54]"
              aria-hidden="true"
            >
              F
            </span>

            <span className="flex min-w-0 flex-col gap-[2px]">
              <strong className="overflow-hidden text-ellipsis whitespace-nowrap text-[15px] font-bold tracking-[-0.4px] text-[#fffffa]">
                Fintech AI
              </strong>
              <span className="overflow-hidden text-ellipsis whitespace-nowrap text-[9px] text-[#9bb2c4]">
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
            "border-t border-[#293440] pt-[13px]",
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
                "font-medium text-[#b0c1d0] no-underline",
                "transition-[color,background-color,border-color] duration-150",
                "hover:bg-[#1d2732] hover:text-[#baff29]",
                "focus-visible:outline-2 focus-visible:outline-[#baff29]",
                "focus-visible:outline-offset-2",
                isActive
                  ? "is-active border-[rgb(186_255_41_/_24%)] bg-[rgb(186_255_41_/_10%)] text-[#baff29]"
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
              "font-medium text-[#b0c1d0] transition-[color,background-color,border-color]",
              "duration-150 hover:bg-[rgb(229_72_77_/_10%)] hover:text-[#ff9292]",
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
              className="m-0 px-[9px] text-[10px] leading-[1.5] text-[#ff9292]"
              role="alert"
            >
              {logoutError}
            </p>
          )}

          <div
            className={[
              "mt-[7px] rounded-xl border border-[#31516b]",
              "bg-[#11161d] px-[11px] pt-[13px] pb-3",
              "max-[560px]:px-[10px] max-[560px]:py-3",
            ].join(" ")}
          >
            <div className="flex items-center justify-between gap-[7px]">
              <strong className="text-[12px] font-bold text-[#fffffa]">
                Upgrade Pro!
              </strong>
              <Crown
                size={17}
                strokeWidth={1.9}
                className="shrink-0 text-[#baff29]"
                aria-hidden="true"
              />
            </div>

            <p className="mt-2 mb-3 text-[10px] leading-[1.55] text-[#b0c1d0]">
              Tingkatkan pengalaman finansial dengan fitur dan analisis yang
              lebih lengkap.
            </p>

            <div className="flex items-center gap-[11px]">
              <NavLink
                to="/plans"
                className={[
                  "inline-flex min-h-[30px] items-center justify-center gap-[5px]",
                  "rounded-[7px] border border-[#baff29] bg-[#baff29]",
                  "px-[10px] text-[10px] font-bold text-[#002a54] no-underline",
                  "transition-[background-color,border-color,transform] duration-150",
                  "hover:-translate-y-px hover:border-[#d0ff68] hover:bg-[#d0ff68]",
                  "focus-visible:outline-2 focus-visible:outline-[rgb(186_255_41_/_45%)]",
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
                  "text-[10px] font-medium text-[#b0c1d0] no-underline",
                  "hover:text-[#baff29] hover:underline",
                  "focus-visible:outline-2 focus-visible:outline-[rgb(186_255_41_/_45%)]",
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
            "border-b border-[#293440] bg-[#080a0e] px-8 py-[9px]",
            "max-[820px]:relative max-[820px]:min-h-[60px]",
            "max-[820px]:gap-2 max-[820px]:px-[18px]",
            "max-[820px]:py-2",
            "max-[560px]:min-h-[56px] max-[560px]:px-3",
            "max-[560px]:py-[7px]",
            "[&_*]:box-border",
            "max-[900px]:gap-2",
            "max-[600px]:gap-[6px]",
            "max-[380px]:gap-1",
          ].join(" ")}
        >
          <div className="flex min-w-0 max-w-none flex-[1_1_0%] flex-row items-center gap-[10px] max-[600px]:gap-[6px] max-[380px]:gap-1">
            <button
              type="button"
              className={[
                "hidden h-[38px] w-[38px] shrink-0 items-center justify-center",
                "rounded-[10px] border border-[#293440] bg-[#11161d] text-[#fffffa]",
                "layout-mobile-menu-button",
                "max-[900px]:inline-flex",
                "max-[600px]:!h-[34px] max-[600px]:!w-[34px]",
                "max-[380px]:!h-[30px] max-[380px]:!w-[30px]",
                "focus-visible:outline-2 focus-visible:outline-[rgb(186_255_41_/_45%)]",
                "focus-visible:outline-offset-2",
              ].join(" ")}
              aria-label={isMobileNavOpen ? "Tutup navigasi" : "Buka navigasi"}
              aria-expanded={isMobileNavOpen}
              onClick={() => setIsMobileNavOpen((open) => !open)}
            >
              <Menu size={18} aria-hidden="true" />
            </button>

            <div className="flex min-w-0 max-w-full flex-[1_1_0%] flex-col gap-[2px]">
              <span className="mb-0 hidden text-[10px] leading-[1.2]">
                PERSONAL FINANCE
              </span>
              <h1 className="mt-px mb-0 overflow-hidden text-ellipsis whitespace-nowrap text-[16px] font-bold leading-[1.25] tracking-[-0.3px] text-[#fffffa] max-[600px]:text-[18px] max-[380px]:text-[15px]">
                {pageHeading.title}
              </h1>
              <p className="mt-[2px] mb-0 overflow-hidden text-ellipsis whitespace-nowrap text-[10px] leading-[1.35] text-[#9bb2c4] max-[600px]:hidden">
                {pageHeading.description}
              </p>
            </div>
          </div>

          <div className="ml-auto flex w-max min-w-max max-w-none shrink-0 flex-row flex-nowrap items-center justify-end gap-2 max-[900px]:gap-[6px] max-[600px]:gap-[6px] max-[380px]:gap-1">
            {showTransactionActions && (
              <div className="inline-flex shrink-0 flex-row flex-nowrap items-center justify-end gap-2 max-[900px]:gap-[5px] max-[600px]:gap-[6px] max-[380px]:gap-[5px] max-[600px]:hidden">
                <Link
                  to="/transactions/transfer"
                  className={[
                    "inline-flex h-10 min-h-10 shrink-0 items-center justify-center",
                    "gap-[9px] whitespace-nowrap rounded-[10px]",
                    "border border-[#293440] bg-[#11161d] px-3",
                    "text-[12px] font-semibold !text-[#b0c1d0] no-underline",
                    "hover:border-[#526579] hover:bg-[#1d2732] hover:!text-[#b0c1d0]",
                    "max-[600px]:!h-8 max-[600px]:!min-h-8",
                    "max-[600px]:!w-8 max-[600px]:!min-w-8 max-[600px]:!max-w-8",
                    "max-[600px]:!flex-[0_0_32px] max-[600px]:!gap-0 max-[600px]:!p-0",
                    "max-[380px]:!h-7 max-[380px]:!min-h-7",
                    "max-[380px]:!w-7 max-[380px]:!min-w-7",
                    "max-[380px]:!max-w-7 max-[380px]:!flex-[0_0_28px]",
                    "focus-visible:outline-2 focus-visible:outline-[rgb(186_255_41_/_45%)]",
                    "focus-visible:outline-offset-2",
                  ].join(" ")}
                  aria-label="Transfer dana antar rekening"
                  title="Transfer dana"
                >
                  <ArrowLeftRight
                    size={17}
                    className="!text-[#baff29]"
                    aria-hidden="true"
                  />
                  <span className="!text-[#b0c1d0] max-[600px]:hidden">
                    Transfer
                  </span>
                </Link>

                <Link
                  to="/transactions/new"
                  className={[
                    "inline-flex h-10 min-h-10 shrink-0 items-center justify-center",
                    "gap-[9px] whitespace-nowrap rounded-[10px]",
                    "border border-[#baff29] bg-[#baff29] px-[14px]",
                    "text-[12px] font-semibold text-[#002a54] no-underline",
                    "shadow-[0_2px_10px_rgb(186_255_41_/_14%)]",
                    "hover:border-[#d0ff68] hover:bg-[#d0ff68] hover:text-[#002a54]",
                    "max-[600px]:!h-8 max-[600px]:!min-h-8",
                    "max-[600px]:!w-8 max-[600px]:!min-w-8 max-[600px]:!max-w-8",
                    "max-[600px]:!flex-[0_0_32px] max-[600px]:!gap-0 max-[600px]:!p-0",
                    "max-[380px]:!h-7 max-[380px]:!min-h-7",
                    "max-[380px]:!w-7 max-[380px]:!min-w-7",
                    "max-[380px]:!max-w-7 max-[380px]:!flex-[0_0_28px]",
                    "focus-visible:outline-2 focus-visible:outline-[rgb(186_255_41_/_45%)]",
                    "focus-visible:outline-offset-2",
                  ].join(" ")}
                  aria-label="Tambah transaksi baru"
                  title="Tambah transaksi"
                >
                  <span
                    className={[
                      "text-[19px] font-normal leading-none",
                      "max-[600px]:inline-flex max-[600px]:items-center",
                      "max-[600px]:justify-center max-[600px]:text-[18px]",
                    ].join(" ")}
                    aria-hidden="true"
                  >
                    +
                  </span>
                  <span className="max-[600px]:hidden">Tambah transaksi</span>
                </Link>
              </div>
            )}

            <div className="inline-flex shrink-0 flex-row flex-nowrap items-center justify-end gap-2 max-[900px]:gap-[5px] max-[600px]:gap-[6px] max-[380px]:gap-[5px]">
              <NotificationBell />

              <ProfileDropdown
                displayName={displayName}
                email={user?.email || ""}
                initial={initial}
              />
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

      <MobileActionMenu
        triggerRef={mobileActionTriggerRef}
        showTransactionActions={showTransactionActions}
        onOpenAssistant={() => assistantRef.current?.open()}
      />
      <AIAssistantWidget
        ref={assistantRef}
        onMobileCloseFocus={() => mobileActionTriggerRef.current?.focus()}
      />
    </div>
  );
}
