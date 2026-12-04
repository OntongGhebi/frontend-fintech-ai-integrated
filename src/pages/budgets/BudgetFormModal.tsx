import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlertCircle, LoaderCircle, X } from "lucide-react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";

import { ApiRequestError, apiClient } from "../../lib/api-client";
import { hasActiveCategoryChildren } from "../../lib/category-utils";
import { CustomSelect } from "../../components/ui/CustomSelect";

gsap.registerPlugin(useGSAP);

export type BudgetPeriod = "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY" | "CUSTOM";
export type BudgetScopeType =
  | "ALL_EXPENSES"
  | "CATEGORY"
  | "CATEGORY_GROUP"
  | "CUSTOM";

export interface BudgetFormCategory {
  id: string;
  name: string;
  type: string;
  isActive?: boolean;
  deletedAt?: string | null;
  parentId?: string | null;
  children?: Array<{
    isActive?: boolean;
    deletedAt?: string | null;
  }>;
}

export interface BudgetFormValues {
  id: string;
  name: string;
  amount: string;
  allocationAmount: string | null;
  allocationPeriodStart: string;
  allocationEditable: boolean;
  period: BudgetPeriod;
  startDate: string;
  endDate: string | null;
  categoryId: string | null;
  scopeType: BudgetScopeType;
  scopeCategoryId: string | null;
  categoryIds: string[];
  status?: "ACTIVE" | "PAUSED" | "COMPLETED";
  category?: {
    id?: string;
    name?: string;
  } | null;
}

interface BudgetFormModalProps {
  budget?: BudgetFormValues | null;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
}

interface CategoryResponse {
  data?: unknown;
}

interface FormState {
  name: string;
  amount: string;
  applyToFuture: boolean;
  futureMonths: string;
  period: BudgetPeriod;
  startDate: string;
  endDate: string;
  scopeType: BudgetScopeType;
  scopeCategoryId: string;
  categoryIds: string[];
}

const PERIOD_OPTIONS: Array<{ value: BudgetPeriod; label: string }> = [
  { value: "DAILY", label: "Harian" },
  { value: "WEEKLY", label: "Mingguan" },
  { value: "MONTHLY", label: "Bulanan" },
  { value: "YEARLY", label: "Tahunan" },
  { value: "CUSTOM", label: "Periode khusus" },
];

const SCOPE_OPTIONS: Array<{ value: BudgetScopeType; label: string }> = [
  { value: "ALL_EXPENSES", label: "Semua pengeluaran" },
  { value: "CATEGORY", label: "Satu kategori" },
  { value: "CATEGORY_GROUP", label: "Kelompok kategori" },
  { value: "CUSTOM", label: "Kategori pilihan" },
];

function isBudgetPeriod(value: string): value is BudgetPeriod {
  return PERIOD_OPTIONS.some((option) => option.value === value);
}

function isBudgetScopeType(value: string): value is BudgetScopeType {
  return SCOPE_OPTIONS.some((option) => option.value === value);
}

function todayLocal(): string {
  const date = new Date();
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function unwrapCategories(payload: unknown): BudgetFormCategory[] {
  let value = payload;

  if (typeof value === "object" && value !== null && "data" in value) {
    value = (value as CategoryResponse).data;
  }

  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter(
    (item): item is BudgetFormCategory =>
      typeof item === "object" &&
      item !== null &&
      typeof (item as BudgetFormCategory).id === "string" &&
      typeof (item as BudgetFormCategory).name === "string",
  );
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 400) {
      return error.message || "Periksa kembali data budget yang diisi.";
    }

    if (error.status === 401) {
      return "Sesi Anda berakhir. Silakan masuk kembali.";
    }

    if (error.status === 409) {
      return (
        error.message ||
        "Budget dengan data tersebut bertentangan dengan data yang ada."
      );
    }

    return error.message || "Permintaan gagal diproses.";
  }

  return error instanceof Error
    ? error.message
    : "Terjadi kesalahan yang tidak diketahui.";
}

function getInitialForm(budget?: BudgetFormValues | null): FormState {
  const scopeType =
    budget?.scopeType ??
    (budget?.categoryId ? "CATEGORY" : "ALL_EXPENSES");

  return {
    name: budget?.name ?? "",
    amount: budget?.amount != null ? String(budget.amount) : "",
    applyToFuture: false,
    futureMonths: "12",
    period: budget?.period ?? "MONTHLY",
    startDate: budget?.startDate ? budget.startDate.slice(0, 10) : todayLocal(),
    endDate: budget?.endDate ? budget.endDate.slice(0, 10) : "",
    scopeType,
    scopeCategoryId:
      budget?.scopeCategoryId ??
      budget?.categoryId ??
      budget?.category?.id ??
      "",
    categoryIds: budget?.categoryIds ?? [],
  };
}

function validateForm(form: FormState, isEditing: boolean): string | null {
  if (!form.name.trim()) {
    return "Nama budget wajib diisi.";
  }

  if (form.name.trim().length > 100) {
    return "Nama budget maksimal 100 karakter.";
  }

  // Backend menerima nominal sebagai string desimal dengan maksimal
  // empat angka di belakang koma.
  if (!isEditing || form.amount.trim()) {
    if (!/^\d+(\.\d{1,4})?$/.test(form.amount.trim())) {
      return "Nominal harus berupa angka positif dengan maksimal 4 angka desimal.";
    }

    if (Number(form.amount) <= 0 || !Number.isFinite(Number(form.amount))) {
      return "Nominal budget harus lebih besar dari nol.";
    }
  }

  if (!form.startDate) {
    return "Tanggal mulai wajib diisi.";
  }

  if (form.endDate && form.endDate < form.startDate) {
    return "Tanggal selesai tidak boleh lebih awal dari tanggal mulai.";
  }

  if (!PERIOD_OPTIONS.some((option) => option.value === form.period)) {
    return "Periode budget tidak valid.";
  }

  if (
    (form.scopeType === "CATEGORY" ||
      form.scopeType === "CATEGORY_GROUP") &&
    !form.scopeCategoryId
  ) {
    return "Pilih kategori yang akan menjadi cakupan budget.";
  }

  if (form.scopeType === "CUSTOM" && form.categoryIds.length === 0) {
    return "Pilih minimal satu kategori untuk cakupan budget.";
  }

  if (
    isEditing &&
    form.applyToFuture &&
    (!/^\d+$/.test(form.futureMonths) ||
      Number(form.futureMonths) < 1 ||
      Number(form.futureMonths) > 24)
  ) {
    return "Jumlah bulan berikutnya harus antara 1 dan 24.";
  }

  return null;
}

function hasScopeChanged(
  form: FormState,
  budget: BudgetFormValues | null | undefined,
): boolean {
  if (!budget) return true;

  const initialScopeType =
    budget.scopeType ??
    (budget.categoryId ? "CATEGORY" : "ALL_EXPENSES");

  if (form.scopeType !== initialScopeType) return true;

  if (
    form.scopeType === "CATEGORY" ||
    form.scopeType === "CATEGORY_GROUP"
  ) {
    const initialScopeCategoryId =
      budget.scopeCategoryId ?? budget.categoryId ?? budget.category?.id ?? "";

    return form.scopeCategoryId !== initialScopeCategoryId;
  }

  if (form.scopeType === "CUSTOM") {
    const initialCategoryIds = [...(budget.categoryIds ?? [])].sort();
    const selectedCategoryIds = [...form.categoryIds].sort();

    return (
      initialCategoryIds.length !== selectedCategoryIds.length ||
      initialCategoryIds.some(
        (categoryId, index) => categoryId !== selectedCategoryIds[index],
      )
    );
  }

  return false;
}

export function BudgetFormModal({
  budget,
  onClose,
  onSaved,
}: BudgetFormModalProps) {
  const isEditing = Boolean(budget?.id);
  const modalRef = useRef<HTMLDivElement | null>(null);

  const [form, setForm] = useState<FormState>(() => getInitialForm(budget));
  const [categories, setCategories] = useState<BudgetFormCategory[]>([]);
  const [loadingCategories, setLoadingCategories] = useState(true);
  const [categoryError, setCategoryError] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const activeExpenseCategories = categories.filter(
    (category) =>
      category.type === "EXPENSE" &&
      category.isActive !== false &&
      !category.deletedAt &&
      !hasActiveCategoryChildren(category),
  );
  const expenseCategoryGroups = categories.filter(
    (category) =>
      category.type === "EXPENSE" &&
      category.isActive !== false &&
      !category.deletedAt &&
      !category.parentId &&
      hasActiveCategoryChildren(category),
  );

  useGSAP(
    () => {
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      const backdrop = modalRef.current?.querySelector<HTMLElement>(
        "[data-budget-form-backdrop]",
      );
      const panel = modalRef.current?.querySelector<HTMLElement>(
        "[data-budget-form-panel]",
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
    { scope: modalRef },
  );

  useEffect(() => {
    let cancelled = false;

    async function loadCategories() {
      setLoadingCategories(true);
      setCategoryError("");

      try {
        const response = await apiClient.get<unknown>(
          "categories?type=EXPENSE",
        );

        if (cancelled) return;

        setCategories(
          unwrapCategories(response).filter(
            (category) => category.isActive !== false,
          ),
        );
      } catch (error) {
        if (cancelled) return;

        setCategoryError(
          getErrorMessage(error) || "Kategori pengeluaran gagal dimuat.",
        );
      } finally {
        if (!cancelled) {
          setLoadingCategories(false);
        }
      }
    }

    void loadCategories();

    return () => {
      cancelled = true;
    };
  }, []);

  function updateField<K extends keyof FormState>(
    field: K,
    value: FormState[K],
  ) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");

    const validationError = validateForm(form, isEditing);

    if (validationError) {
      setFormError(validationError);
      return;
    }

    setSaving(true);

    const scopePayload =
      form.scopeType === "ALL_EXPENSES"
        ? { scopeType: form.scopeType }
        : form.scopeType === "CATEGORY" ||
            form.scopeType === "CATEGORY_GROUP"
          ? {
              scopeType: form.scopeType,
              scopeCategoryId: form.scopeCategoryId,
            }
          : {
              scopeType: form.scopeType,
              categoryIds: form.categoryIds,
            };
    const payload = {
      name: form.name.trim(),
      period: form.period,
      startDate: form.startDate,
      endDate: form.endDate || null,
    };

    try {
      if (isEditing && budget?.id) {
        const allocationChanged =
          form.amount.trim() !== (budget.allocationAmount ?? "");
        await apiClient.patch(
          `budgets/${encodeURIComponent(budget.id)}`,
          {
            ...payload,
                  ...(hasScopeChanged(form, budget) ? scopePayload : {}),
            ...(allocationChanged && form.amount.trim()
              ? {
                  amount: form.amount.trim(),
                  periodStart: budget.allocationPeriodStart,
                  ...(form.applyToFuture
                    ? {
                        applyToFuture: true,
                        futureMonths: Number(form.futureMonths),
                      }
                    : {}),
                }
              : {}),
          },
        );
      } else {
        const createPayload = {
          name: payload.name,
          amount: form.amount.trim(),
          period: payload.period,
          startDate: payload.startDate,
          ...(payload.endDate ? { endDate: payload.endDate } : {}),
          ...scopePayload,
        };

        await apiClient.post("budgets", createPayload);
      }

      await onSaved();
    } catch (error) {
      setFormError(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      ref={modalRef}
      data-budget-form-backdrop
      className="fixed inset-0 z-[1300] grid place-items-center overflow-y-auto bg-[rgb(4_7_10_/_72%)] p-6 backdrop-blur-[4px] max-[560px]:items-end max-[560px]:p-0"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) {
          onClose();
        }
      }}
    >
      <section
        data-budget-form-panel
        className="flex max-h-[min(90dvh,780px)] w-full max-w-[560px] min-h-0 flex-col overflow-hidden rounded-[15px] border border-[#293440] bg-[#11161d] text-[#fffffa] shadow-[0_24px_70px_rgb(0_0_0_/_48%)] overscroll-contain max-[560px]:max-h-[92dvh] max-[560px]:max-w-none max-[560px]:rounded-t-[17px] max-[560px]:rounded-b-none"
        role="dialog"
        aria-modal="true"
        aria-labelledby="budget-form-title"
      >
        <header className="flex shrink-0 items-start justify-between gap-[18px] border-b border-[#293440] px-[23px] pt-[21px] pb-[17px] max-[560px]:gap-3 max-[560px]:px-[17px] max-[560px]:pt-[18px] max-[560px]:pb-[15px]">
          <div>
            <span className="block text-[9px] font-bold tracking-[0.12em] text-[#baff29]">
              MANAJEMEN ANGGARAN
            </span>
            <h2
              id="budget-form-title"
              className="mt-[7px] mb-[5px] text-[17px] font-semibold tracking-[-0.035em] text-[#fffffa]"
            >
              {isEditing ? "Edit budget" : "Buat budget baru"}
            </h2>
            <p className="m-0 max-w-[420px] text-[11px] leading-[1.7] text-[#9bb2c4]">
              Atur batas pengeluaran agar kondisi keuangan tetap terkontrol.
            </p>
          </div>

          <button
            type="button"
            className="grid size-[34px] shrink-0 place-items-center rounded-full border border-[#293440] bg-[#171e27] text-[#b0c1d0] transition-colors hover:border-[#526579] hover:bg-[#1d2732] hover:text-[#fffffa] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
            aria-label="Tutup formulir"
            onClick={onClose}
            disabled={saving}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        <form
          className="flex min-h-0 flex-1 flex-col overflow-y-auto px-[23px] pt-5 pb-[22px] max-[560px]:px-[17px] max-[560px]:pt-[17px] max-[560px]:pb-[max(18px,env(safe-area-inset-bottom))]"
          onSubmit={handleSubmit}
          noValidate
        >
          {formError && (
            <div
              className="mb-4 flex items-start gap-2 rounded-[9px] border border-[#6b3438] bg-[#2b171a] p-3 text-xs leading-[1.6] text-[#ffb4b4]"
              role="alert"
            >
              <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          )}

          <label className="mb-4 grid min-w-0 gap-[7px] text-[11px] font-medium leading-[1.5] text-[#d3dee7]">
            <span>Nama budget</span>
            <input
              id="budget-name"
              name="name"
              type="text"
              className="min-h-[41px] w-full min-w-0 rounded-[9px] border border-[#34404d] bg-[#0b1016] px-[11px] text-[11px] font-normal text-[#fffffa] outline-none transition-[border-color,box-shadow,background] placeholder:text-[#657687] focus:border-[#baff29] focus:bg-[#111820] focus:ring-[3px] focus:ring-[rgb(186_255_41_/_12%)] disabled:cursor-not-allowed disabled:opacity-55"
              value={form.name}
              onChange={(event) => updateField("name", event.target.value)}
              placeholder="Contoh: Kebutuhan bulanan"
              maxLength={100}
              autoFocus
              required
              disabled={saving}
            />
            <small className="text-[10px] font-normal leading-[1.6] text-[#91a9bc]">
              Maksimal 100 karakter.
            </small>
          </label>

          <label className="mb-4 grid min-w-0 gap-[7px] text-[11px] font-medium leading-[1.5] text-[#d3dee7]">
            <span>
              {isEditing
                ? "Alokasi bulan berjalan (IDR)"
                : "Alokasi awal (IDR)"}
            </span>
            <div className="flex min-h-[41px] min-w-0 items-center overflow-hidden rounded-[9px] border border-[#34404d] bg-[#0b1016] transition-[border-color,box-shadow] focus-within:border-[#baff29] focus-within:shadow-[0_0_0_3px_rgb(186_255_41_/_9%)]">
              <span className="shrink-0 pl-3 text-[11px] font-semibold text-[#9bb2c4]">
                Rp
              </span>
              <input
                id="budget-amount"
                name="amount"
                type="number"
                className="min-h-[39px] w-full min-w-0 border-0 bg-transparent px-[11px] pl-2 text-[11px] font-normal text-[#fffffa] outline-none placeholder:text-[#657687]"
                inputMode="decimal"
                min="0.0001"
                step="0.0001"
                value={form.amount}
                onChange={(event) => updateField("amount", event.target.value)}
                placeholder="1500000"
                required={!isEditing}
                disabled={
                  saving || (isEditing && !budget?.allocationEditable)
                }
              />
            </div>
            <small className="text-[10px] font-normal leading-[1.6] text-[#91a9bc]">
              {isEditing && !budget?.allocationEditable
                ? "Alokasi bulan berjalan berada di luar rentang tanggal budget."
                : isEditing
                ? "Perubahan nominal berlaku untuk bulan berjalan. Kosongkan jika hanya mengubah detail budget."
                : "Alokasi awal dibuat pada bulan tanggal mulai. Masukkan nominal tanpa pemisah ribuan."}
            </small>
          </label>

          {isEditing && budget?.allocationEditable && (
            <div className="mb-4 grid gap-2 rounded-[9px] border border-[#293440] bg-[#0d1218] p-3">
              <label className="flex items-center gap-2 text-[11px] text-[#d3dee7]">
                <input
                  type="checkbox"
                  className="size-4 accent-[#baff29]"
                  checked={form.applyToFuture}
                  onChange={(event) =>
                    updateField("applyToFuture", event.target.checked)
                  }
                  disabled={
                    saving ||
                    !form.amount.trim() ||
                    form.amount.trim() === (budget.allocationAmount ?? "")
                  }
                />
                Terapkan nominal baru ke bulan berikutnya
              </label>
              {form.applyToFuture && (
                <label className="grid gap-[7px] text-[10px] text-[#9bb2c4]">
                  Jumlah bulan (maksimal 24)
                  <input
                    type="number"
                    min="1"
                    max="24"
                    step="1"
                    className="min-h-9 rounded-[8px] border border-[#34404d] bg-[#0b1016] px-2 text-[11px] text-[#fffffa] outline-none focus:border-[#baff29]"
                    value={form.futureMonths}
                    onChange={(event) =>
                      updateField("futureMonths", event.target.value)
                    }
                    disabled={saving}
                  />
                </label>
              )}
            </div>
          )}

          <div className="mb-4">
            <CustomSelect
              id="budget-period"
              label="Periode"
              value={form.period}
              options={PERIOD_OPTIONS}
              onChange={(value) => {
                if (isBudgetPeriod(value)) updateField("period", value);
              }}
              required
              disabled={saving}
            />
          </div>

          <div className="grid grid-cols-2 gap-[13px] max-[560px]:grid-cols-1 max-[560px]:gap-0">
            <label className="mb-4 grid min-w-0 gap-[7px] text-[11px] font-medium leading-[1.5] text-[#d3dee7]">
              <span>Tanggal mulai</span>
              <input
                id="budget-start-date"
                name="startDate"
                type="date"
                className="min-h-[41px] w-full min-w-0 rounded-[9px] border border-[#34404d] bg-[#0b1016] px-[11px] text-[11px] font-normal text-[#fffffa] outline-none transition-[border-color,box-shadow,background] focus:border-[#baff29] focus:bg-[#111820] focus:ring-[3px] focus:ring-[rgb(186_255_41_/_12%)] disabled:cursor-not-allowed disabled:opacity-55"
                value={form.startDate}
                onChange={(event) =>
                  updateField("startDate", event.target.value)
                }
                required
                disabled={saving}
              />
            </label>

            <label className="mb-4 grid min-w-0 gap-[7px] text-[11px] font-medium leading-[1.5] text-[#d3dee7]">
              <span>
                Tanggal selesai{" "}
                <span className="text-[10px] font-normal text-[#91a9bc]">
                  (Opsional)
                </span>
              </span>
              <input
                id="budget-end-date"
                name="endDate"
                type="date"
                className="min-h-[41px] w-full min-w-0 rounded-[9px] border border-[#34404d] bg-[#0b1016] px-[11px] text-[11px] font-normal text-[#fffffa] outline-none transition-[border-color,box-shadow,background] focus:border-[#baff29] focus:bg-[#111820] focus:ring-[3px] focus:ring-[rgb(186_255_41_/_12%)] disabled:cursor-not-allowed disabled:opacity-55"
                min={form.startDate || undefined}
                value={form.endDate}
                onChange={(event) => updateField("endDate", event.target.value)}
                disabled={saving}
              />
            </label>
          </div>

          <div className="mb-4">
            <CustomSelect
              id="budget-scope"
              label="Cakupan pengeluaran"
              value={form.scopeType}
              options={SCOPE_OPTIONS}
              onChange={(value) => {
                if (!isBudgetScopeType(value)) return;

                setForm((current) => ({
                  ...current,
                  scopeType: value,
                  scopeCategoryId: "",
                  categoryIds: [],
                }));
              }}
              disabled={saving}
            />
          </div>

          {(form.scopeType === "CATEGORY" ||
            form.scopeType === "CATEGORY_GROUP") && (
            <div className="mb-4">
              <CustomSelect
                id="budget-scope-category"
                label={
                  form.scopeType === "CATEGORY_GROUP"
                    ? "Kelompok kategori pengeluaran"
                    : "Kategori pengeluaran"
                }
                value={form.scopeCategoryId}
                options={[
                  { value: "", label: "Pilih kategori" },
                  ...(form.scopeType === "CATEGORY_GROUP"
                    ? expenseCategoryGroups
                    : activeExpenseCategories
                  ).map((category) => ({
                    value: category.id,
                    label: category.name,
                  })),
                ]}
                onChange={(value) => updateField("scopeCategoryId", value)}
                disabled={saving || loadingCategories}
                required
              />
            </div>
          )}

          {form.scopeType === "CUSTOM" && (
            <fieldset className="mb-4 min-w-0 rounded-[9px] border border-[#34404d] p-3">
              <legend className="px-1 text-[11px] font-medium text-[#d3dee7]">
                Pilih kategori pengeluaran
              </legend>
              <div className="grid max-h-40 gap-2 overflow-y-auto">
                {activeExpenseCategories.map((category) => (
                  <label
                    key={category.id}
                    className="flex items-center gap-2 text-[11px] text-[#d3dee7]"
                  >
                    <input
                      type="checkbox"
                      className="size-4 accent-[#baff29]"
                      checked={form.categoryIds.includes(category.id)}
                      onChange={(event) => {
                        setForm((current) => ({
                          ...current,
                          categoryIds: event.target.checked
                            ? [...current.categoryIds, category.id]
                            : current.categoryIds.filter(
                                (id) => id !== category.id,
                              ),
                        }));
                      }}
                      disabled={saving}
                    />
                    <span>{category.name}</span>
                  </label>
                ))}
                {!loadingCategories && activeExpenseCategories.length === 0 && (
                  <p className="m-0 text-[10px] leading-[1.6] text-[#91a9bc]">
                    Belum ada kategori pengeluaran aktif.
                  </p>
                )}
              </div>
            </fieldset>
          )}

          <div className="mb-4">
            {loadingCategories && (
              <small className="mt-2 block text-[10px] text-[#91a9bc]">
                Memuat kategori...
              </small>
            )}

            {!loadingCategories && categoryError && (
              <p className="mt-2 mb-0 text-[10px] leading-[1.6] text-[#f3c66b]" role="status">
                {categoryError} Kamu tetap dapat menggunakan cakupan semua
                pengeluaran.
              </p>
            )}

            {!loadingCategories &&
              !categoryError &&
              activeExpenseCategories.length === 0 && (
                <small className="mt-2 block text-[10px] leading-[1.6] text-[#91a9bc]">
                  Belum ada kategori pengeluaran aktif. Budget tetap dapat
                  dibuat dengan cakupan semua pengeluaran.
                </small>
              )}
          </div>

          <footer className="sticky bottom-[-22px] mt-auto flex shrink-0 justify-end gap-[9px] border-t border-[#293440] bg-[#11161d] pt-[15px] max-[560px]:bottom-[calc(-1*max(18px,env(safe-area-inset-bottom)))] max-[560px]:pt-[13px]">
            <button
              type="button"
              className="inline-flex min-h-10 items-center justify-center gap-[7px] rounded-[9px] border border-[#293440] bg-[#171e27] px-[14px] text-[11px] font-semibold text-[#b0c1d0] transition-colors hover:border-[#526579] hover:bg-[#1d2732] hover:text-[#fffffa] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2 max-[560px]:flex-1 max-[560px]:px-[10px]"
              onClick={onClose}
              disabled={saving}
            >
              Batal
            </button>

            <button
              type="submit"
              className="inline-flex min-h-10 items-center justify-center gap-[7px] rounded-[9px] border border-[#baff29] bg-[#baff29] px-[14px] text-[11px] font-semibold text-[#002a54] transition-colors hover:border-[#d0ff68] hover:bg-[#d0ff68] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2 max-[560px]:flex-1 max-[560px]:px-[10px]"
              disabled={saving}
            >
              {saving ? (
                <>
                  <LoaderCircle
                    size={16}
                    className="animate-spin motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                  Menyimpan...
                </>
              ) : isEditing ? (
                "Simpan perubahan"
              ) : (
                "Buat budget"
              )}
            </button>
          </footer>
        </form>
      </section>
    </div>
  );
}
