import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useGSAP } from "@gsap/react";
import { Link, useNavigate, useParams } from "react-router-dom";
import gsap from "gsap";
import { ArrowLeft, CheckCircle2, LoaderCircle, Save } from "lucide-react";

import { CustomSelect } from "../components/ui/CustomSelect";
import { DateTimePicker } from "../components/ui/DateTimePicker";
import { AnimatedNumberValue } from "../components/ui/AnimatedNumberValue";
import { ApiRequestError, apiClient } from "../lib/api-client";
import { hasActiveCategoryChildren } from "../lib/category-utils";

gsap.registerPlugin(useGSAP);

type TransactionType = "INCOME" | "EXPENSE" | "TRANSFER";

interface Transaction {
  id: string;
  accountId: string;
  categoryId: string | null;
  type: TransactionType;
  amount: string;
  currency: string;
  description: string | null;
  transactionDate: string;
  source: string;
  status: "ACTIVE" | "VOIDED";
  transferGroupId: string | null;
}

interface Account {
  id: string;
  name: string;
  currency: string;
  isActive: boolean;
}

interface Category {
  id: string;
  name: string;
  type: "INCOME" | "EXPENSE" | "OTHER";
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

interface FormValues {
  accountId: string;
  categoryId: string;
  amount: string;
  description: string;
  transactionDate: string;
}

function formatCurrency(value: string | number): string {
  const amount = Number(value);

  if (!Number.isFinite(amount)) {
    return "—";
  }

  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 4,
  }).format(amount);
}

function getJakartaDateTimeValue(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}`;
}

function toJakartaIsoDateTime(value: string): string {
  // Input datetime-local represents a wall-clock time, not UTC.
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
    if (error.status === 0) {
      return "Tidak dapat terhubung ke backend. Periksa server API dan konfigurasi URL.";
    }

    return error.message || "Permintaan gagal diproses.";
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "Terjadi kesalahan yang tidak diketahui.";
}

function getTypeLabel(type: TransactionType): string {
  if (type === "INCOME") return "Pemasukan";
  if (type === "EXPENSE") return "Pengeluaran";
  return "Transfer";
}

export function EditTransactionPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const pageRef = useRef<HTMLElement | null>(null);
  const hasPlayedEntranceRef = useRef(false);
  const [transaction, setTransaction] = useState<Transaction | null>(null);
  const saveLock = useRef(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [form, setForm] = useState<FormValues>({
    accountId: "",
    categoryId: "",
    amount: "",
    description: "",
    transactionDate: "",
  });

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [loadKey, setLoadKey] = useState(0);

  useGSAP(
    () => {
      if (
        isLoading ||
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
    { scope: pageRef, dependencies: [isLoading] },
  );

  useEffect(() => {
    let cancelled = false;

    async function loadData() {
      if (!id) {
        setErrorMessage("ID transaksi tidak ditemukan.");
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      setErrorMessage(null);

      try {
        const [transactionResponse, accountsResponse, categoriesResponse] =
          await Promise.all([
            apiClient.get<Transaction>(
              `/transactions/${encodeURIComponent(id)}`,
            ),
            apiClient.get<Account[]>("/accounts"),
            apiClient.get<CategoryListResponse>("/categories"),
          ]);

        if (cancelled) return;

        setTransaction(transactionResponse);
        setAccounts(
          accountsResponse.filter((account) => account.currency === "IDR"),
        );
        setCategories(categoriesResponse.data ?? []);

        setForm({
          accountId: transactionResponse.accountId,
          categoryId: transactionResponse.categoryId ?? "",
          amount: String(transactionResponse.amount),
          description: transactionResponse.description ?? "",
          transactionDate: getJakartaDateTimeValue(
            transactionResponse.transactionDate,
          ),
        });
      } catch (error: unknown) {
        if (!cancelled) {
          setErrorMessage(getErrorMessage(error));
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    }

    void loadData();

    return () => {
      cancelled = true;
    };
  }, [id, loadKey]);

  const availableCategories = useMemo(() => {
    if (!transaction || transaction.type === "TRANSFER") {
      return [];
    }

    return categories.filter((category) => {
      const isAvailable =
        category.isActive &&
        !category.deletedAt &&
        !hasActiveCategoryChildren(category);

      return isAvailable && category.type === transaction.type;
    });
  }, [categories, transaction]);

  const selectedAccount = accounts.find(
    (account) => account.id === form.accountId,
  );

  const isEditable =
    transaction?.status === "ACTIVE" && transaction?.type !== "TRANSFER";

  function updateField<K extends keyof FormValues>(
    field: K,
    value: FormValues[K],
  ) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
    setErrorMessage(null);
    setSuccessMessage(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!id || !transaction || !isEditable) {
      setErrorMessage("Transaksi ini tidak dapat diedit.");
      return;
    }

    if (saveLock.current || isSaving) return;

    const amountText = form.amount.trim();
    if (!/^\d+(\.\d{1,4})?$/.test(amountText)) {
      setErrorMessage("Nominal hanya boleh memiliki maksimal 4 angka desimal.");
      return;
    }

    const amount = Number(amountText);

    if (!Number.isFinite(amount) || amount <= 0) {
      setErrorMessage("Nominal harus lebih besar dari 0.");
      return;
    }

    if (!form.accountId) {
      setErrorMessage("Pilih rekening transaksi.");
      return;
    }

    if (amount > 999999999999999.9999) {
      setErrorMessage("Nominal transaksi melebihi batas maksimum.");
      return;
    }

    if (
      !selectedAccount ||
      selectedAccount.currency !== "IDR" ||
      (!selectedAccount.isActive && form.accountId !== transaction.accountId)
    ) {
      setErrorMessage("Pilih rekening IDR yang aktif.");
      return;
    }

    if (!isValidJakartaDateTime(form.transactionDate)) {
      setErrorMessage("Tanggal dan waktu transaksi tidak valid.");
      return;
    }

    if (form.description.length > 500) {
      setErrorMessage("Deskripsi maksimal 500 karakter.");
      return;
    }

    if (
      form.categoryId &&
      !availableCategories.some((category) => category.id === form.categoryId)
    ) {
      setErrorMessage(
        "Kategori yang dipilih tidak sesuai dengan jenis transaksi.",
      );
      return;
    }

    const originalAmount = Number(transaction.amount);

    const payload: {
      accountId?: string;
      categoryId?: string;
      amount?: number;
      description?: string;
      transactionDate?: string;
    } = {};

    if (form.accountId !== transaction.accountId) {
      payload.accountId = form.accountId;
    }

    if (form.categoryId !== (transaction.categoryId ?? "")) {
      if (form.categoryId) {
        payload.categoryId = form.categoryId;
      } else if (transaction.categoryId) {
        // Backend DTO does not explicitly support clearing categoryId
        // with null. Do not send null because the API expects a UUID.
        setErrorMessage(
          "Backend saat ini belum mendukung penghapusan kategori dari transaksi melalui formulir edit.",
        );
        return;
      }
    }

    if (amount !== originalAmount) {
      payload.amount = amount;
    }

    if (form.description !== (transaction.description ?? "")) {
      payload.description = form.description;
    }

    const nextDate = toJakartaIsoDateTime(form.transactionDate);
    const currentDate = new Date(transaction.transactionDate).getTime();
    const nextDateMs = new Date(nextDate).getTime();

    if (!Number.isFinite(nextDateMs)) {
      setErrorMessage("Tanggal transaksi tidak valid.");
      return;
    }

    if (Math.abs(nextDateMs - currentDate) > 1000) {
      payload.transactionDate = nextDate;
    }

    if (Object.keys(payload).length === 0) {
      setSuccessMessage("Tidak ada perubahan yang perlu disimpan.");
      return;
    }

    saveLock.current = true;
    setIsSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      await apiClient.patch<Transaction>(
        `/transactions/${encodeURIComponent(id)}`,
        payload,
      );

      setSuccessMessage("Transaksi berhasil diperbarui.");

      window.setTimeout(() => {
        navigate(`/transactions/${id}`, {
          replace: true,
          state: { transactionUpdated: true },
        });
      }, 500);
    } catch (error: unknown) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      saveLock.current = false;
      setIsSaving(false);
    }
  }

  if (isLoading) {
    return (
      <section ref={pageRef} className="min-h-full grid w-full min-w-0 gap-[9px] bg-[#080a0e] pb-[30px] text-[#fffffa]">
        <Link
          
          to={`/transactions/${id}`}
          className="grid h-10 w-10 place-items-center rounded-full border border-[#293440] bg-[#11161d] text-[#baff29] transition-colors hover:border-[#536579] hover:bg-[#1d2732] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
          aria-label="Kembali ke daftar transaksi"
          title="Kembali ke daftar transaksi"
        >
          <ArrowLeft size={20} aria-hidden="true" />
        </Link>
        <div  className="flex min-h-[220px] items-center justify-center gap-[10px] text-[11px] text-[#b2c5d6]" role="status">
          <LoaderCircle className="shrink-0 animate-spin motion-reduce:animate-none" size={22} />
          <span>Memuat data transaksi...</span>
        </div>
      </section>
    );
  }

  if (errorMessage && !transaction) {
    return (
      <section ref={pageRef} className="min-h-full grid w-full min-w-0 gap-[9px] bg-[#080a0e] pb-[30px] text-[#fffffa]">
        <div
          data-dashboard-entrance
          className="rounded-[9px] border border-[#6b3438] bg-[#2b171a] p-[13px] text-[11px] leading-[1.65] text-[#ffb4b4]"
          role="alert"
        >
          <strong className="text-[11px] font-semibold">Transaksi tidak dapat dimuat</strong>
          <p className="mt-1 mb-0">{errorMessage}</p>
          <button
            type="button"
            className="mt-3 inline-flex min-h-10 items-center justify-center rounded-[9px] border border-[#293440] bg-[#11161d] px-[14px] text-[11px] font-semibold text-[#d3dee7] transition-colors hover:border-[#66829b] hover:bg-[#1d2732] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
            onClick={() => setLoadKey((current) => current + 1)}
          >
            Coba lagi
          </button>
          <Link
            to={`/transactions/${id}`}
            className="ml-3 inline-grid h-10 w-10 place-items-center rounded-full border border-[#293440] bg-[#11161d] text-[#baff29] transition-colors hover:border-[#536579] hover:bg-[#1d2732] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
            aria-label="Kembali ke daftar transaksi"
            title="Kembali ke daftar transaksi"
          >
            <ArrowLeft size={20} aria-hidden="true" />
          </Link>
        </div>
      </section>
    );
  }

  if (!transaction) {
    return null;
  }

  if (transaction.type === "TRANSFER") {
    return (
      <section ref={pageRef} className="min-h-full grid w-full min-w-0 gap-[9px] bg-[#080a0e] pb-[30px] text-[#fffffa]">
        <Link
          to={`/transactions/${transaction.id}`}
          className="grid h-10 w-10 place-items-center rounded-full border border-[#293440] bg-[#11161d] text-[#baff29] transition-colors hover:border-[#536579] hover:bg-[#1d2732] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
          aria-label="Kembali ke daftar transaksi"
          title="Kembali ke daftar transaksi"
        >
          <ArrowLeft size={20} aria-hidden="true" />
        </Link>
        <div data-dashboard-entrance className="rounded-[9px] border border-[#6b5b32] bg-[#292312] p-[13px] text-[11px] leading-[1.65] text-[#f0d998]">
          <strong className="text-[11px] font-semibold">Transfer tidak dapat diedit melalui formulir ini</strong>
          <p className="mt-[5px] mb-0">
            Transfer memiliki dua catatan transaksi yang saling terhubung. Fitur
            pengubahan transfer perlu ditangani secara khusus agar kedua sisi
            tetap konsisten.
          </p>
        </div>
      </section>
    );
  }

  if (transaction.status !== "ACTIVE") {
    return (
      <section ref={pageRef} className="min-h-full grid w-full min-w-0 gap-[9px] bg-[#080a0e] pb-[30px] text-[#fffffa]">
        <Link
          to={`/transactions/${transaction.id}`}
          className="grid h-10 w-10 place-items-center rounded-full border border-[#293440] bg-[#11161d] text-[#baff29] transition-colors hover:border-[#536579] hover:bg-[#1d2732] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
          aria-label="Kembali ke daftar transaksi"
          title="Kembali ke daftar transaksi"
        >
          <ArrowLeft size={20} aria-hidden="true" />
        </Link>
        <div data-dashboard-entrance className="rounded-[9px] border border-[#6b5b32] bg-[#292312] p-[13px] text-[11px] leading-[1.65] text-[#f0d998]">
          <strong className="text-[11px] font-semibold">Transaksi sudah dibatalkan</strong>
          <p className="mt-[5px] mb-0">Transaksi yang dibatalkan tidak dapat diubah.</p>
        </div>
      </section>
    );
  }

  return (
    <section ref={pageRef} className="min-h-full grid w-full min-w-0 gap-[9px] bg-[#080a0e] pb-[30px] text-[#fffffa]">
      <Link
        to={`/transactions/${transaction.id}`}
        className="grid h-10 w-10 place-items-center rounded-full border border-[#293440] bg-[#11161d] text-[#baff29] transition-colors hover:border-[#536579] hover:bg-[#1d2732] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
        aria-label="Kembali ke daftar transaksi"
        title="Kembali ke daftar transaksi"
      >
        <ArrowLeft size={20} aria-hidden="true" />
      </Link>

      <div className="grid grid-cols-[minmax(0,1.45fr)_minmax(280px,0.85fr)] items-start gap-[18px] max-[900px]:grid-cols-1">
        <form
          data-dashboard-entrance
          className="grid min-w-0 gap-[18px] rounded-[14px] border border-[#293440] bg-[#11161d] p-[22px] shadow-none max-[650px]:gap-4 max-[650px]:rounded-xl max-[650px]:p-4"
          onSubmit={handleSubmit}
          noValidate
        >
          <div  className="flex items-start justify-between gap-[14px] border-b border-[#293440] pb-[15px] max-[650px]:gap-[9px]">
            <div>
              <h2 className="m-0 text-sm font-semibold tracking-[-0.25px] leading-[1.5] text-[#fffffa] max-[650px]:text-[13px]">Informasi transaksi</h2>
              <p className="mt-[5px] mb-0 text-[11px] leading-[1.65] text-[#b2c5d6] max-[650px]:text-[10px]">
                Jenis transaksi:{" "}
                <strong className="font-semibold text-[#d3dee7]">{getTypeLabel(transaction.type)}</strong>
              </p>
            </div>
            <span
              className={`inline-flex min-h-[25px] shrink-0 items-center justify-center rounded-[7px] border px-[9px] text-[10px] font-semibold whitespace-nowrap max-[650px]:min-h-[23px] max-[650px]:px-[7px] max-[650px]:text-[9px] ${
                transaction.type === "INCOME"
                  ? "border-[rgb(186_255_41_/_30%)] bg-[rgb(186_255_41_/_9%)] text-[#baff29]"
                  : "border-[#6b3438] bg-[#2b171a] text-[#ff9292]"
              }`}
            >
              {getTypeLabel(transaction.type)}
            </span>
          </div>

          {errorMessage && (
            <div
              className="rounded-[9px] border border-[#6b3438] bg-[#2b171a] p-[12px_13px] text-[11px] leading-[1.65] text-[#ffb4b4]"
              role="alert"
            >
              {errorMessage}
            </div>
          )}

          {successMessage && (
            <div
              className="flex items-center gap-[9px] rounded-[9px] border border-[rgb(186_255_41_/_25%)] bg-[rgb(186_255_41_/_8%)] p-[12px_13px] text-[11px] leading-[1.65] text-[#baff29]"
              role="status"
            >
              <CheckCircle2 size={18} />
              <span>{successMessage}</span>
            </div>
          )}

          <div  className="grid min-w-0 gap-[7px]">
            <CustomSelect
              id="edit-transaction-account"
              label="Rekening"
              value={form.accountId}
              onChange={(value) => updateField("accountId", value)}
              disabled={isSaving}
              required
              placeholder="Pilih rekening"
              options={accounts
                .filter(
                  (account) =>
                    account.isActive || account.id === transaction.accountId,
                )
                .map((account) => (
                  {
                    value: account.id,
                    label: account.name,
                    description:
                      account.currency !== "IDR" ? account.currency : undefined,
                  }
                ))}
            />
            <small className="text-[10px] leading-[1.65] text-[#91a0ad]">
              Rekening tujuan harus aktif dan menggunakan mata uang IDR.
            </small>
          </div>

          <div  className="grid gap-[9px] rounded-[11px] border border-[#293440] bg-[#11161d] p-[17px_18px]">
            <label className="text-[11px] font-semibold text-[#d2dfeb]" htmlFor="edit-transaction-amount">Nominal transaksi</label>
            <div className="flex min-w-0 items-center gap-[10px]">
              <span className="shrink-0 text-[17px] font-semibold text-[#b2c5d6]">Rp</span>
              <input
                className="min-h-[42px] w-full min-w-0 border-0 bg-transparent px-0 py-[2px] text-[clamp(24px,3vw,31px)] font-semibold tracking-[-0.9px] text-[#fffffa] outline-none placeholder:text-[#66829b] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
                id="edit-transaction-amount"
                name="amount"
                type="number"
                inputMode="decimal"
                min="0.0001"
                max="999999999999999.9999"
                step="0.0001"
                placeholder="0"
                value={form.amount}
                onChange={(event) => updateField("amount", event.target.value)}
                disabled={isSaving}
                required
                aria-describedby="edit-transaction-amount-hint"
              />
            </div>
            <small className="text-[10px] leading-[1.6] text-[#91a0ad]" id="edit-transaction-amount-hint">
              Gunakan angka tanpa pemisah ribuan. Contoh: 75000 atau 1250.50.
            </small>
            {form.amount.trim() &&
              /^\d+(\.\d{1,4})?$/.test(form.amount.trim()) &&
              Number(form.amount) > 0 && (
                <div className="flex items-center justify-between gap-3 border-t border-[#293440] pt-[9px] text-[10px] text-[#b2c5d6]">
                  Pratinjau: <AnimatedNumberValue className="text-[11px] font-semibold text-[#baff29]" value={Number(form.amount)} format={(value) => formatCurrency(value)} />
                </div>
              )}
          </div>

          <div  className="grid min-w-0 gap-[7px]">
            <CustomSelect
              id="edit-transaction-category"
              label="Kategori (opsional)"
              value={form.categoryId}
              onChange={(value) => updateField("categoryId", value)}
              disabled={isSaving}
              options={[
                {
                  value: transaction.categoryId ?? "",
                  label: transaction.categoryId
                    ? "Pertahankan kategori saat ini"
                    : "Tanpa kategori",
                },
                ...availableCategories
                .filter((category) => category.id !== transaction.categoryId)
                .map((category) => (
                  {
                    value: category.id,
                    label: category.name,
                  }
                )),
              ]}
            />
          </div>

          <div  className="grid min-w-0 gap-[7px]">
            <label className="text-[11px] font-medium leading-[1.5] text-[#d2dfeb]" htmlFor="edit-transaction-date">Tanggal dan waktu</label>
            <DateTimePicker
              id="edit-transaction-date"
              type="datetime-local"
              ariaLabel="Tanggal dan waktu transaksi"
              placeholder="Pilih tanggal dan waktu"
              value={form.transactionDate}
              onChange={(value) => updateField("transactionDate", value)}
              disabled={isSaving}
              required
              className="w-full"
            />
            <small className="text-[10px] leading-[1.65] text-[#91a0ad]">Waktu transaksi menggunakan zona waktu Asia/Jakarta.</small>
          </div>

          <div  className="grid min-w-0 gap-[7px]">
            <label className="text-[11px] font-medium leading-[1.5] text-[#d2dfeb]" htmlFor="edit-transaction-description">
              Deskripsi <span>(opsional)</span>
            </label>
            <textarea
              className="box-border min-h-24 w-full min-w-0 resize-y rounded-[9px] border border-[#293440] bg-[#080a0e] px-[11px] py-[10px] text-[11px] leading-[1.65] text-[#fffffa] outline-none placeholder:text-[#91a0ad] transition-[border-color,box-shadow] focus:border-[#baff29] focus:ring-[3px] focus:ring-[rgb(186_255_41_/_10%)] disabled:cursor-not-allowed disabled:opacity-60"
              id="edit-transaction-description"
              value={form.description}
              onChange={(event) =>
                updateField("description", event.target.value)
              }
              placeholder="Contoh: Belanja kebutuhan bulanan"
              maxLength={500}
              rows={4}
            />
            <div className="text-right text-[10px] text-[#91a0ad]">
              {form.description.length}/500 karakter
            </div>
          </div>

          <div  className="flex flex-wrap items-center justify-end gap-[9px] border-t border-[#293440] pt-[14px] max-[650px]:flex-col-reverse max-[650px]:items-stretch">
            <Link
              to={`/transactions/${transaction.id}`}
              className="inline-flex min-h-10 items-center justify-center gap-[7px] rounded-[9px] border border-[#293440] bg-[#11161d] px-[14px] text-[11px] font-semibold text-[#d3dee7] no-underline transition-colors hover:border-[#66829b] hover:bg-[#1d2732] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60 max-[650px]:w-full"
              aria-disabled={isSaving}
              onClick={(event) => {
                if (isSaving) event.preventDefault();
              }}
            >
              Batal
            </Link>
            <button
              type="submit"
              className="inline-flex min-h-10 items-center justify-center gap-[7px] rounded-[9px] border border-[#baff29] bg-[#baff29] px-[14px] text-[11px] font-semibold text-[#002a54] transition-colors hover:border-[#d0ff68] hover:bg-[#d0ff68] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60 max-[650px]:w-full"
              disabled={isSaving || !selectedAccount}
            >
              {isSaving ? (
                <>
                  <LoaderCircle
                    className="shrink-0 animate-spin motion-reduce:animate-none"
                    size={17}
                  />
                  Menyimpan...
                </>
              ) : (
                <>
                  <Save size={17} />
                  Simpan perubahan
                </>
              )}
            </button>
          </div>
        </form>

        <aside data-dashboard-entrance className="sticky top-5 grid gap-[13px] rounded-[14px] border border-[#293440] bg-[#11161d] p-5 shadow-none max-[900px]:static max-[650px]:gap-[11px] max-[650px]:rounded-xl max-[650px]:p-4">
          <span className="text-[9px] font-bold tracking-[1.1px] text-[#baff29]">
            RINGKASAN PERUBAHAN
          </span>
          <h2 className="m-0 text-[13px] font-semibold tracking-[-0.2px] text-[#d3dee7]">{getTypeLabel(transaction.type)}</h2>
          <strong className="block [overflow-wrap:anywhere] text-[clamp(22px,2.3vw,28px)] font-semibold tracking-[-0.8px] text-[#baff29]">
            <AnimatedNumberValue value={Number(form.amount || transaction.amount)} format={(value) => formatCurrency(value)} />
          </strong>
          <div className="flex items-start justify-between gap-3 border-t border-[#293440] pt-[11px] text-[10px]">
            <span className="shrink-0 text-[#b2c5d6]">Rekening</span>
            <strong className="min-w-0 text-right text-[10px] font-semibold text-[#d3dee7] [overflow-wrap:anywhere]">{selectedAccount?.name ?? "Pilih rekening"}</strong>
          </div>
          <div className="flex items-start justify-between gap-3 border-t border-[#293440] pt-[11px] text-[10px]">
            <span className="shrink-0 text-[#b2c5d6]">Kategori</span>
            <strong className="min-w-0 text-right text-[10px] font-semibold text-[#d3dee7] [overflow-wrap:anywhere]">
              {availableCategories.find(
                (category) => category.id === form.categoryId,
              )?.name ?? "Tidak dipilih"}
            </strong>
          </div>
        </aside>
      </div>
    </section>
  );
}
