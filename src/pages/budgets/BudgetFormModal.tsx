import { useEffect, useRef, useState, type FormEvent } from "react";
import { AlertCircle, LoaderCircle, X } from "lucide-react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";

import { ApiRequestError, apiClient } from "../../lib/api-client";
import { CustomSelect } from "../../components/ui/CustomSelect";

gsap.registerPlugin(useGSAP);

export type BudgetPeriod = "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY" | "CUSTOM";

export interface BudgetFormCategory {
  id: string;
  name: string;
  type: string;
  isActive?: boolean;
}

export interface BudgetFormValues {
  id: string;
  name: string;
  amount: string;
  period: BudgetPeriod;
  startDate: string;
  endDate: string | null;
  categoryId: string | null;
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
  period: BudgetPeriod;
  startDate: string;
  endDate: string;
  categoryId: string;
}

const PERIOD_OPTIONS: Array<{ value: BudgetPeriod; label: string }> = [
  { value: "DAILY", label: "Harian" },
  { value: "WEEKLY", label: "Mingguan" },
  { value: "MONTHLY", label: "Bulanan" },
  { value: "YEARLY", label: "Tahunan" },
  { value: "CUSTOM", label: "Periode khusus" },
];

function isBudgetPeriod(value: string): value is BudgetPeriod {
  return PERIOD_OPTIONS.some((option) => option.value === value);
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
  return {
    name: budget?.name ?? "",
    amount: budget?.amount != null ? String(budget.amount) : "",
    period: budget?.period ?? "MONTHLY",
    startDate: budget?.startDate ? budget.startDate.slice(0, 10) : todayLocal(),
    endDate: budget?.endDate ? budget.endDate.slice(0, 10) : "",
    categoryId: budget?.categoryId ?? budget?.category?.id ?? "",
  };
}

function validateForm(form: FormState): string | null {
  if (!form.name.trim()) {
    return "Nama budget wajib diisi.";
  }

  if (form.name.trim().length > 100) {
    return "Nama budget maksimal 100 karakter.";
  }

  // Backend menerima nominal sebagai string desimal dengan maksimal
  // empat angka di belakang koma.
  if (!/^\d+(\.\d{1,4})?$/.test(form.amount.trim())) {
    return "Nominal harus berupa angka positif dengan maksimal 4 angka desimal.";
  }

  if (Number(form.amount) <= 0 || !Number.isFinite(Number(form.amount))) {
    return "Nominal budget harus lebih besar dari nol.";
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

  return null;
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

    const validationError = validateForm(form);

    if (validationError) {
      setFormError(validationError);
      return;
    }

    setSaving(true);

    const payload = {
      name: form.name.trim(),
      amount: form.amount.trim(),
      period: form.period,
      startDate: form.startDate,
      endDate: form.endDate || null,
      categoryId: form.categoryId || null,
    };

    try {
      if (isEditing && budget?.id) {
        await apiClient.patch(
          `budgets/${encodeURIComponent(budget.id)}`,
          payload,
        );
      } else {
        const createPayload = {
          name: payload.name,
          amount: payload.amount,
          period: payload.period,
          startDate: payload.startDate,
          ...(payload.endDate ? { endDate: payload.endDate } : {}),
          ...(payload.categoryId ? { categoryId: payload.categoryId } : {}),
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
            <span>Batas pengeluaran (IDR)</span>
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
                required
                disabled={saving}
              />
            </div>
            <small className="text-[10px] font-normal leading-[1.6] text-[#91a9bc]">
              Masukkan nominal tanpa pemisah ribuan.
            </small>
          </label>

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
              id="budget-category"
              label="Kategori pengeluaran"
              value={form.categoryId}
              options={[
                { value: "", label: "Semua kategori" },
                ...categories.map((category) => ({
                  value: category.id,
                  label: category.name,
                })),
              ]}
              placeholder="Pilih kategori"
              onChange={(event) =>
                updateField("categoryId", event)
              }
              disabled={saving || loadingCategories}
            />

            {loadingCategories && (
              <small className="mt-2 block text-[10px] text-[#91a9bc]">
                Memuat kategori...
              </small>
            )}

            {!loadingCategories && categoryError && (
              <p className="mt-2 mb-0 text-[10px] leading-[1.6] text-[#f3c66b]" role="status">
                {categoryError} Anda masih dapat menyimpan budget tanpa
                kategori.
              </p>
            )}

            {!loadingCategories &&
              !categoryError &&
              categories.length === 0 && (
                <small className="mt-2 block text-[10px] leading-[1.6] text-[#91a9bc]">
                  Belum ada kategori pengeluaran aktif. Budget tetap dapat
                  dibuat tanpa kategori.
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
