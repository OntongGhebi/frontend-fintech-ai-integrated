import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { FormEvent } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { Link } from "react-router-dom";
import { ApiRequestError, apiClient } from "../lib/api-client";
import { AnimatedNumberValue } from "../components/ui/AnimatedNumberValue";
import { CustomSelect } from "../components/ui/CustomSelect";
import { hasActiveCategoryChildren } from "../lib/category-utils";
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarClock,
  CircleAlert,
  CirclePlus,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";

gsap.registerPlugin(useGSAP);

type TransactionType = "INCOME" | "EXPENSE";
type Frequency = "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
type ActiveFilter = "ALL" | "ACTIVE" | "INACTIVE";

interface Account {
  id: string;
  name: string;
  currency: string;
  isActive: boolean;
}
interface Category {
  id: string;
  name: string;
  type: string;
  isActive: boolean;
  deletedAt?: string | null;
  children?: Array<{
    isActive?: boolean;
    deletedAt?: string | null;
  }>;
}
interface CategoryResponse {
  data: Category[];
}
interface RecurringTransaction {
  id: string;
  accountId?: string;
  categoryId?: string | null;
  type: TransactionType;
  amount: string | number;
  description: string | null;
  frequency: Frequency;
  startDate: string;
  endDate: string | null;
  nextRunAt: string;
  lastRunAt: string | null;
  isActive: boolean;
  account?: { id?: string; name?: string } | null;
  category?: { id?: string; name?: string } | null;
}
interface RecurringForm {
  type: TransactionType;
  accountId: string;
  categoryId: string;
  amount: string;
  description: string;
  frequency: Frequency;
  startDate: string;
  endDate: string;
}

const EMPTY_FORM: RecurringForm = {
  type: "EXPENSE",
  accountId: "",
  categoryId: "",
  amount: "",
  description: "",
  frequency: "MONTHLY",
  startDate: new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Jakarta",
  }),
  endDate: "",
};
const FREQUENCIES: { value: Frequency; label: string }[] = [
  { value: "DAILY", label: "Harian" },
  { value: "WEEKLY", label: "Mingguan" },
  { value: "MONTHLY", label: "Bulanan" },
  { value: "YEARLY", label: "Tahunan" },
];

const formFieldClassName =
  "grid min-w-0 gap-[7px] text-[11px] font-medium text-[#d3dee7]";
const formInputClassName =
  "h-[41px] w-full min-w-0 rounded-[9px] border border-[#34404d] bg-[#0b1016] px-[11px] text-xs font-normal text-[#fffffa] outline-none transition-[border-color,box-shadow] placeholder:text-[#657687] focus:border-[#baff29]/70 focus:shadow-[0_0_0_3px_rgb(186_255_41_/_9%)] disabled:cursor-not-allowed disabled:opacity-50";
const primaryButtonClassName =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-[10px] border border-[#baff29] bg-[#baff29] px-4 text-xs font-semibold text-[#002a54] transition-[transform,background-color,box-shadow] hover:-translate-y-px hover:bg-[#caff55] hover:shadow-[0_6px_18px_rgb(186_255_41_/_14%)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#baff29] disabled:cursor-not-allowed disabled:opacity-50";
const secondaryButtonClassName =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-[9px] border border-[#34404d] bg-[#0b1016] px-4 text-[11px] font-medium text-[#d3dee7] transition-colors hover:border-[#526579] hover:bg-[#171e27] focus-visible:outline-2 focus-visible:outline-[#baff29] disabled:cursor-not-allowed disabled:opacity-50";

function currency(value: number | string): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}
function dateLabel(value?: string | null): string {
  if (!value) return "Belum pernah dijalankan";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Tanggal tidak tersedia"
    : new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Jakarta",
      }).format(date);
}
function errorText(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 0)
      return "Tidak dapat terhubung ke backend. Pastikan API sedang berjalan.";
    if (error.status === 401)
      return "Sesi login berakhir. Silakan login kembali.";
    if (error.status === 400 || error.status === 422)
      return error.message || "Periksa kembali data yang dimasukkan.";
    return error.message || "Permintaan gagal diproses.";
  }
  return error instanceof Error
    ? error.message
    : "Terjadi kesalahan yang tidak diketahui.";
}
function frequencyLabel(value: Frequency): string {
  return FREQUENCIES.find((item) => item.value === value)?.label ?? value;
}
function parseList(response: unknown): RecurringTransaction[] {
  if (!Array.isArray(response))
    throw new Error(
      "Format respons transaksi berulang tidak sesuai kontrak API.",
    );
  return response.filter((item): item is RecurringTransaction => {
    if (typeof item !== "object" || item === null) return false;
    const value = item as Record<string, unknown>;
    return (
      typeof value.id === "string" &&
      (value.type === "INCOME" || value.type === "EXPENSE") &&
      typeof value.isActive === "boolean" &&
      ["DAILY", "WEEKLY", "MONTHLY", "YEARLY"].includes(
        String(value.frequency),
      ) &&
      Number.isFinite(Number(value.amount))
    );
  });
}

export function RecurringTransactionsPage() {
  const pageRef = useRef<HTMLElement | null>(null);
  const entrancePlayedRef = useRef(false);
  const [items, setItems] = useState<RecurringTransaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [pageError, setPageError] = useState("");
  const [formError, setFormError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"ALL" | TransactionType>("ALL");
  const [activeFilter, setActiveFilter] = useState<ActiveFilter>("ALL");
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<RecurringForm>(EMPTY_FORM);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [itemToDelete, setItemToDelete] =
    useState<RecurringTransaction | null>(null);
  const [deleteError, setDeleteError] = useState("");

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setPageError("");
    try {
      const [recurringResponse, accountResponse, categoryResponse] =
        await Promise.all([
          apiClient.get<unknown>("recurring-transactions"),
          apiClient.get<Account[]>("accounts"),
          apiClient.get<CategoryResponse>("categories"),
        ]);
      setItems(parseList(recurringResponse));
      setAccounts(
        accountResponse.filter(
          (account) => account.isActive && account.currency === "IDR",
        ),
      );
      setCategories(
        categoryResponse.data.filter(
          (category) =>
            category.isActive &&
            !category.deletedAt &&
            !hasActiveCategoryChildren(category),
        ),
      );
    } catch (error) {
      setPageError(errorText(error));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadData(), 0);
    return () => window.clearTimeout(timer);
  }, [loadData]);

  useGSAP(
    () => {
      if (isLoading || entrancePlayedRef.current) return;
      entrancePlayedRef.current = true;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      gsap.fromTo(
        "[data-recurring-entrance]",
        { autoAlpha: 0, y: 12 },
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.42,
          stagger: 0.07,
          ease: "power2.out",
          clearProps: "opacity,visibility,transform",
        },
      );
    },
    { scope: pageRef, dependencies: [isLoading], revertOnUpdate: true },
  );

  useGSAP(
    () => {
      if (
        (!isFormOpen && !itemToDelete) ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        return;
      }

      const backdrop =
        pageRef.current?.querySelector<HTMLElement>(
          "[data-recurring-backdrop]",
        );
      const panel =
        pageRef.current?.querySelector<HTMLElement>("[data-recurring-dialog]");
      if (!backdrop || !panel) return;

      gsap.fromTo(
        backdrop,
        { autoAlpha: 0 },
        { autoAlpha: 1, duration: 0.16, ease: "power1.out" },
      );
      gsap.fromTo(
        panel,
        { autoAlpha: 0, y: 10, scale: 0.99 },
        {
          autoAlpha: 1,
          y: 0,
          scale: 1,
          duration: 0.22,
          ease: "power2.out",
          clearProps: "opacity,visibility,transform",
        },
      );
    },
    {
      scope: pageRef,
      dependencies: [isFormOpen, itemToDelete],
      revertOnUpdate: true,
    },
  );

  const filteredItems = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("id-ID");
    return items.filter((item) => {
      const matchesText =
        !normalized ||
        `${item.description ?? ""} ${item.account?.name ?? ""} ${item.category?.name ?? ""}`
          .toLocaleLowerCase("id-ID")
          .includes(normalized);
      const matchesType = typeFilter === "ALL" || item.type === typeFilter;
      const matchesActive =
        activeFilter === "ALL" ||
        (activeFilter === "ACTIVE" ? item.isActive : !item.isActive);
      return matchesText && matchesType && matchesActive;
    });
  }, [items, query, typeFilter, activeFilter]);
  const activeItems = items.filter((item) => item.isActive);
  const monthlyFactor = (frequency: Frequency) =>
    frequency === "DAILY"
      ? 30
      : frequency === "WEEKLY"
        ? 52 / 12
        : frequency === "YEARLY"
          ? 1 / 12
          : 1;
  const monthlyIncome = activeItems
    .filter((item) => item.type === "INCOME")
    .reduce(
      (sum, item) => sum + Number(item.amount) * monthlyFactor(item.frequency),
      0,
    );
  const monthlyExpense = activeItems
    .filter((item) => item.type === "EXPENSE")
    .reduce(
      (sum, item) => sum + Number(item.amount) * monthlyFactor(item.frequency),
      0,
    );
  const eligibleCategories = categories.filter(
    (category) => category.type === form.type || category.type === "OTHER",
  );

  function openCreate() {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      startDate: new Date().toLocaleDateString("en-CA", {
        timeZone: "Asia/Jakarta",
      }),
    });
    setFormError("");
    setSuccessMessage("");
    setIsFormOpen(true);
  }
  function openEdit(item: RecurringTransaction) {
    setEditingId(item.id);
    setForm({
      type: item.type,
      accountId: item.accountId ?? item.account?.id ?? "",
      categoryId: item.categoryId ?? item.category?.id ?? "",
      amount: String(item.amount),
      description: item.description ?? "",
      frequency: item.frequency,
      startDate: item.startDate?.slice(0, 10) ?? "",
      endDate: item.endDate?.slice(0, 10) ?? "",
    });
    setFormError("");
    setSuccessMessage("");
    setIsFormOpen(true);
  }
  function closeForm() {
    if (!isSaving) {
      setIsFormOpen(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      setFormError("");
    }
  }
  function updateForm<K extends keyof RecurringForm>(
    key: K,
    value: RecurringForm[K],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
    setFormError("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    setSuccessMessage("");
    if (!form.accountId)
      return setFormError("Pilih akun untuk jadwal transaksi ini.");
    if (
      !/^\d+(\.\d{1,4})?$/.test(form.amount.trim()) ||
      !Number.isFinite(Number(form.amount)) ||
      Number(form.amount) <= 0
    )
      return setFormError(
        "Nominal harus lebih besar dari 0 dan maksimal 4 angka desimal.",
      );
    if (!form.startDate) return setFormError("Tanggal mulai wajib diisi.");
    if (form.endDate && form.endDate < form.startDate)
      return setFormError("Tanggal akhir tidak boleh sebelum tanggal mulai.");
    setIsSaving(true);
    const payload = {
      accountId: form.accountId,
      categoryId: form.categoryId || null,
      type: form.type,
      amount: form.amount.trim(),
      description: form.description.trim() || null,
      frequency: form.frequency,
      startDate: form.startDate,
      endDate: form.endDate || null,
    };
    try {
      if (editingId)
        await apiClient.patch(`recurring-transactions/${editingId}`, payload);
      else await apiClient.post("recurring-transactions", payload);
      setIsFormOpen(false);
      setEditingId(null);
      setSuccessMessage(
        editingId
          ? "Jadwal transaksi berhasil diperbarui."
          : "Jadwal transaksi berhasil dibuat.",
      );
      await loadData();
    } catch (error) {
      setFormError(errorText(error));
    } finally {
      setIsSaving(false);
    }
  }

  async function toggleActive(item: RecurringTransaction) {
    setBusyId(item.id);
    setPageError("");
    setSuccessMessage("");
    try {
      await apiClient.patch(`recurring-transactions/${item.id}/enabled`, {
        isActive: !item.isActive,
      });
      setSuccessMessage(
        item.isActive
          ? "Jadwal berhasil dinonaktifkan."
          : "Jadwal berhasil diaktifkan.",
      );
      await loadData();
    } catch (error) {
      setPageError(errorText(error));
    } finally {
      setBusyId(null);
    }
  }
  async function confirmDelete() {
    if (!itemToDelete) return;
    const item = itemToDelete;
    setBusyId(item.id);
    setDeleteError("");
    setSuccessMessage("");
    try {
      await apiClient.delete(`recurring-transactions/${item.id}`);
      setSuccessMessage("Jadwal transaksi berhasil dihapus.");
      setItemToDelete(null);
      await loadData();
    } catch (error) {
      setDeleteError(errorText(error));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main
      ref={pageRef}
      className="mx-auto grid w-full min-w-0 max-w-[1440px] content-start gap-6 pb-8 text-[#fffffa] max-[640px]:gap-[17px]"
    >
      {pageError && (
        <div
          className="flex items-center gap-3 rounded-[10px] border border-[#693c43] bg-[#28161b] px-4 py-3 text-xs leading-relaxed text-[#ff9da5]"
          role="alert"
        >
          <CircleAlert size={17} className="shrink-0" />
          <span className="min-w-0 flex-1">{pageError}</span>
          <button
            type="button"
            className="shrink-0 rounded-md px-2 py-1 font-semibold text-current underline underline-offset-2 transition-colors hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-[#baff29]"
            onClick={() => void loadData()}
            disabled={isLoading}
          >
            Coba lagi
          </button>
        </div>
      )}
      {successMessage && (
        <div
          className="flex items-center gap-3 rounded-[10px] border border-[#255a45] bg-[#10251d] px-4 py-3 text-xs leading-relaxed text-[#8ce8ba]"
          role="status"
        >
          <span className="min-w-0 flex-1">{successMessage}</span>
          <button
            type="button"
            className="grid size-7 shrink-0 place-items-center rounded-md text-current transition-colors hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-[#baff29]"
            aria-label="Tutup pesan"
            onClick={() => setSuccessMessage("")}
          >
            <X size={16} />
          </button>
        </div>
      )}

      <section
        data-recurring-entrance
        className="grid grid-cols-3 gap-[15px] max-[900px]:gap-3 max-[640px]:grid-cols-1"
        aria-label="Ringkasan transaksi berulang"
        aria-busy={isLoading}
      >
        <article className="min-w-0 rounded-[15px] border border-[#293440] bg-[#111820] p-[18px] shadow-[0_3px_14px_rgb(0_0_0_/_10%)]">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] text-[#91a9bc]">Jadwal aktif</span>
            <span className="grid size-9 place-items-center rounded-[10px] bg-[#1a2734] text-[#baff29]">
              <CalendarClock size={17} />
            </span>
          </div>
          <strong className="my-2 block text-[clamp(20px,2.2vw,24px)] font-semibold tracking-tight text-[#fffffa]">
            {isLoading ? "—" : <AnimatedNumberValue value={activeItems.length} />}
          </strong>
          <small className="text-[10px] text-[#8297a9]">
            Dari {items.length} jadwal tersimpan
          </small>
        </article>
        <article className="min-w-0 rounded-[15px] border border-[#293440] bg-[#111820] p-[18px] shadow-[0_3px_14px_rgb(0_0_0_/_10%)]">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] text-[#91a9bc]">
              Estimasi pemasukan / bulan
            </span>
            <span className="grid size-9 place-items-center rounded-[10px] bg-[rgb(73_217_153_/_10%)] text-[#49d999]">
              <ArrowDownRight size={18} />
            </span>
          </div>
          <strong className="my-2 block [overflow-wrap:anywhere] text-[clamp(19px,2.2vw,24px)] font-semibold tracking-tight text-[#49d999]">
            {isLoading ? (
              "—"
            ) : (
              <AnimatedNumberValue
                value={monthlyIncome}
                format={currency}
                duration={950}
              />
            )}
          </strong>
          <small className="text-[10px] text-[#8297a9]">
            Berdasarkan jadwal aktif
          </small>
        </article>
        <article className="min-w-0 rounded-[15px] border border-[#293440] bg-[#111820] p-[18px] shadow-[0_3px_14px_rgb(0_0_0_/_10%)]">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[11px] text-[#91a9bc]">
              Estimasi pengeluaran / bulan
            </span>
            <span className="grid size-9 place-items-center rounded-[10px] bg-[rgb(255_111_125_/_10%)] text-[#ff7d89]">
              <ArrowUpRight size={18} />
            </span>
          </div>
          <strong className="my-2 block [overflow-wrap:anywhere] text-[clamp(19px,2.2vw,24px)] font-semibold tracking-tight text-[#ff7d89]">
            {isLoading ? (
              "—"
            ) : (
              <AnimatedNumberValue
                value={monthlyExpense}
                format={currency}
                duration={950}
              />
            )}
          </strong>
          <small className="text-[10px] text-[#8297a9]">
            Berdasarkan jadwal aktif
          </small>
        </article>
      </section>

      <section
        data-recurring-entrance
        className="min-w-0 overflow-hidden rounded-[16px] border border-[#293440] bg-[#111820] shadow-[0_4px_18px_rgb(0_0_0_/_12%)]"
      >
        <div className="flex items-center justify-between gap-4 px-[22px] pt-5 pb-4 max-[650px]:flex-col max-[650px]:items-stretch max-[650px]:px-4">
          <div>
            <h2 className="m-0 text-base font-semibold tracking-tight">
              Jadwal transaksi
            </h2>
            <p className="mt-1 text-[11px] text-[#91a9bc]">
              Kelola frekuensi, akun, dan status otomatisasi.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2 max-[650px]:justify-end">
            <button
              className="inline-flex h-8 min-h-8 items-center justify-center gap-1.5 rounded-[9px] border border-[#baff29] bg-[#baff29] px-[10px] text-[11px] font-semibold text-[#002a54] shadow-[0_2px_10px_rgb(186_255_41_/_14%)] transition-[background,border-color,transform] hover:border-[#d0ff68] hover:bg-[#d0ff68] active:translate-y-px focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2 max-[650px]:h-10 max-[650px]:min-h-10 max-[650px]:rounded-[10px] max-[380px]:gap-[5px] max-[380px]:px-[9px]"
              type="button"
              onClick={openCreate}
            >
              <CirclePlus size={15} /> Tambah jadwal
            </button>
            <button
              className="grid size-[36px] shrink-0 place-items-center rounded-[9px] border border-[#34404d] bg-[#0b1016] text-[#b7c8d6] transition-colors hover:border-[#526579] hover:bg-[#1a2734] hover:text-[#baff29] focus-visible:outline-2 focus-visible:outline-[#baff29] disabled:cursor-wait disabled:opacity-50"
              type="button"
              onClick={() => void loadData()}
              disabled={isLoading}
              aria-label="Muat ulang daftar"
            >
              <RefreshCw
                size={16}
                className={
                  isLoading ? "animate-spin motion-reduce:animate-none" : ""
                }
              />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-[14px] px-[22px] pb-[17px] max-[900px]:grid-cols-1 max-[900px]:justify-items-stretch max-[650px]:gap-3 max-[650px]:px-4">
          <label className="flex h-9 w-full max-w-[420px] min-w-0 items-center gap-2 rounded-[9px] border border-[#34404d] bg-[#0b1016] px-[9px] text-[#91a9bc] transition-[border-color,background-color,box-shadow] focus-within:border-[#baff29] focus-within:bg-[#111820] focus-within:shadow-[0_0_0_3px_rgb(186_255_41_/_9%)] max-[900px]:max-w-none max-[650px]:h-10">
            <Search size={16} aria-hidden="true" />
            <input
              className="block h-full w-full min-w-0 flex-1 border-0 bg-transparent p-0 text-[11px] text-[#fffffa] outline-none placeholder:text-[#657687]"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari nama, akun, atau kategori"
              aria-label="Cari jadwal"
            />
          </label>
          <div className="flex shrink-0 items-center gap-[10px] whitespace-nowrap text-[11px] text-[#9bb2c4] max-[650px]:w-full max-[650px]:flex-col max-[650px]:items-stretch">
            <div className="flex items-center gap-[10px] max-[650px]:justify-between">
              <span>Tipe</span>
              <CustomSelect
                id="recurring-type-filter"
                label="Tipe"
                value={typeFilter}
                className="min-w-[155px] gap-0 [&>label]:sr-only"
                options={[
                  { value: "ALL", label: "Semua tipe" },
                  { value: "INCOME", label: "Pemasukan" },
                  { value: "EXPENSE", label: "Pengeluaran" },
                ]}
                onChange={(value) => {
                  if (
                    value === "ALL" ||
                    value === "INCOME" ||
                    value === "EXPENSE"
                  ) {
                    setTypeFilter(value);
                  }
                }}
              />
            </div>
            <div className="flex items-center gap-[10px] max-[650px]:justify-between">
              <span>Status</span>
              <CustomSelect
                id="recurring-active-filter"
                label="Status"
                value={activeFilter}
                className="min-w-[155px] gap-0 [&>label]:sr-only"
                options={[
                  { value: "ALL", label: "Semua status" },
                  { value: "ACTIVE", label: "Aktif" },
                  { value: "INACTIVE", label: "Nonaktif" },
                ]}
                onChange={(value) => {
                  if (
                    value === "ALL" ||
                    value === "ACTIVE" ||
                    value === "INACTIVE"
                  ) {
                    setActiveFilter(value);
                  }
                }}
              />
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="grid min-h-52 place-content-center justify-items-center gap-3 p-8 text-center text-xs text-[#91a9bc]" role="status">
            <RefreshCw size={22} className="animate-spin text-[#baff29] motion-reduce:animate-none" />
            Memuat jadwal transaksi…
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="grid min-h-64 place-content-center justify-items-center gap-3 p-8 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-[#1a2734] text-[#baff29]">
              <CalendarClock size={25} />
            </span>
            <h3 className="m-0 text-base font-semibold text-[#fffffa]">
              {items.length === 0
                ? "Belum ada transaksi berulang"
                : "Tidak ada jadwal yang cocok"}
            </h3>
            <p className="max-w-[440px] text-xs leading-relaxed text-[#91a9bc]">
              {items.length === 0
                ? "Buat jadwal pertama untuk mengelola pemasukan atau pengeluaran rutin."
                : "Coba ubah kata kunci atau filter yang dipilih."}
            </p>
            {items.length === 0 && (
              <button
                className={primaryButtonClassName}
                type="button"
                onClick={openCreate}
              >
                <CirclePlus size={17} /> Buat jadwal pertama
              </button>
            )}
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[970px] border-collapse text-left">
              <thead>
                <tr className="bg-[#171e27]">
                  {["Jadwal", "Akun & kategori", "Frekuensi", "Berikutnya", "Nominal", "Status"].map((heading) => (
                    <th key={heading} className="px-[17px] py-3 text-[10px] font-semibold tracking-wide text-[#91a9bc]">
                      {heading}
                    </th>
                  ))}
                  <th className="px-[17px] py-3 text-right text-[10px] font-semibold tracking-wide text-[#91a9bc]">
                    <span className="sr-only">Aksi</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map((item) => (
                  <tr key={item.id} className="border-t border-[#242f3a] transition-colors hover:bg-[#141c25]">
                    <td className="px-[17px] py-[14px]">
                      <div className="flex min-w-[190px] items-center gap-3">
                        <span
                          className={`grid size-[38px] shrink-0 place-items-center rounded-[11px] ${
                            item.type === "INCOME"
                              ? "bg-[rgb(73_217_153_/_10%)] text-[#49d999]"
                              : "bg-[rgb(255_111_125_/_10%)] text-[#ff7d89]"
                          }`}
                          aria-hidden="true"
                        >
                          {item.type === "INCOME" ? (
                            <ArrowDownRight size={17} />
                          ) : (
                            <ArrowUpRight size={17} />
                          )}
                        </span>
                        <div className="grid min-w-0 gap-1">
                          <strong className="max-w-[230px] truncate text-xs font-semibold text-[#fffffa]">
                            {item.description?.trim() ||
                              (item.type === "INCOME"
                                ? "Pemasukan rutin"
                                : "Pengeluaran rutin")}
                          </strong>
                          <small className="text-[10px] text-[#8297a9]">
                            {item.type === "INCOME"
                              ? "Pemasukan"
                              : "Pengeluaran"}
                          </small>
                        </div>
                      </div>
                    </td>
                    <td className="px-[17px] py-[14px]">
                      <div className="grid gap-1">
                        <strong className="text-[11px] font-medium text-[#d3dee7]">
                          {item.account?.name ??
                            accounts.find(
                              (account) => account.id === item.accountId,
                            )?.name ??
                            "Akun"}
                        </strong>
                        <small className="text-[10px] text-[#8297a9]">
                          {item.category?.name ??
                            categories.find(
                              (category) => category.id === item.categoryId,
                            )?.name ??
                            "Tanpa kategori"}
                        </small>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-[17px] py-[14px] text-[11px] text-[#d3dee7]">
                      {frequencyLabel(item.frequency)}
                    </td>
                    <td className="whitespace-nowrap px-[17px] py-[14px] text-[11px] text-[#91a9bc]">
                      {dateLabel(item.nextRunAt)}
                    </td>
                    <td className="whitespace-nowrap px-[17px] py-[14px]">
                      <strong
                        className={`text-xs font-semibold ${
                          item.type === "INCOME"
                            ? "text-[#49d999]"
                            : "text-[#ff7d89]"
                        }`}
                      >
                        {item.type === "INCOME" ? "+" : "−"}
                        {currency(item.amount)}
                      </strong>
                    </td>
                    <td className="px-[17px] py-[14px]">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-medium ${
                          item.isActive
                            ? "border-[#255a45] bg-[#10251d] text-[#8ce8ba]"
                            : "border-[#34404d] bg-[#1a2734] text-[#a6b6c3]"
                        }`}
                      >
                        {item.isActive ? "Aktif" : "Nonaktif"}
                      </span>
                    </td>
                    <td className="px-[17px] py-[14px] text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          className="grid size-[34px] place-items-center rounded-[9px] border border-[#34404d] bg-[#0b1016] text-[#b7c8d6] transition-colors hover:border-[#526579] hover:bg-[#1a2734] hover:text-[#baff29] focus-visible:outline-2 focus-visible:outline-[#baff29] disabled:cursor-not-allowed disabled:opacity-40"
                          onClick={() => openEdit(item)}
                          aria-label={`Edit ${item.description || "jadwal"}`}
                          title="Edit"
                          disabled={busyId === item.id}
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={item.isActive}
                          aria-label={`${item.isActive ? "Nonaktifkan" : "Aktifkan"} ${item.description || "jadwal transaksi"}`}
                          title={item.isActive ? "Nonaktifkan jadwal" : "Aktifkan jadwal"}
                          className={`relative inline-flex h-6 w-11 shrink-0 appearance-none items-center justify-start overflow-hidden rounded-full border p-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#baff29] disabled:cursor-wait disabled:opacity-60 ${
                            item.isActive
                              ? "border-[#baff29] bg-[#baff29]"
                              : "border-[#526579] bg-[#293440]"
                          }`}
                          disabled={busyId === item.id}
                          onClick={() => void toggleActive(item)}
                        >
                          <span className="sr-only">
                            {item.isActive ? "Aktif" : "Nonaktif"}
                          </span>
                          <span
                            aria-hidden="true"
                            className={`absolute left-0.5 top-1/2 grid size-4 -translate-y-1/2 place-items-center rounded-full shadow-sm transition-transform ${
                              item.isActive
                                ? "translate-x-6 bg-[#002a54] text-[#baff29]"
                                : "translate-x-0 bg-[#d3dee7] text-[#34404d]"
                            }`}
                          >
                            {busyId === item.id && (
                              <RefreshCw
                                size={10}
                                className="animate-spin motion-reduce:animate-none"
                              />
                            )}
                          </span>
                        </button>
                        <button
                          type="button"
                          className="grid size-[34px] place-items-center rounded-[9px] border border-[#34404d] bg-[#0b1016] text-[#ff9da5] transition-colors hover:border-[#8d4a53] hover:bg-[#28161b] focus-visible:outline-2 focus-visible:outline-[#baff29] disabled:cursor-wait disabled:opacity-40"
                          disabled={busyId === item.id}
                          onClick={() => {
                            setDeleteError("");
                            setItemToDelete(item);
                          }}
                          aria-label={`Hapus ${item.description || "jadwal"}`}
                          title="Hapus"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!isLoading && filteredItems.length > 0 && (
          <div className="border-t border-[#242f3a] px-[22px] py-3 text-[10px] text-[#8297a9] max-[640px]:px-4">
            Menampilkan {filteredItems.length} dari {items.length} jadwal
          </div>
        )}
      </section>

      {isFormOpen && (
        <div
          data-recurring-backdrop
          className="fixed inset-0 z-[1300] grid place-items-center overflow-y-auto bg-[#05080c]/75 p-5 backdrop-blur-[4px] max-[640px]:p-3"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeForm();
          }}
        >
          <section
            data-recurring-dialog
            className="max-h-[min(90vh,820px)] w-full max-w-[570px] overflow-y-auto rounded-[16px] border border-[#34404d] bg-[#111820] text-[#fffffa] shadow-[0_24px_70px_rgb(0_0_0_/_55%)] max-[640px]:max-h-[calc(100dvh-24px)] max-[640px]:rounded-[14px]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="recurring-form-title"
          >
            <header className="flex items-start justify-between gap-4 border-b border-[#293440] px-6 py-5 max-[640px]:px-[17px]">
              <div>
                <span className="mb-2 block text-[10px] font-semibold tracking-[0.13em] text-[#91a9bc]">
                  RECURRING SETUP
                </span>
                <h2 id="recurring-form-title" className="m-0 text-lg font-semibold tracking-tight">
                  {editingId
                    ? "Edit jadwal transaksi"
                    : "Buat jadwal transaksi"}
                </h2>
              </div>
              <button
                type="button"
                className="grid size-[34px] shrink-0 place-items-center rounded-[9px] border border-[#34404d] bg-[#0b1016] text-[#91a9bc] transition-colors hover:bg-[#1a2734] hover:text-[#fffffa] focus-visible:outline-2 focus-visible:outline-[#baff29]"
                onClick={closeForm}
                aria-label="Tutup formulir"
                disabled={isSaving}
              >
                <X size={18} />
              </button>
            </header>
            <form
              onSubmit={(event) => void handleSubmit(event)}
              className="grid gap-[15px] p-6 max-[640px]:gap-[14px] max-[640px]:p-[17px]"
            >
              <div
                className="grid grid-cols-2 gap-2 rounded-[10px] border border-[#293440] bg-[#0b1016] p-1"
                role="group"
                aria-label="Tipe transaksi"
              >
                <button
                  type="button"
                  className={`min-h-10 rounded-[8px] px-3 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#baff29] ${
                    form.type === "EXPENSE"
                      ? "bg-[rgb(255_111_125_/_12%)] text-[#ff9da5]"
                      : "text-[#91a9bc] hover:bg-[#171e27] hover:text-[#fffffa]"
                  }`}
                  onClick={() => {
                    updateForm("type", "EXPENSE");
                    updateForm("categoryId", "");
                  }}
                  aria-pressed={form.type === "EXPENSE"}
                >
                  Pengeluaran
                </button>
                <button
                  type="button"
                  className={`min-h-10 rounded-[8px] px-3 text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#baff29] ${
                    form.type === "INCOME"
                      ? "bg-[rgb(73_217_153_/_12%)] text-[#49d999]"
                      : "text-[#91a9bc] hover:bg-[#171e27] hover:text-[#fffffa]"
                  }`}
                  onClick={() => {
                    updateForm("type", "INCOME");
                    updateForm("categoryId", "");
                  }}
                  aria-pressed={form.type === "INCOME"}
                >
                  Pemasukan
                </button>
              </div>

              <label className={formFieldClassName}>
                Nama / deskripsi
                <input
                  className={formInputClassName}
                  maxLength={500}
                  value={form.description}
                  onChange={(event) =>
                    updateForm("description", event.target.value)
                  }
                  placeholder="Contoh: Langganan internet bulanan"
                />
              </label>
              <div className="grid grid-cols-2 gap-3 max-[640px]:grid-cols-1">
                <label className={formFieldClassName}>
                  Nominal (IDR)
                  <input
                    className={formInputClassName}
                    required
                    inputMode="decimal"
                    value={form.amount}
                    onChange={(event) =>
                      updateForm("amount", event.target.value)
                    }
                    placeholder="150000"
                  />
                </label>
                <CustomSelect
                  id="recurring-frequency"
                  label="Frekuensi"
                  value={form.frequency}
                  options={FREQUENCIES}
                  onChange={(value) => {
                    if (
                      value === "DAILY" ||
                      value === "WEEKLY" ||
                      value === "MONTHLY" ||
                      value === "YEARLY"
                    ) {
                      updateForm("frequency", value);
                    }
                  }}
                  required
                />
              </div>
              <CustomSelect
                id="recurring-account"
                label="Akun"
                value={form.accountId}
                options={[
                  { value: "", label: "Pilih akun" },
                  ...accounts.map((account) => ({
                    value: account.id,
                    label: account.name,
                  })),
                ]}
                onChange={(value) => updateForm("accountId", value)}
                required
              />
              {accounts.length === 0 && (
                <p className="-mt-2 text-[10px] leading-relaxed text-[#91a9bc]">
                  Belum ada akun IDR aktif. Tambahkan akun terlebih dahulu di{" "}
                  <Link
                    className="font-semibold text-[#baff29] underline underline-offset-2 hover:text-[#d4ff7c]"
                    to="/accounts"
                    onClick={closeForm}
                  >
                    halaman Accounts
                  </Link>
                  .
                </p>
              )}
              <CustomSelect
                id="recurring-category"
                label="Kategori (opsional)"
                value={form.categoryId}
                options={[
                  { value: "", label: "Tanpa kategori" },
                  ...eligibleCategories.map((category) => ({
                    value: category.id,
                    label: category.name,
                  })),
                ]}
                onChange={(value) => updateForm("categoryId", value)}
              />
              <div className="grid grid-cols-2 gap-3 max-[640px]:grid-cols-1">
                <label className={formFieldClassName}>
                  Tanggal mulai
                  <input
                    className={formInputClassName}
                    type="date"
                    required
                    value={form.startDate}
                    onChange={(event) =>
                      updateForm("startDate", event.target.value)
                    }
                    style={{ colorScheme: "dark" }}
                  />
                </label>
                <label className={formFieldClassName}>
                  Tanggal akhir (opsional)
                  <input
                    className={formInputClassName}
                    type="date"
                    min={form.startDate || undefined}
                    value={form.endDate}
                    onChange={(event) =>
                      updateForm("endDate", event.target.value)
                    }
                    style={{ colorScheme: "dark" }}
                  />
                </label>
              </div>
              {formError && (
                <div
                  className="flex items-start gap-2.5 rounded-[9px] border border-[#693c43] bg-[#28161b] px-3 py-2.5 text-[11px] leading-relaxed text-[#ff9da5]"
                  role="alert"
                >
                  <CircleAlert size={16} className="mt-0.5 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}
              <div className="flex flex-wrap items-center justify-end gap-[9px] border-t border-[#293440] pt-[14px] max-[640px]:flex-col-reverse max-[640px]:items-stretch">
                <button
                  type="button"
                  className={`${secondaryButtonClassName} max-[640px]:w-full`}
                  onClick={closeForm}
                  disabled={isSaving}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className={`${primaryButtonClassName} max-[640px]:w-full`}
                  disabled={isSaving || accounts.length === 0}
                >
                  {isSaving
                    ? "Menyimpan…"
                    : editingId
                      ? "Simpan perubahan"
                      : "Buat jadwal"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {itemToDelete && (
        <div
          data-recurring-backdrop
          className="fixed inset-0 z-[1300] grid place-items-center overflow-y-auto bg-[#05080c]/75 p-5 backdrop-blur-[4px] max-[640px]:p-3"
        >
          <section
            data-recurring-dialog
            className="w-full max-w-[440px] rounded-[16px] border border-[#34404d] bg-[#111820] p-6 text-[#fffffa] shadow-[0_24px_70px_rgb(0_0_0_/_55%)] max-[640px]:p-[17px]"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="recurring-delete-title"
            aria-describedby="recurring-delete-description"
          >
            <span className="grid size-11 place-items-center rounded-xl border border-[#704248] bg-[#28161b] text-[#ff9da5]">
              <Trash2 size={21} />
            </span>
            <h2 id="recurring-delete-title" className="mt-3 mb-2 text-base font-semibold">
              Hapus jadwal?
            </h2>
            <p id="recurring-delete-description" className="m-0 text-[11px] leading-relaxed text-[#a6b6c3]">
              Jadwal{" "}
              <strong className="text-[#fffffa]">
                {itemToDelete.description?.trim() ||
                  (itemToDelete.type === "INCOME"
                    ? "pemasukan rutin"
                    : "pengeluaran rutin")}
              </strong>{" "}
              akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.
            </p>
            {deleteError && (
              <div
                className="mt-3 flex items-start gap-2.5 rounded-[9px] border border-[#693c43] bg-[#28161b] px-3 py-2.5 text-[11px] leading-relaxed text-[#ff9da5]"
                role="alert"
              >
                <CircleAlert size={16} className="mt-0.5 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}
            <div className="mt-[19px] flex flex-wrap items-center justify-end gap-[9px] border-t border-[#293440] pt-[14px] max-[640px]:flex-col-reverse max-[640px]:items-stretch">
              <button
                type="button"
                className={`${secondaryButtonClassName} max-[640px]:w-full`}
                onClick={() => {
                  setItemToDelete(null);
                  setDeleteError("");
                }}
                disabled={busyId === itemToDelete.id}
              >
                Batal
              </button>
              <button
                type="button"
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-[9px] border border-[#8d4a53] bg-[#6b3038] px-4 text-[11px] font-semibold text-[#fff1f2] transition-colors hover:bg-[#7c3841] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#baff29] disabled:cursor-wait disabled:opacity-50 max-[640px]:w-full"
                onClick={() => void confirmDelete()}
                disabled={busyId === itemToDelete.id}
              >
                {busyId === itemToDelete.id
                  ? "Menghapus…"
                  : "Ya, hapus jadwal"}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
