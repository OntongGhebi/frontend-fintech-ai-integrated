import { useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useGSAP } from "@gsap/react";
import { ArrowLeft } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import gsap from "gsap";

import { CustomSelect } from "../components/ui/CustomSelect";
import { DateTimePicker } from "../components/ui/DateTimePicker";
import { AnimatedNumberValue } from "../components/ui/AnimatedNumberValue";
import { ApiRequestError, apiClient } from "../lib/api-client";
import { hasActiveCategoryChildren } from "../lib/category-utils";

gsap.registerPlugin(useGSAP);

type TransactionType = "INCOME" | "EXPENSE";

interface Account {
  id: string;
  name: string;
  type: string;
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

interface CategoryListResponse {
  data: Category[];
}

interface CreatedTransaction {
  id: string;
  type: TransactionType;
  amount: string;
  currency: string;
  transactionDate: string;
}

interface TransactionFormValues {
  type: TransactionType;
  accountId: string;
  categoryId: string;
  amount: string;
  description: string;
  transactionDate: string;
}

function getLocalDateTimeValue(): string {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");

  return [
    `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    `${pad(now.getHours())}:${pad(now.getMinutes())}`,
  ].join("T");
}

function toJakartaIsoDateTime(value: string): string {
  // Backend menerima ISO 8601 dengan offset Asia/Jakarta.
  // Input datetime-local tidak menyertakan offset, jadi tambahkan +07:00.
  return `${value}:00+07:00`;
}

function isValidJakartaDateTime(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return false;

  const [datePart, timePart] = value.split("T");
  const [year, month, day] = datePart.split("-").map(Number);
  const [hour, minute] = timePart.split(":").map(Number);

  const date = new Date(Date.UTC(year, month - 1, day, hour, minute));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day &&
    date.getUTCHours() === hour &&
    date.getUTCMinutes() === minute
  );
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) {
      return "Sesi Anda berakhir. Silakan login kembali.";
    }

    if (error.status === 400 || error.status === 422) {
      return error.message || "Periksa kembali data yang kamu masukkan.";
    }

    if (error.status === 403) {
      return "Kamu tidak memiliki izin untuk membuat transaksi ini.";
    }

    if (error.status >= 500) {
      return "Server sedang mengalami kendala. Coba lagi beberapa saat.";
    }

    return error.message || "Transaksi tidak dapat disimpan.";
  }

  if (error instanceof TypeError) {
    return "Tidak dapat terhubung ke backend. Periksa koneksi dan konfigurasi API.";
  }

  return "Terjadi kesalahan saat menyimpan transaksi.";
}

function formatCurrency(value: string | number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

const INITIAL_FORM: TransactionFormValues = {
  type: "EXPENSE",
  accountId: "",
  categoryId: "",
  amount: "",
  description: "",
  transactionDate: getLocalDateTimeValue(),
};

export function TransactionFormPage() {
  const navigate = useNavigate();

  const pageRef = useRef<HTMLElement | null>(null);
  const hasPlayedEntranceRef = useRef(false);
  const [form, setForm] = useState<TransactionFormValues>(INITIAL_FORM);
  const submitLock = useRef(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoadingOptions, setIsLoadingOptions] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [fieldError, setFieldError] = useState("");

  useGSAP(
    () => {
      if (
        hasPlayedEntranceRef.current ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        return;
      }

      hasPlayedEntranceRef.current = true;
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

  useEffect(() => {
    let isMounted = true;

    async function loadOptions() {
      setIsLoadingOptions(true);
      setLoadError("");

      try {
        const [accountResponse, categoryResponse] = await Promise.all([
          apiClient.get<Account[]>("accounts"),
          apiClient.get<CategoryListResponse>("categories"),
        ]);

        if (!isMounted) return;

        setAccounts(
          accountResponse.filter(
            (account) => account.isActive && account.currency === "IDR",
          ),
        );

        setCategories(categoryResponse.data);
      } catch (error) {
        if (isMounted) {
          setLoadError(getErrorMessage(error));
        }
      } finally {
        if (isMounted) {
          setIsLoadingOptions(false);
        }
      }
    }

    void loadOptions();

    return () => {
      isMounted = false;
    };
  }, []);

  const eligibleCategories = useMemo(
    () =>
      categories.filter(
        (category) =>
          category.isActive &&
          !category.deletedAt &&
          !hasActiveCategoryChildren(category) &&
          category.type === form.type,
      ),
    [categories, form.type],
  );

  const selectedAccount = accounts.find(
    (account) => account.id === form.accountId,
  );

  function updateField<K extends keyof TransactionFormValues>(
    key: K,
    value: TransactionFormValues[K],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
    setFieldError("");
    setSubmitError("");
  }

  function handleTypeChange(type: TransactionType) {
    setForm((current) => ({
      ...current,
      type,
      categoryId: "",
    }));

    setFieldError("");
    setSubmitError("");
  }

  function validateForm(): string {
    if (!form.accountId) {
      return "Pilih akun untuk transaksi ini.";
    }

    if (!selectedAccount) {
      return "Akun yang dipilih tidak tersedia atau tidak aktif.";
    }

    if (!form.amount.trim()) {
      return "Nominal transaksi wajib diisi.";
    }

    // Maksimum 4 angka di belakang koma; hindari angka negatif, nol,
    // notasi eksponensial, dan pemisah ribuan yang ambigu.
    if (!/^\d+(\.\d{1,4})?$/.test(form.amount.trim())) {
      return "Masukkan nominal positif dengan maksimal 4 angka desimal, tanpa pemisah ribuan.";
    }

    const amount = Number(form.amount);

    if (!Number.isFinite(amount) || amount <= 0) {
      return "Nominal transaksi harus lebih besar dari 0.";
    }

    if (amount > 999999999999999.9999) {
      return "Nominal transaksi melebihi batas maksimum.";
    }

    if (!form.transactionDate) {
      return "Tanggal dan waktu transaksi wajib diisi.";
    }

    if (!isValidJakartaDateTime(form.transactionDate)) {
      return "Tanggal dan waktu transaksi tidak valid.";
    }

    if (form.description.length > 500) {
      return "Deskripsi maksimal 500 karakter.";
    }

    if (
      form.categoryId &&
      !eligibleCategories.some((category) => category.id === form.categoryId)
    ) {
      return "Kategori yang dipilih tidak sesuai dengan tipe transaksi.";
    }

    return "";
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (submitLock.current) return;

    setSubmitError("");

    const validationError = validateForm();

    if (validationError) {
      setFieldError(validationError);
      return;
    }

    submitLock.current = true;
    setIsSubmitting(true);

    try {
      const created = await apiClient.post<CreatedTransaction>("transactions", {
        accountId: form.accountId,
        ...(form.categoryId ? { categoryId: form.categoryId } : {}),
        type: form.type,
        amount: Number(form.amount),
        currency: "IDR",
        ...(form.description.trim()
          ? { description: form.description.trim() }
          : {}),
        transactionDate: toJakartaIsoDateTime(form.transactionDate),
      });

      navigate(`/transactions/${encodeURIComponent(created.id)}`, {
        replace: true,
        state: { transactionCreated: true },
      });
    } catch (error) {
      setSubmitError(getErrorMessage(error));
    } finally {
      submitLock.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <section
      ref={pageRef}
      className="min-h-full grid gap-[9px] bg-[#080a0e] text-[#fffffa]"
      aria-label="Form tambah transaksi"
    >
      <Link
        
        to="/transactions"
        className="grid h-10 w-10 place-items-center rounded-full border border-[#293440] bg-[#11161d] text-[#baff29] transition-colors hover:border-[#536579] hover:bg-[#1d2732] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
        aria-label="Kembali ke daftar transaksi"
        title="Kembali ke daftar transaksi"
      >
        <ArrowLeft size={20} aria-hidden="true" />
      </Link>

      {loadError && (
        <div
          
          className="flex items-start justify-between gap-[13px] rounded-[9px] border border-[#6b3438] bg-[#2b171a] px-[14px] py-[13px] text-[11px] leading-[1.7] text-[#ffb4b4] max-[650px]:flex-col"
          role="alert"
        >
          <div>
            <strong className="text-[11px] font-semibold">Data form belum dapat dimuat</strong>
            <p className="mt-1 mb-0 [overflow-wrap:anywhere]">{loadError}</p>
          </div>

          <button
            type="button"
            className="inline-flex min-h-10 items-center justify-center rounded-[9px] border border-[#293440] bg-[#11161d] px-[14px] text-[11px] font-semibold text-[#d3dee7] transition-colors hover:border-[#66829b] hover:bg-[#1d2732] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
            onClick={() => window.location.reload()}
          >
            Muat ulang
          </button>
        </div>
      )}

      <div className="grid min-w-0 grid-cols-1 items-start gap-5">
        <form
          data-dashboard-entrance
          className="grid min-w-0 gap-[22px] rounded-[15px] border border-[#293440] bg-[#11161d] p-6 shadow-none max-[650px]:gap-4 max-[650px]:p-4"
          onSubmit={handleSubmit}
          noValidate
        >
          <div  className="flex items-start justify-between gap-4">
            <div>
              <h3 className="m-0 text-[15px] font-semibold tracking-[-0.3px] text-[#fffffa]">Informasi transaksi</h3>
              <p className="mt-[7px] mb-0 text-[11px] leading-[1.7] text-[#b2c5d6]">Isi detail transaksi dengan benar sebelum menyimpan.</p>
            </div>

            <span className="rounded-[7px] border border-[#3b4a32] bg-[#1a2114] px-[9px] py-[6px] text-[10px] font-extrabold text-[#baff29]">IDR</span>
          </div>

          <fieldset
            
            className="grid grid-cols-2 gap-[11px] border-0 p-0 max-[560px]:grid-cols-1"
            disabled={isSubmitting}
          >
            <legend className="col-span-full mb-[11px] text-[11px] font-semibold text-[#d2dfeb]">Tipe transaksi</legend>

            <button
              type="button"
              className={`flex min-h-[76px] min-w-0 items-center gap-[10px] rounded-[11px] border p-[13px] text-left transition-colors disabled:cursor-not-allowed ${
                form.type === "INCOME"
                  ? "border-[rgb(186_255_41_/_55%)] bg-[rgb(186_255_41_/_8%)] shadow-[0_0_0_2px_rgb(186_255_41_/_7%)]"
                  : "border-[#293440] bg-[#11161d] hover:border-[#66829b]"
              }`}
              aria-pressed={form.type === "INCOME"}
              onClick={() => handleTypeChange("INCOME")}
            >
              <span className="grid h-[37px] w-[37px] shrink-0 place-items-center rounded-[10px] bg-[rgb(186_255_41_/_10%)] text-[19px] font-bold text-[#baff29]" aria-hidden="true">
                ↗
              </span>

              <span className="grid min-w-0 gap-[5px]">
                <strong className="text-xs font-semibold text-[#fffffa]">Pemasukan</strong>
                <small className="text-[9px] leading-[1.5] text-[#b2c5d6]">Uang masuk ke akun</small>
              </span>

              <span
                className={`ml-auto grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border text-[11px] font-extrabold ${
                  form.type === "INCOME"
                    ? "border-[#baff29] bg-[#baff29] text-[#002a54]"
                    : "border-[#66829b] text-[#baff29]"
                }`}
                aria-hidden="true"
              >
                {form.type === "INCOME" ? "✓" : ""}
              </span>
            </button>

            <button
              type="button"
              className={`flex min-h-[76px] min-w-0 items-center gap-[10px] rounded-[11px] border p-[13px] text-left transition-colors disabled:cursor-not-allowed ${
                form.type === "EXPENSE"
                  ? "border-[#9c4a4a] bg-[#2b171a] shadow-[0_0_0_2px_rgb(255_146_146_/_7%)]"
                  : "border-[#293440] bg-[#11161d] hover:border-[#66829b]"
              }`}
              aria-pressed={form.type === "EXPENSE"}
              onClick={() => handleTypeChange("EXPENSE")}
            >
              <span className="grid h-[37px] w-[37px] shrink-0 place-items-center rounded-[10px] bg-[#2b171a] text-[19px] font-bold text-[#ff9292]" aria-hidden="true">
                ↘
              </span>

              <span className="grid min-w-0 gap-[5px]">
                <strong className="text-xs font-semibold text-[#fffffa]">Pengeluaran</strong>
                <small className="text-[9px] leading-[1.5] text-[#b2c5d6]">Uang keluar dari akun</small>
              </span>

              <span
                className={`ml-auto grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border text-[11px] font-extrabold ${
                  form.type === "EXPENSE"
                    ? "border-[#ff9292] bg-[#ff9292] text-[#2b171a]"
                    : "border-[#66829b] text-[#ff9292]"
                }`}
                aria-hidden="true"
              >
                {form.type === "EXPENSE" ? "✓" : ""}
              </span>
            </button>
          </fieldset>

          <div  className="grid gap-[10px] rounded-xl border border-[#293440] bg-[#11161d] p-[19px]">
            <label className="text-[11px] font-bold text-[#d2dfeb]" htmlFor="transaction-amount">Nominal transaksi</label>

            <div className="flex items-center gap-[11px]">
              <span className="text-[19px] font-bold text-[#b2c5d6]">Rp</span>

              <input
                className="min-h-[42px] w-full min-w-0 rounded-none border-0 bg-transparent px-0 py-[2px] text-[clamp(25px,3vw,35px)] font-bold tracking-[-1.1px] text-[#fffffa] outline-none placeholder:text-[#66829b] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
                id="transaction-amount"
                name="amount"
                type="number"
                inputMode="decimal"
                min="0.0001"
                max="999999999999999.9999"
                step="0.0001"
                placeholder="0"
                value={form.amount}
                onChange={(event) => updateField("amount", event.target.value)}
                disabled={isSubmitting}
                required
                aria-describedby="transaction-amount-hint"
              />
            </div>

            <small className="text-[10px] leading-[1.6] text-[#91a0ad]" id="transaction-amount-hint">
              Gunakan angka tanpa pemisah ribuan. Contoh: 75000 atau 1250.50.
            </small>

            {form.amount.trim() &&
              /^\d+(\.\d{1,4})?$/.test(form.amount.trim()) &&
              Number(form.amount) > 0 && (
                <div className="flex justify-between gap-3 border-t border-[#293440] pt-[9px] text-[10px] text-[#b2c5d6]">
                  Pratinjau: <AnimatedNumberValue className="text-[11px] font-semibold text-[#baff29]" value={Number(form.amount)} format={(value) => formatCurrency(value)} />
                </div>
              )}
          </div>

          <div  className="grid gap-[18px]">
            <div className="grid min-w-0 gap-2">
              <CustomSelect
                id="transaction-account"
                label="Akun"
                value={form.accountId}
                onChange={(value) => updateField("accountId", value)}
                placeholder={
                  isLoadingOptions ? "Memuat akun..." : "Pilih akun"
                }
                disabled={
                  isLoadingOptions || isSubmitting || Boolean(loadError)
                }
                required
                options={accounts.map((account) => ({
                  value: account.id,
                  label: account.name,
                  description: `${account.type} · ${account.currency}`,
                }))}
              />

              {!isLoadingOptions && accounts.length === 0 && !loadError && (
                <small className="text-[10px] leading-[1.6] text-[#91a0ad]">
                  Belum ada akun IDR aktif. Buat atau aktifkan akun terlebih
                  dahulu.
                </small>
              )}
            </div>

            <div className="grid min-w-0 gap-2">
              <CustomSelect
                id="transaction-category"
                label="Kategori"
                value={form.categoryId}
                onChange={(value) => updateField("categoryId", value)}
                placeholder="Tanpa kategori"
                disabled={
                  isLoadingOptions ||
                  isSubmitting ||
                  Boolean(loadError) ||
                  eligibleCategories.length === 0
                }
                options={[
                  { value: "", label: "Tanpa kategori" },
                  ...eligibleCategories.map((category) => ({
                    value: category.id,
                    label: category.name,
                  })),
                ]}
              />

              <small className="text-[10px] leading-[1.6] text-[#91a0ad]">
                {eligibleCategories.length === 0
                  ? `Belum ada kategori ${form.type === "INCOME" ? "pemasukan" : "pengeluaran"} aktif. Kategori bisa ditambahkan nanti.`
                  : "Kategori mengikuti tipe transaksi yang dipilih."}
              </small>
            </div>

            <div className="grid min-w-0 gap-2">
              <label className="text-[11px] font-bold text-[#d2dfeb]" htmlFor="transaction-date">
                Tanggal dan waktu <span aria-hidden="true">*</span>
              </label>

              <DateTimePicker
                id="transaction-date"
                name="transactionDate"
                type="datetime-local"
                ariaLabel="Tanggal dan waktu transaksi"
                placeholder="Pilih tanggal dan waktu"
                value={form.transactionDate}
                onChange={(value) => updateField("transactionDate", value)}
                disabled={isSubmitting}
                required
                className="w-full"
              />

              <small className="text-[10px] leading-[1.6] text-[#91a0ad]">
                Zona waktu aplikasi: Asia/Jakarta (UTC+07:00).
              </small>
            </div>

            <div className="grid min-w-0 gap-2">
              <label className="text-[11px] font-bold text-[#d2dfeb]" htmlFor="transaction-description">Deskripsi</label>

              <textarea
                className="min-h-[100px] w-full min-w-0 resize-y rounded-[9px] border border-[#293440] bg-[#080a0e] px-3 py-[11px] text-xs leading-[1.7] text-[#fffffa] outline-none placeholder:text-[#91a0ad] transition-[border-color,box-shadow] focus:border-[#baff29] focus:ring-[3px] focus:ring-[rgb(186_255_41_/_10%)] disabled:cursor-not-allowed disabled:opacity-60"
                id="transaction-description"
                name="description"
                rows={4}
                maxLength={500}
                placeholder={
                  form.type === "INCOME"
                    ? "Contoh: Gaji bulanan, proyek freelance..."
                    : "Contoh: Makan siang, transportasi, belanja..."
                }
                value={form.description}
                onChange={(event) =>
                  updateField("description", event.target.value)
                }
                disabled={isSubmitting}
              />

              <div className="text-right text-[10px] text-[#91a0ad]">
                {form.description.length}/500 karakter
              </div>
            </div>
          </div>

          {fieldError && (
            <div
              
              className="rounded-[9px] border border-[#6b3438] bg-[#2b171a] px-[14px] py-[13px] text-[11px] leading-[1.7] text-[#ffb4b4]"
              role="alert"
            >
              {fieldError}
            </div>
          )}

          {submitError && (
            <div
              
              className="flex items-start justify-between gap-[13px] rounded-[9px] border border-[#6b3438] bg-[#2b171a] px-[14px] py-[13px] text-[11px] leading-[1.7] text-[#ffb4b4]"
              role="alert"
            >
              <div>
                <strong className="text-[11px] font-semibold">Transaksi gagal disimpan</strong>
                <p className="mt-1 mb-0 [overflow-wrap:anywhere]">{submitError}</p>
              </div>
            </div>
          )}

          <div  className="flex flex-wrap justify-end gap-[10px] border-t border-[#293440] pt-[14px] max-[650px]:flex-col-reverse">
            <Link
              to="/transactions"
              className="inline-flex min-h-[42px] items-center justify-center rounded-[9px] border border-[#293440] bg-[#11161d] px-[15px] py-[10px] text-[11px] font-bold text-[#d3dee7] no-underline transition-colors hover:border-[#66829b] hover:bg-[#1d2732] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2 max-[650px]:w-full"
              aria-disabled={isSubmitting}
              onClick={(event) => {
                if (isSubmitting) event.preventDefault();
              }}
            >
              Batal
            </Link>

            <button
              type="submit"
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-[9px] border border-[#baff29] bg-[#baff29] px-[15px] py-[10px] text-[11px] font-bold text-[#002a54] transition-colors hover:border-[#d0ff68] hover:bg-[#d0ff68] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2 max-[650px]:w-full"
              disabled={
                isSubmitting ||
                isLoadingOptions ||
                Boolean(loadError) ||
                accounts.length === 0
              }
            >
              {isSubmitting ? (
                <>
                  <span
                    className="h-[14px] w-[14px] animate-spin rounded-full border-2 border-[rgb(0_42_84_/_35%)] border-t-[#002a54] motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                  Menyimpan...
                </>
              ) : (
                "Simpan transaksi"
              )}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
