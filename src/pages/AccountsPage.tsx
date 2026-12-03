import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";

import { ApiRequestError, apiClient } from "../lib/api-client";
import { AnimatedNumberValue } from "../components/ui/AnimatedNumberValue";
import { CustomSelect } from "../components/ui/CustomSelect";
import { Link } from "react-router-dom";
import {
  Archive,
  Banknote,
  CreditCard,
  Eye,
  Landmark,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Wallet,
} from "lucide-react";

gsap.registerPlugin(useGSAP);

type AccountType = "CASH" | "BANK" | "E_WALLET" | "CREDIT_CARD" | "OTHER";

interface Account {
  id: string;
  userId: string;
  name: string;
  type: AccountType;
  openingBalance: string;
  currency: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  currentBalance?: string | null;
  balanceLoadFailed?: boolean;
}

interface AccountForm {
  name: string;
  type: AccountType;
  openingBalance: string;
}

type FormMode = "create" | "edit";

const ACCOUNT_TYPES: { value: AccountType; label: string }[] = [
  { value: "CASH", label: "Tunai" },
  { value: "BANK", label: "Rekening bank" },
  { value: "E_WALLET", label: "Dompet digital" },
  { value: "CREDIT_CARD", label: "Kartu kredit" },
  { value: "OTHER", label: "Lainnya" },
];

const EMPTY_FORM: AccountForm = {
  name: "",
  type: "BANK",
  openingBalance: "0",
};

const currencyFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 2,
});

const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeZone: "Asia/Jakarta",
});

function formatCurrency(value: string | number): string {
  const amount = Number(value);

  return Number.isFinite(amount) ? currencyFormatter.format(amount) : "—";
}

function formatDate(value: string): string {
  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? "—" : dateFormatter.format(date);
}

function getAccountTypeLabel(type: AccountType): string {
  return ACCOUNT_TYPES.find((item) => item.value === type)?.label ?? type;
}

function isAccountType(value: string): value is AccountType {
  return ACCOUNT_TYPES.some((item) => item.value === value);
}

function getAccountBrand(name: string): string | null {
  const normalizedName = name.toLocaleLowerCase("id-ID");
  const brands = [
    { name: "BCA", pattern: /\bbca\b/ },
    { name: "BRI", pattern: /\bbri\b/ },
    { name: "mandiri", pattern: /\bmandiri\b/ },
    { name: "JAGO", pattern: /\bjago\b/ },
    { name: "DANA", pattern: /\bdana\b/ },
    { name: "GoPay", pattern: /\bgo\s?pay\b/ },
  ];

  return brands.find((brand) => brand.pattern.test(normalizedName))?.name ?? null;
}

function AccountTypeIcon({ type }: { type: AccountType }) {
  const iconProps = { size: 18, strokeWidth: 1.8, "aria-hidden": true as const };

  switch (type) {
    case "CASH":
      return <Banknote {...iconProps} />;
    case "BANK":
      return <Landmark {...iconProps} />;
    case "E_WALLET":
      return <Wallet {...iconProps} />;
    case "CREDIT_CARD":
      return <CreditCard {...iconProps} />;
    case "OTHER":
      return <Layers {...iconProps} />;
  }
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 409) {
      return "Nama akun tersebut sudah digunakan. Gunakan nama yang berbeda.";
    }

    if (error.status === 404) {
      return "Akun tidak ditemukan atau sudah diarsipkan. Muat ulang daftar akun.";
    }

    if (error.status === 400) {
      return `Data akun tidak valid: ${error.message}`;
    }

    return error.message;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "Terjadi kesalahan. Silakan coba kembali.";
}

export function AccountsPage() {
  const pageRef = useRef<HTMLElement | null>(null);
  const hasPlayedEntranceRef = useRef(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [notice, setNotice] = useState("");

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<FormMode>("create");
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [form, setForm] = useState<AccountForm>(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const [accountToArchive, setAccountToArchive] = useState<Account | null>(
    null,
  );
  const [archiving, setArchiving] = useState(false);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | "ACTIVE" | "ARCHIVED"
  >("ALL");

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setPageError("");

    try {
      const result = await apiClient.get<Account[]>("accounts");

      // The accounts collection exposes openingBalance only. Fetch the authoritative
      // running balance separately for each account rather than mislabeling it.
      const withBalances = await Promise.all(
        result.map(async (account) => {
          try {
            const balance = await apiClient.get<{
              accountId: string;
              balance: string;
              currency: string;
            }>(`accounts/${encodeURIComponent(account.id)}/balance`);

            return {
              ...account,
              currentBalance: balance.balance,
              balanceLoadFailed: false,
            };
          } catch {
            return {
              ...account,
              currentBalance: null,
              balanceLoadFailed: true,
            };
          }
        }),
      );

      setAccounts(withBalances);
    } catch (error) {
      setPageError(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  useGSAP(
    () => {
      if (loading || hasPlayedEntranceRef.current) return;

      hasPlayedEntranceRef.current = true;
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
    { scope: pageRef, dependencies: [loading] },
  );

  useGSAP(
    () => {
      if (!isFormOpen && !accountToArchive) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      const backdrop = pageRef.current?.querySelector<HTMLElement>(
        "[data-account-modal-backdrop]",
      );
      const panel = pageRef.current?.querySelector<HTMLElement>(
        "[data-account-modal-panel]",
      );

      if (!backdrop || !panel) return;

      gsap.fromTo(
        backdrop,
        { autoAlpha: 0 },
        { autoAlpha: 1, duration: 0.18, ease: "power2.out" },
      );
      gsap.fromTo(
        panel,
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
      dependencies: [isFormOpen, accountToArchive],
      revertOnUpdate: true,
    },
  );

  const filteredAccounts = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase("id-ID");

    return accounts.filter((account) => {
      const matchesSearch =
        normalizedSearch.length === 0 ||
        account.name.toLocaleLowerCase("id-ID").includes(normalizedSearch) ||
        getAccountTypeLabel(account.type)
          .toLocaleLowerCase("id-ID")
          .includes(normalizedSearch);

      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "ACTIVE" && account.isActive) ||
        (statusFilter === "ARCHIVED" && !account.isActive);

      return matchesSearch && matchesStatus;
    });
  }, [accounts, search, statusFilter]);

  const activeAccounts = useMemo(
    () => accounts.filter((account) => account.isActive),
    [accounts],
  );

  const activeCurrentBalance = useMemo(() => {
    if (
      activeAccounts.length === 0 ||
      activeAccounts.some(
        (account) =>
          account.balanceLoadFailed || account.currentBalance == null,
      )
    ) {
      return null;
    }

    return activeAccounts.reduce(
      (total, account) => total + Number(account.currentBalance),
      0,
    );
  }, [activeAccounts]);

  function openCreateForm() {
    setFormMode("create");
    setEditingAccountId(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setPageError("");
    setNotice("");
    setIsFormOpen(true);
  }

  function openEditForm(account: Account) {
    if (!account.isActive) return;

    setFormMode("edit");
    setEditingAccountId(account.id);
    setForm({
      name: account.name,
      type: account.type,
      openingBalance: account.openingBalance,
    });
    setFormError("");
    setPageError("");
    setNotice("");
    setIsFormOpen(true);
  }

  function closeForm() {
    if (saving) return;

    setIsFormOpen(false);
    setFormError("");
    setEditingAccountId(null);
    setForm(EMPTY_FORM);
  }

  function updateField<K extends keyof AccountForm>(
    key: K,
    value: AccountForm[K],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (saving) return;

    setFormError("");

    const name = form.name.trim();

    if (!name) {
      setFormError("Nama akun wajib diisi.");
      return;
    }

    if (name.length > 100) {
      setFormError("Nama akun maksimal 100 karakter.");
      return;
    }

    if (
      formMode === "create" &&
      accounts.some(
        (account) =>
          account.name.trim().toLocaleLowerCase("id-ID") ===
          name.toLocaleLowerCase("id-ID"),
      )
    ) {
      setFormError("Nama akun sudah digunakan. Pilih nama yang berbeda.");
      return;
    }

    const openingBalance = Number(form.openingBalance);

    if (
      formMode === "create" &&
      (!form.openingBalance.trim() ||
        !Number.isFinite(openingBalance) ||
        openingBalance < 0)
    ) {
      setFormError("Saldo awal harus berupa angka nol atau lebih.");
      return;
    }

    if (
      formMode === "create" &&
      !/^\d+(\.\d{1,4})?$/.test(form.openingBalance.trim())
    ) {
      setFormError("Saldo awal hanya boleh memiliki maksimal 4 angka desimal.");
      return;
    }

    setSaving(true);

    try {
      if (formMode === "create") {
        const created = await apiClient.post<Account>("accounts", {
          name,
          type: form.type,
          openingBalance,
          currency: "IDR",
        });

        setAccounts((current) => [
          created,
          ...current.filter((account) => account.id !== created.id),
        ]);
        setNotice(`Akun "${created.name}" berhasil dibuat.`);
      } else {
        if (!editingAccountId) {
          setFormError(
            "ID akun tidak ditemukan. Tutup formulir lalu coba lagi.",
          );
          return;
        }

        const updated = await apiClient.patch<Account>(
          `accounts/${encodeURIComponent(editingAccountId)}`,
          {
            name,
            type: form.type,
          },
        );

        setAccounts((current) =>
          current.map((account) =>
            account.id === updated.id ? updated : account,
          ),
        );
        setNotice(`Akun "${updated.name}" berhasil diperbarui.`);
      }

      setIsFormOpen(false);
      setEditingAccountId(null);
      setForm(EMPTY_FORM);
    } catch (error) {
      setFormError(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive() {
    if (!accountToArchive || archiving) return;

    setArchiving(true);
    setPageError("");
    setNotice("");

    try {
      await apiClient.delete<{ message: string }>(
        `accounts/${encodeURIComponent(accountToArchive.id)}`,
      );

      const archivedName = accountToArchive.name;

      setAccountToArchive(null);
      setNotice(`Akun "${archivedName}" berhasil diarsipkan.`);
      await loadAccounts();
    } catch (error) {
      setPageError(getErrorMessage(error));
    } finally {
      setArchiving(false);
    }
  }

  return (
    <section
      ref={pageRef}
      className="grid w-full min-w-0 gap-6 text-[13px] leading-[1.5] font-normal text-[#fffffa] max-[600px]:gap-[18px]"
    >
      {pageError && (
        <div
          className="flex items-start justify-between gap-3 rounded-xl border border-[#6b3438] bg-[#2b171a] p-[13px_15px] text-xs leading-[1.6] text-[#ffb4b4]"
          role="alert"
        >
          <span className="min-w-0">{pageError}</span>
          <button
            type="button"
            className="shrink-0 rounded-lg border border-[#6b3438] bg-[#341c20] px-3 py-1.5 text-[11px] font-semibold text-[#ffb4b4] transition-colors hover:bg-[#452326] disabled:cursor-not-allowed disabled:opacity-55"
            onClick={() => void loadAccounts()}
            disabled={loading}
          >
            {loading ? "Memuat…" : "Coba lagi"}
          </button>
        </div>
      )}

      {notice && (
        <div
          className="flex items-start justify-between gap-3 rounded-xl border border-[#315d49] bg-[#11281d] p-[13px_15px] text-xs leading-[1.6] text-[#a6e2bf]"
          role="status"
        >
          <span className="min-w-0">{notice}</span>
          <button
            type="button"
            className="shrink-0 rounded-md border-0 bg-transparent px-1 text-lg leading-none text-[#a6e2bf] hover:text-[#d4f7e2]"
            aria-label="Tutup notifikasi"
            onClick={() => setNotice("")}
          >
            ×
          </button>
        </div>
      )}

      <div className="grid grid-cols-3 gap-4 max-[1000px]:grid-cols-2 max-[1000px]:[&>article:last-child]:col-span-full max-[650px]:grid-cols-1 max-[650px]:gap-[10px]">
        <article data-dashboard-entrance className="flex min-w-0 items-start gap-[14px] rounded-[15px] border border-[#293440] bg-[#11161d] p-5 shadow-[0_12px_30px_rgb(0_0_0_/_16%)] max-[650px]:p-4">
          <div className="grid w-full min-w-0 gap-1.5">
            <p className="m-0 text-[11px] leading-[1.5] text-[#9bb2c4]">
              Total akun aktif
            </p>
            <div className="flex min-w-0 items-center gap-[10px]">
              <span className="grid size-[34px] shrink-0 place-items-center rounded-[10px] bg-[rgb(186_255_41_/_10%)] text-[#baff29]">
                <Wallet size={19} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <strong className="min-w-0 text-[clamp(18px,2vw,24px)] font-medium leading-[1.25] tracking-[-0.045em] text-[#fffffa]">
                {loading ? (
                  "—"
                ) : (
                  <AnimatedNumberValue
                    value={activeAccounts.length}
                    format={(value) => Math.round(value).toLocaleString("id-ID")}
                  />
                )}
              </strong>
            </div>
            <span className="text-[11px] leading-[1.5] text-[#9bb2c4]">
              Rekening yang belum diarsipkan
            </span>
          </div>
        </article>

        <article data-dashboard-entrance className="flex min-w-0 items-start gap-[14px] rounded-[15px] border border-[#293440] bg-[#11161d] p-5 shadow-[0_12px_30px_rgb(0_0_0_/_16%)] max-[650px]:p-4">
          <div className="grid w-full min-w-0 gap-1.5">
            <p className="m-0 text-[11px] leading-[1.5] text-[#9bb2c4]">
              Total saldo berjalan
            </p>
            <div className="flex min-w-0 items-center gap-[10px]">
              <span className="grid size-[34px] shrink-0 place-items-center rounded-[10px] bg-[rgb(186_255_41_/_10%)] text-[#baff29]">
                <Banknote size={19} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <strong className="min-w-0 [overflow-wrap:anywhere] text-[clamp(16px,1.8vw,22px)] font-medium leading-[1.25] tracking-[-0.045em] text-[#fffffa]">
                {loading || activeCurrentBalance === null ? (
                  "—"
                ) : (
                  <AnimatedNumberValue
                    value={activeCurrentBalance}
                    format={formatCurrency}
                  />
                )}
              </strong>
            </div>
            <span className="text-[11px] leading-[1.5] text-[#9bb2c4]">
              Saldo terkini seluruh akun aktif
            </span>
          </div>
        </article>

        <article data-dashboard-entrance className="flex min-w-0 items-start gap-[14px] rounded-[15px] border border-[#293440] bg-[#11161d] p-5 shadow-[0_12px_30px_rgb(0_0_0_/_16%)] max-[1000px]:col-span-full max-[650px]:col-auto max-[650px]:p-4">
          <div className="grid w-full min-w-0 gap-1.5">
            <p className="m-0 text-[11px] leading-[1.5] text-[#9bb2c4]">
              Jenis akun
            </p>
            <div className="flex min-w-0 items-center gap-[10px]">
              <span className="grid size-[34px] shrink-0 place-items-center rounded-[10px] bg-[#171e27] text-[#b0c1d0]">
                <Layers size={19} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <strong className="min-w-0 text-[clamp(18px,2vw,24px)] font-medium leading-[1.25] tracking-[-0.045em] text-[#fffffa]">
                {loading ? (
                  "—"
                ) : (
                  <AnimatedNumberValue
                    value={
                      new Set(activeAccounts.map((account) => account.type))
                        .size
                    }
                    format={(value) => Math.round(value).toLocaleString("id-ID")}
                  />
                )}
              </strong>
            </div>
            <span className="text-[11px] leading-[1.5] text-[#9bb2c4]">
              Jenis akun yang sedang digunakan
            </span>
          </div>
        </article>
      </div>

      <section
        data-dashboard-entrance
        className="min-w-0 overflow-hidden rounded-[15px] border border-[#293440] bg-[#11161d] shadow-[0_12px_30px_rgb(0_0_0_/_16%)]"
      >
        <div className="flex items-center justify-between gap-5 border-b border-[#293440] px-[22px] py-[21px] max-[650px]:items-start max-[650px]:flex-col max-[650px]:gap-[13px] max-[650px]:px-[14px] max-[650px]:py-[17px]">
          <div>
            <h3 className="m-0 mb-[5px] text-[15px] font-bold leading-[1.4] tracking-[-0.025em] text-[#fffffa]">
              Daftar akun
            </h3>
            <p className="m-0 text-[13px] leading-[1.7] text-[#9bb2c4]">
              {loading
                ? "Sedang memuat akun…"
                : `${filteredAccounts.length} akun ditampilkan`}
            </p>
          </div>

          <div className="flex min-w-0 shrink-0 items-center justify-end gap-[9px] max-[650px]:w-full max-[650px]:[&>button]:flex-1 max-[380px]:gap-[7px]">
            <button
              type="button"
              className="inline-flex h-8 min-h-8 items-center justify-center gap-1.5 rounded-[9px] border border-[#293440] bg-[#171e27] px-[10px] text-[11px] font-semibold text-[#b0c1d0] transition-[background,border-color,transform] hover:border-[#526579] hover:bg-[#1d2732] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2 max-[650px]:h-10 max-[650px]:min-h-10 max-[650px]:rounded-[10px] max-[380px]:gap-[5px] max-[380px]:px-[9px] max-[380px]:text-[11px]"
              onClick={() => void loadAccounts()}
              disabled={loading}
              aria-label="Segarkan daftar akun"
            >
              {loading ? (
                "Memuat…"
              ) : (
                <>
                  <RefreshCw size={15} strokeWidth={1.8} aria-hidden="true" />
                  Segarkan
                </>
              )}
            </button>

            <button
              type="button"
              className="inline-flex h-8 min-h-8 items-center justify-center gap-1.5 rounded-[9px] border border-[#baff29] bg-[#baff29] px-[10px] text-[11px] font-semibold text-[#002a54] shadow-[0_2px_10px_rgb(186_255_41_/_14%)] transition-[background,border-color,transform] hover:border-[#d0ff68] hover:bg-[#d0ff68] active:translate-y-px focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2 max-[650px]:h-10 max-[650px]:min-h-10 max-[650px]:rounded-[10px] max-[380px]:gap-[5px] max-[380px]:px-[9px] max-[380px]:text-[11px]"
              onClick={openCreateForm}
            >
              <Plus size={16} strokeWidth={2} aria-hidden="true" />
              Tambah akun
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
            <input
              type="search"
              className="block h-full w-full min-w-0 flex-1 border-0 bg-transparent p-0 text-[11px] text-[#fffffa] outline-none placeholder:text-[#657687]"
              style={{ outline: "none" }}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari akun berdasarkan nama atau jenis"
              aria-label="Cari nama atau jenis akun"
            />
          </label>

          <div className="flex shrink-0 items-center gap-[10px] whitespace-nowrap text-[11px] text-[#9bb2c4] max-[650px]:justify-between">
            <span>Status</span>
            <CustomSelect
              id="account-status-filter"
              label="Status"
              value={statusFilter}
              className="min-w-[155px] gap-0 [&>label]:sr-only"
              options={[
                { value: "ALL", label: "Semua akun" },
                { value: "ACTIVE", label: "Aktif" },
                { value: "ARCHIVED", label: "Diarsipkan" },
              ]}
              onChange={(value) => {
                if (
                  value === "ALL" ||
                  value === "ACTIVE" ||
                  value === "ARCHIVED"
                ) {
                  setStatusFilter(value);
                }
              }}
            />
          </div>
        </div>

        {loading ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center gap-[10px] px-5 py-8 text-center">
            <span className="size-[26px] animate-spin rounded-full border-[3px] border-[#293440] border-t-[#baff29] motion-reduce:animate-none" />
            <strong className="text-sm font-semibold tracking-[-0.015em] text-[#d3dee7]">
              Memuat daftar akun…
            </strong>
            <p className="m-0 max-w-[380px] text-xs leading-[1.7] text-[#9bb2c4]">
              Data sedang diambil dari server.
            </p>
          </div>
        ) : accounts.length === 0 ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center gap-[10px] px-5 py-8 text-center">
            <span className="grid size-[52px] place-items-center rounded-[15px] border border-[rgb(186_255_41_/_20%)] bg-[rgb(186_255_41_/_8%)] text-[#baff29]">
              <Wallet size={24} aria-hidden="true" />
            </span>
            <strong className="text-sm font-semibold tracking-[-0.015em] text-[#fffffa]">
              Belum ada akun keuangan
            </strong>
            <p className="m-0 mb-1.5 max-w-[380px] text-xs leading-[1.7] text-[#9bb2c4]">
              Tambahkan akun pertama untuk mulai mengatur sumber dana Anda.
            </p>
            <button
              type="button"
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-[10px] border border-[#baff29] bg-[#baff29] px-[14px] text-xs font-semibold text-[#002a54] transition-colors hover:border-[#d0ff68] hover:bg-[#d0ff68] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
              onClick={openCreateForm}
            >
              <Plus size={16} aria-hidden="true" />
              Tambah akun pertama
            </button>
          </div>
        ) : filteredAccounts.length === 0 ? (
          <div className="flex min-h-[240px] flex-col items-center justify-center gap-[10px] px-5 py-8 text-center">
            <strong className="text-sm font-semibold tracking-[-0.015em] text-[#fffffa]">
              Akun tidak ditemukan
            </strong>
            <p className="m-0 mb-1.5 max-w-[380px] text-xs leading-[1.7] text-[#9bb2c4]">
              Coba ubah kata kunci pencarian atau filter status.
            </p>
            <button
              type="button"
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-[10px] border border-[#293440] bg-[#171e27] px-[14px] text-xs font-semibold text-[#b0c1d0] transition-colors hover:border-[#526579] hover:bg-[#1d2732] hover:text-[#fffffa] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
              onClick={() => {
                setSearch("");
                setStatusFilter("ALL");
              }}
            >
              Reset filter
            </button>
          </div>
        ) : (
          <div className="w-full overflow-x-auto [scrollbar-width:thin]">
            <table className="w-full min-w-[850px] border-collapse text-left whitespace-nowrap">
              <thead className="bg-[#171e27] text-[#9bb2c4]">
                <tr>
                  <th className="px-[17px] py-[13px] text-[10px] font-semibold tracking-[0.025em]">Nama akun</th>
                  <th className="px-[17px] py-[13px] text-[10px] font-semibold tracking-[0.025em]">Jenis</th>
                  <th className="px-[17px] py-[13px] text-[10px] font-semibold tracking-[0.025em]">Saldo berjalan</th>
                  <th className="px-[17px] py-[13px] text-[10px] font-semibold tracking-[0.025em]">Status</th>
                  <th className="px-[17px] py-[13px] text-[10px] font-semibold tracking-[0.025em]">Dibuat pada</th>
                  <th className="px-[17px] py-[13px] text-right text-[10px] font-semibold tracking-[0.025em]">
                    <span className="sr-only">Aksi</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredAccounts.map((account) => {
                  const brand = getAccountBrand(account.name);

                  return (
                    <tr
                      key={account.id}
                      className="border-t border-[#293440] transition-colors hover:bg-[#171e27]/70"
                    >
                      <td className="px-[17px] py-[15px] text-[11px] leading-[1.5] text-[#b0c1d0]">
                        <div className="flex min-w-[175px] items-center gap-[11px]">
                          {brand ? (
                            <span
                              className={`grid size-9 shrink-0 place-items-center rounded-[10px] border border-[#293440] bg-[#171e27] text-[9px] font-extrabold tracking-[-0.04em] text-[#baff29] ${brand === "mandiri" || brand === "GoPay" ? "text-[8px]" : ""}`}
                              role="img"
                              aria-label={`Merek ${brand}`}
                            >
                              {brand}
                            </span>
                          ) : (
                            <span
                              className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-[#293440] bg-[#171e27] text-[#baff29]"
                              aria-hidden="true"
                            >
                              <AccountTypeIcon type={account.type} />
                            </span>
                          )}
                          <div className="grid min-w-0 gap-1">
                            <strong className="max-w-[220px] overflow-hidden text-ellipsis text-xs font-semibold tracking-[-0.015em] text-[#fffffa]">
                              {account.name}
                            </strong>
                            <span className="text-[10px] text-[#91a9bc]">
                              {account.currency}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-[17px] py-[15px] text-[11px] leading-[1.5] text-[#b0c1d0]">
                        {getAccountTypeLabel(account.type)}
                      </td>
                      <td className="px-[17px] py-[15px] text-right text-[11px] font-semibold tabular-nums text-[#fffffa]">
                        {account.balanceLoadFailed ||
                        account.currentBalance == null
                          ? "—"
                          : formatCurrency(account.currentBalance)}
                      </td>
                      <td className="px-[17px] py-[15px] text-[11px] leading-[1.5] text-[#b0c1d0]">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-[9px] py-[5px] text-[10px] font-semibold ${
                            account.isActive
                              ? "border-[#315d49] bg-[#11281d] text-[#a6e2bf]"
                              : "border-[#3c4651] bg-[#171e27] text-[#9bb2c4]"
                          }`}
                        >
                          <span
                            className={`size-1.5 rounded-full ${account.isActive ? "bg-[#7dd5a2]" : "bg-[#71808e]"}`}
                            aria-hidden="true"
                          />
                          {account.isActive ? "Aktif" : "Diarsipkan"}
                        </span>
                      </td>
                      <td className="px-[17px] py-[15px] text-[11px] leading-[1.5] text-[#9bb2c4]">
                        {formatDate(account.createdAt)}
                      </td>
                      <td className="px-[17px] py-[15px] text-[11px] leading-[1.5] text-[#b0c1d0]">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            className="grid size-9 place-items-center rounded-full border border-[#293440] bg-[#171e27] text-[#b0c1d0] transition-colors hover:border-[#baff29] hover:bg-[rgb(186_255_41_/_10%)] hover:text-[#baff29] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
                            aria-label={`Edit akun ${account.name}`}
                            title="Edit akun"
                            onClick={() => openEditForm(account)}
                            disabled={!account.isActive}
                          >
                            <Pencil size={16} strokeWidth={1.8} />
                          </button>

                          {account.isActive && (
                          <button
                            type="button"
                            className="grid size-9 place-items-center rounded-full border border-[#3c2d31] bg-[#21171a] text-[#e99898] transition-colors hover:border-[#e5484d] hover:bg-[rgb(229_72_77_/_14%)] hover:text-[#ffb4b4] focus-visible:outline-2 focus-visible:outline-[#ff9292] focus-visible:outline-offset-2"
                            aria-label={`Arsipkan akun ${account.name}`}
                            title="Arsipkan akun"
                            onClick={() => setAccountToArchive(account)}
                          >
                            <Archive size={16} strokeWidth={1.8} />
                          </button>
                          )}

                          <Link
                            to={`/accounts/${encodeURIComponent(account.id)}`}
                            className="grid size-9 place-items-center rounded-full border border-[#293440] bg-[#171e27] text-[#b0c1d0] transition-colors hover:border-[#baff29] hover:bg-[rgb(186_255_41_/_10%)] hover:text-[#baff29] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
                            aria-label={`Lihat detail akun ${account.name}`}
                            title="Lihat detail akun"
                          >
                            <Eye size={16} strokeWidth={1.8} />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

      </section>

      {isFormOpen && (
        <div
          data-account-modal-backdrop
          className="fixed inset-0 z-[1300] grid place-items-center overflow-y-auto bg-[rgb(4_7_10_/_72%)] p-6 backdrop-blur-[4px] max-[650px]:p-[14px]"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) {
              closeForm();
            }
          }}
        >
          <section
            data-account-modal-panel
            className="flex max-h-[min(90dvh,720px)] w-full max-w-[500px] flex-col overflow-y-auto rounded-[15px] border border-[#293440] bg-[#11161d] p-[21px_22px] text-[#fffffa] shadow-[0_24px_70px_rgb(0_0_0_/_48%)] max-[650px]:max-h-[92dvh] max-[650px]:rounded-[13px] max-[650px]:p-[17px]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="accounts-form-title"
          >
            <header className="mb-[18px] flex items-start justify-between gap-[14px] border-b border-[#293440] pb-[15px] max-[650px]:mb-[15px]">
              <div>
                <p className="m-0 text-[10px] font-bold tracking-[0.12em] text-[#baff29]">
                  {formMode === "create" ? "AKUN BARU" : "PENGATURAN AKUN"}
                </p>
                <h3
                  id="accounts-form-title"
                  className="mt-1.5 mb-[5px] text-base font-semibold leading-[1.4] tracking-[-0.35px] text-[#fffffa]"
                >
                  {formMode === "create" ? "Tambah akun" : "Edit akun"}
                </h3>
                <p className="m-0 text-[11px] leading-[1.7] text-[#9bb2c4]">
                  {formMode === "create"
                    ? "Masukkan informasi awal akun keuangan Anda."
                    : "Perbarui nama atau jenis akun. Saldo awal tidak dapat diubah."}
                </p>
              </div>
              <button
                type="button"
                className="grid size-[34px] shrink-0 place-items-center rounded-full border border-[#293440] bg-[#171e27] text-[19px] text-[#b0c1d0] transition-colors hover:border-[#526579] hover:bg-[#1d2732] hover:text-[#fffffa] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
                onClick={closeForm}
                disabled={saving}
                aria-label="Tutup formulir"
              >
                ×
              </button>
            </header>

            <form
              className="grid gap-[15px] max-[650px]:gap-[13px]"
              onSubmit={handleSubmit}
            >
              {formError && (
                <div
                  className="rounded-[10px] border border-[#6b3438] bg-[#2b171a] p-[12px_13px] text-xs leading-[1.6] text-[#ffb4b4]"
                  role="alert"
                >
                  {formError}
                </div>
              )}

              <label className="grid min-w-0 gap-[7px] text-[11px] font-medium leading-[1.5] text-[#d3dee7]">
                <span>Nama akun</span>
                <input
                  className="min-h-[41px] w-full min-w-0 rounded-[9px] border border-[#34404d] bg-[#0b1016] px-[11px] text-[11px] font-normal text-[#fffffa] outline-none transition-[border-color,box-shadow,background] placeholder:text-[#657687] focus:border-[#baff29] focus:bg-[#111820] focus:ring-[3px] focus:ring-[rgb(186_255_41_/_12%)] disabled:cursor-not-allowed disabled:border-[#293440] disabled:bg-[#171e27] disabled:text-[#657687]"
                  type="text"
                  value={form.name}
                  onChange={(event) => updateField("name", event.target.value)}
                  maxLength={100}
                  required
                  autoFocus
                  placeholder="Contoh: BCA Utama"
                />
                <small className="text-[10px] font-normal leading-[1.6] text-[#91a9bc]">
                  {form.name.length}/100 karakter
                </small>
              </label>

              <div>
                <CustomSelect
                  id="account-form-type"
                  label="Jenis akun"
                  value={form.type}
                  options={ACCOUNT_TYPES}
                  onChange={(value) => {
                    if (isAccountType(value)) updateField("type", value);
                  }}
                  required
                />
              </div>

              {formMode === "create" ? (
                <label className="grid min-w-0 gap-[7px] text-[11px] font-medium leading-[1.5] text-[#d3dee7]">
                  <span>Saldo awal (IDR)</span>
                  <input
                    className="min-h-[41px] w-full min-w-0 rounded-[9px] border border-[#34404d] bg-[#0b1016] px-[11px] text-[11px] font-normal text-[#fffffa] outline-none transition-[border-color,box-shadow,background] focus:border-[#baff29] focus:bg-[#111820] focus:ring-[3px] focus:ring-[rgb(186_255_41_/_12%)] disabled:cursor-not-allowed disabled:border-[#293440] disabled:bg-[#171e27] disabled:text-[#657687]"
                    type="number"
                    min="0"
                    max="999999999999999.9999"
                    step="0.0001"
                    value={form.openingBalance}
                    onChange={(event) =>
                      updateField("openingBalance", event.target.value)
                    }
                    required
                  />
                  <small className="text-[10px] font-normal leading-[1.6] text-[#91a9bc]">
                    Isi 0 jika akun belum memiliki saldo awal. Maksimal 4 angka
                    desimal.
                  </small>
                </label>
              ) : (
                <div className="rounded-[9px] border border-[#293440] bg-[#0b1016] px-3 py-[11px] text-[10px] leading-[1.7] text-[#9bb2c4]">
                  Saldo awal tidak dapat diubah setelah akun dibuat.
                </div>
              )}

              <div className="mt-[3px] flex flex-wrap items-center justify-end gap-[9px] border-t border-[#293440] pt-[14px] max-[650px]:flex-col-reverse max-[650px]:items-stretch">
                <button
                  type="button"
                  className="inline-flex min-h-10 items-center justify-center rounded-[10px] border border-[#293440] bg-[#171e27] px-[14px] text-xs font-semibold text-[#b0c1d0] transition-colors hover:border-[#526579] hover:bg-[#1d2732] hover:text-[#fffffa] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2 max-[650px]:w-full"
                  onClick={closeForm}
                  disabled={saving}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="inline-flex min-h-10 items-center justify-center rounded-[10px] border border-[#baff29] bg-[#baff29] px-[14px] text-xs font-semibold text-[#002a54] transition-colors hover:border-[#d0ff68] hover:bg-[#d0ff68] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2 max-[650px]:w-full"
                  disabled={saving}
                >
                  {saving
                    ? "Menyimpan…"
                    : formMode === "create"
                      ? "Buat akun"
                      : "Simpan perubahan"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {accountToArchive && (
        <div
          data-account-modal-backdrop
          className="fixed inset-0 z-[1300] grid place-items-center overflow-y-auto bg-[rgb(4_7_10_/_72%)] p-6 backdrop-blur-[4px] max-[650px]:p-[14px]"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !archiving) {
              setAccountToArchive(null);
            }
          }}
        >
          <section
            data-account-modal-panel
            className="flex max-h-[min(90dvh,720px)] w-full max-w-[430px] flex-col items-center overflow-y-auto rounded-[15px] border border-[#293440] bg-[#11161d] p-[25px] text-center text-[#fffffa] shadow-[0_24px_70px_rgb(0_0_0_/_48%)] max-[650px]:max-h-[92dvh] max-[650px]:rounded-[13px] max-[650px]:p-[18px]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="accounts-archive-title"
          >
            <span className="mb-[14px] grid size-11 place-items-center rounded-xl border border-[#6b3438] bg-[#2b171a] text-lg font-semibold text-[#ff9292]" aria-hidden="true">
              <Archive size={20} />
            </span>
            <h3 id="accounts-archive-title" className="mt-0 mb-2 text-base font-semibold text-[#fffffa]">
              Arsipkan akun ini?
            </h3>
            <p className="m-0 text-[11px] leading-[1.8] text-[#9bb2c4]">
              Akun <strong>{accountToArchive.name}</strong> akan diarsipkan.
              Akun ini tidak lagi muncul dalam daftar akun aktif. Pastikan
              transaksi yang terkait sudah dipertimbangkan sebelum melanjutkan.
            </p>
            <div className="mt-5 flex w-full flex-wrap items-center justify-end gap-[9px] border-t border-[#293440] pt-[14px] max-[650px]:flex-col-reverse max-[650px]:items-stretch">
              <button
                type="button"
                className="inline-flex min-h-10 items-center justify-center rounded-[10px] border border-[#293440] bg-[#171e27] px-[14px] text-xs font-semibold text-[#b0c1d0] transition-colors hover:border-[#526579] hover:bg-[#1d2732] hover:text-[#fffffa] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2 max-[650px]:w-full"
                onClick={() => setAccountToArchive(null)}
                disabled={archiving}
              >
                Batal
              </button>
              <button
                type="button"
                className="inline-flex min-h-10 items-center justify-center rounded-[10px] border border-[#e5484d] bg-[#e5484d] px-[14px] text-xs font-semibold text-[#1a0809] transition-colors hover:border-[#ff767a] hover:bg-[#ff767a] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-[#ff9292] focus-visible:outline-offset-2 max-[650px]:w-full"
                onClick={() => void handleArchive()}
                disabled={archiving}
              >
                {archiving ? "Mengarsipkan…" : "Ya, arsipkan"}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
