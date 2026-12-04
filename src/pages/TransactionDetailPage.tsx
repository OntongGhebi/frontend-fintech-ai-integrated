import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useGSAP } from "@gsap/react";
import { ArrowLeft } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import gsap from "gsap";

import { CustomSelect } from "../components/ui/CustomSelect";
import { DateTimePicker } from "../components/ui/DateTimePicker";
import { AnimatedNumberValue } from "../components/ui/AnimatedNumberValue";
import { ApiRequestError, apiClient } from "../lib/api-client";
import { hasActiveCategoryChildren } from "../lib/category-utils";

gsap.registerPlugin(useGSAP);

type TransactionType = "INCOME" | "EXPENSE" | "TRANSFER";
type TransactionStatus = "ACTIVE" | "VOIDED";

interface Transaction {
  id: string;
  userId: string;
  accountId: string;
  categoryId: string | null;
  type: TransactionType;
  amount: string;
  currency: "IDR";
  description: string | null;
  transactionDate: string;
  source: string;
  status: TransactionStatus;
  transferGroupId: string | null;
  createdAt: string;
  updatedAt: string;
}

interface Account {
  id: string;
  name: string;
  currency?: string;
  isActive?: boolean;
}

interface Category {
  id: string;
  name: string;
  type: string;
  isActive?: boolean;
  deletedAt?: string | null;
  children?: Array<{
    isActive?: boolean;
    deletedAt?: string | null;
  }>;
}

interface AccountsResponse {
  data?: Account[];
}

interface CategoriesResponse {
  data?: Category[];
}

interface EditForm {
  accountId: string;
  categoryId: string;
  amount: string;
  description: string;
  transactionDate: string;
}

const currencyFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 2,
});

const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "long",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

function formatCurrency(amount: string | number): string {
  const parsed = Number(amount);
  return Number.isFinite(parsed) ? currencyFormatter.format(parsed) : "—";
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : dateFormatter.format(date);
}

function toDateTimeLocal(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const jakarta = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  return jakarta.toISOString().slice(0, 16);
}

function toJakartaIso(value: string): string {
  return `${value}:00+07:00`;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) return error.message;
  if (error instanceof Error) return error.message;
  return "Terjadi kesalahan. Silakan coba kembali.";
}

function getTypeLabel(type: TransactionType): string {
  if (type === "INCOME") return "Pemasukan";
  if (type === "EXPENSE") return "Pengeluaran";
  return "Transfer";
}

function getSourceLabel(source: string): string {
  const labels: Record<string, string> = {
    MANUAL: "Manual",
    TELEGRAM: "Telegram",
    AI: "Asisten AI",
    IMPORT: "Impor",
    SYSTEM: "Sistem",
    RECURRING: "Berulang",
    TRANSFER: "Transfer",
  };

  return labels[source.toUpperCase()] ?? source;
}

export function TransactionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const pageRef = useRef<HTMLElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const hasPlayedEntranceRef = useRef(false);
  const [transaction, setTransaction] = useState<Transaction | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [form, setForm] = useState<EditForm>({
    accountId: "",
    categoryId: "",
    amount: "",
    description: "",
    transactionDate: "",
  });

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [voiding, setVoiding] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [confirmVoid, setConfirmVoid] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useGSAP(
    () => {
      if (
        loading ||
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
    { scope: pageRef, dependencies: [loading] },
  );

  useGSAP(
    () => {
      if (
        !confirmVoid ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        return;
      }

      gsap.fromTo(
        "[data-dashboard-dialog-entrance]",
        { autoAlpha: 0, y: 12 },
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.45,
          ease: "power2.out",
          clearProps: "opacity,visibility,transform",
        },
      );
    },
    { scope: modalRef, dependencies: [confirmVoid], revertOnUpdate: true },
  );

  const eligibleCategories = useMemo(
    () =>
      categories.filter(
        (category) =>
          category.type === transaction?.type &&
          category.isActive !== false &&
          !category.deletedAt &&
          !hasActiveCategoryChildren(category),
      ),
    [categories, transaction?.type],
  );

  const loadTransaction = useCallback(async () => {
    await Promise.resolve();

    if (!id) {
      setError("ID transaksi tidak ditemukan pada URL.");
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const [transactionResult, accountResult, categoryResult] =
        await Promise.all([
          apiClient.get<Transaction>(`transactions/${encodeURIComponent(id)}`),
          apiClient.get<Account[] | AccountsResponse>("accounts"),
          apiClient.get<Category[] | CategoriesResponse>("categories"),
        ]);

      const accountList = Array.isArray(accountResult)
        ? accountResult
        : (accountResult.data ?? []);

      const categoryList = Array.isArray(categoryResult)
        ? categoryResult
        : (categoryResult.data ?? []);

      setTransaction(transactionResult);
      setAccounts(accountList);
      setCategories(categoryList);
      setForm({
        accountId: transactionResult.accountId,
        categoryId: transactionResult.categoryId ?? "",
        amount: transactionResult.amount,
        description: transactionResult.description ?? "",
        transactionDate: toDateTimeLocal(transactionResult.transactionDate),
      });
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void Promise.resolve().then(loadTransaction);
  }, [loadTransaction, reloadKey]);

  const accountName = useMemo(
    () =>
      accounts.find((account) => account.id === transaction?.accountId)?.name ??
      "Akun tidak ditemukan",
    [accounts, transaction?.accountId],
  );

  const categoryName = useMemo(
    () =>
      categories.find((category) => category.id === transaction?.categoryId)
        ?.name ??
      (transaction?.categoryId ? "Kategori tidak ditemukan" : "Tanpa kategori"),
    [categories, transaction?.categoryId],
  );

  function updateField<K extends keyof EditForm>(key: K, value: EditForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!transaction || transaction.status !== "ACTIVE") return;

    setError("");
    setNotice("");

    const amount = Number(form.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Nominal harus berupa angka yang lebih besar dari nol.");
      return;
    }

    if (!/^\d+(\.\d{1,4})?$/.test(form.amount.trim())) {
      setError("Nominal hanya boleh memiliki maksimal 4 angka desimal.");
      return;
    }

    if (form.description.length > 500) {
      setError("Deskripsi maksimal 500 karakter.");
      return;
    }

    if (!form.transactionDate) {
      setError("Tanggal transaksi wajib diisi.");
      return;
    }

    const transactionDate = new Date(toJakartaIso(form.transactionDate));
    if (Number.isNaN(transactionDate.getTime())) {
      setError("Tanggal dan waktu transaksi tidak valid.");
      return;
    }

    // Backend saat ini belum mendukung penghapusan categoryId melalui null.
    if (transaction.categoryId && !form.categoryId) {
      setError(
        "Backend saat ini belum mendukung penghapusan kategori dari transaksi. Pilih kategori lain atau pertahankan kategori saat ini.",
      );
      return;
    }

    if (!form.accountId) {
      setError("Pilih akun untuk transaksi ini.");
      return;
    }

    if (
      form.categoryId &&
      !eligibleCategories.some((category) => category.id === form.categoryId)
    ) {
      setError("Kategori tidak sesuai dengan jenis transaksi.");
      return;
    }

    const payload = {
      accountId: form.accountId,
      amount,
      description: form.description.trim(),
      transactionDate: toJakartaIso(form.transactionDate),
      ...(transaction.type !== "TRANSFER" && form.categoryId
        ? { categoryId: form.categoryId }
        : {}),
    };

    setSaving(true);

    try {
      const updated = await apiClient.patch<Transaction>(
        `transactions/${encodeURIComponent(transaction.id)}`,
        payload,
      );

      setTransaction(updated);
      setForm({
        accountId: updated.accountId,
        categoryId: updated.categoryId ?? "",
        amount: updated.amount,
        description: updated.description ?? "",
        transactionDate: toDateTimeLocal(updated.transactionDate),
      });
      setIsEditing(false);
      setNotice("Perubahan transaksi berhasil disimpan.");
    } catch (saveError) {
      setError(getErrorMessage(saveError));
    } finally {
      setSaving(false);
    }
  }

  async function handleVoid() {
    // Transfer memiliki dua catatan yang saling terhubung.
    if (
      !transaction ||
      transaction.status !== "ACTIVE" ||
      transaction.type === "TRANSFER"
    ) {
      return;
    }

    setVoiding(true);
    setError("");
    setNotice("");

    try {
      await apiClient.delete<{ message: string }>(
        `transactions/${encodeURIComponent(transaction.id)}`,
      );
      setConfirmVoid(false);
      setNotice("Transaksi berhasil di-void.");
      setReloadKey((current) => current + 1);
    } catch (voidError) {
      setError(getErrorMessage(voidError));
    } finally {
      setVoiding(false);
    }
  }

  function cancelEditing() {
    if (!transaction) return;

    setForm({
      accountId: transaction.accountId,
      categoryId: transaction.categoryId ?? "",
      amount: transaction.amount,
      description: transaction.description ?? "",
      transactionDate: toDateTimeLocal(transaction.transactionDate),
    });
    setIsEditing(false);
    setError("");
  }

  if (loading) {
    return (
      <section ref={pageRef} className="min-h-full flex w-full min-w-0 flex-col gap-[9px] bg-[#080a0e] text-[13px] leading-[1.5] text-[#fffffa]">
        <button
          className="inline-grid size-10 shrink-0 place-items-center rounded-full border border-[#66829b]/60 bg-[#11161d] text-[#baff29] transition hover:border-[#baff29]/70 hover:bg-[#0b3b60] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#baff29]"
          type="button"
          onClick={() => navigate("/transactions")}
          aria-label="Kembali ke daftar transaksi"
          title="Kembali ke daftar transaksi"
        >
          <ArrowLeft size={20} aria-hidden="true" />
        </button>

        <div data-dashboard-entrance className="grid min-h-[220px] justify-items-center content-center gap-[10px] rounded-[17px] border border-dashed border-[#293440] bg-[#11161d] p-[25px] text-center">
          <span className="size-[25px] animate-spin rounded-full border-[3px] border-[#293440] border-t-[#baff29] motion-reduce:animate-none" />
          <strong className="text-[13px] text-[#fffffa]">Memuat detail transaksi…</strong>
          <p className="max-w-[500px] m-0 text-[11px] leading-[1.8] text-[#b2c5d6]">Data sedang diambil dari server.</p>
        </div>
      </section>
    );
  }

  if (!transaction) {
    return (
      <section ref={pageRef} className="min-h-full flex w-full min-w-0 flex-col gap-[9px] bg-[#080a0e] text-[13px] leading-[1.5] text-[#fffffa]">
        <button
          className="inline-grid size-10 shrink-0 place-items-center rounded-full border border-[#66829b]/60 bg-[#11161d] text-[#baff29] transition hover:border-[#baff29]/70 hover:bg-[#0b3b60] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#baff29]"
          type="button"
          onClick={() => navigate("/transactions")}
          aria-label="Kembali ke daftar transaksi"
          title="Kembali ke daftar transaksi"
        >
          <ArrowLeft size={20} aria-hidden="true" />
        </button>

        <div data-dashboard-entrance className="grid min-h-[220px] justify-items-center content-center gap-[10px] rounded-[17px] border border-[#efd8d3] bg-[#fff8f6] p-[25px] text-center text-[#783e37]">
          <strong className="text-[13px] font-bold">Detail transaksi tidak dapat ditampilkan</strong>
          <p className="max-w-[500px] m-0 text-[11px] leading-[1.8] text-[#806b68] [overflow-wrap:anywhere]">{error || "Transaksi tidak ditemukan."}</p>
          <button
            className="inline-flex min-h-10 items-center justify-center rounded-lg border border-[#baff29] bg-[#baff29] px-[14px] text-[11px] font-bold text-[#002a54] transition hover:bg-[#cbff62] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
            type="button"
            onClick={() => setReloadKey((current) => current + 1)}
          >
            Coba lagi
          </button>
        </div>
      </section>
    );
  }

  const isActive = transaction.status === "ACTIVE";

  return (
    <section ref={pageRef} className="min-h-full flex w-full min-w-0 flex-col gap-[9px] bg-[#080a0e] text-[13px] leading-[1.5] text-[#fffffa] [&_svg]:shrink-0 [&_p]:[overflow-wrap:anywhere]">
      <div  className="flex items-center justify-between gap-4">
        <button
          className="inline-grid size-10 shrink-0 place-items-center rounded-full border border-[#66829b]/60 bg-[#11161d] text-[#baff29] transition hover:border-[#baff29]/70 hover:bg-[#0b3b60] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#baff29]"
          type="button"
          onClick={() => navigate("/transactions")}
          aria-label="Kembali ke daftar transaksi"
          title="Kembali ke daftar transaksi"
        >
          <ArrowLeft size={20} aria-hidden="true" />
        </button>

        <span
          className={`inline-flex items-center justify-center rounded-full px-[11px] py-[7px] text-[10px] font-bold whitespace-nowrap ${
            isActive
              ? "bg-[rgb(186_255_41_/_14%)] text-[#baff29]"
              : "bg-[#663a48] text-[#ffd4dc]"
          }`}
        >
          {isActive ? "Aktif" : "Dibatalkan"}
        </span>
      </div>

      {error && (
        <div
          
          className="rounded-[9px] border border-[#efd8d3] bg-[#fff8f6] px-[14px] py-3 text-[11px] leading-[1.7] text-[#a63d3d] [overflow-wrap:anywhere]"
          role="alert"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          
          className="rounded-[9px] border border-[#293440] bg-[#11161d] px-[14px] py-3 text-[11px] leading-[1.7] text-[#baff29]"
          role="status"
        >
          {notice}
        </div>
      )}

      <div data-dashboard-entrance className="grid gap-[9px] rounded-[17px] border border-[#293440] bg-[#11161d] p-[25px] max-[600px]:p-5">
        <span className="text-[11px] font-semibold text-[#b2c5d6]">{getTypeLabel(transaction.type)}</span>
        <strong
          className={`text-[clamp(25px,4vw,36px)] font-medium tracking-[-1px] [overflow-wrap:anywhere] ${
            transaction.type === "INCOME"
              ? "text-[#baff29]"
              : transaction.type === "EXPENSE"
                ? "text-[#df7a83]"
                : "text-[#d2dfeb]"
          }`}
        >
          {transaction.type === "EXPENSE"
            ? "−"
            : transaction.type === "INCOME"
              ? "+"
              : ""}
          <AnimatedNumberValue
            value={Number(transaction.amount)}
            format={(value) => formatCurrency(value)}
          />
        </strong>
        <span className="text-[11px] text-[#b2c5d6]">{formatDate(transaction.transactionDate)}</span>
      </div>

      <div className="grid grid-cols-1 items-start gap-[9px]">
        <section data-dashboard-entrance className="min-w-0 rounded-2xl border border-[#293440] bg-[#11161d] p-[21px] shadow-none max-[600px]:p-4">
          <div  className="mb-[19px] flex items-start justify-between gap-3">
            <div>
              <h3 className="m-0 text-sm font-semibold text-[#fffffa]">Informasi transaksi</h3>
              <p className="mt-[6px] mb-0 text-[10px] leading-[1.7] text-[#b2c5d6]">Rincian transaksi yang tersimpan di akun Anda.</p>
            </div>

            {!isEditing && isActive && transaction.type !== "TRANSFER" && (
              <div className="flex shrink-0 items-center gap-2">
                <button
                  className="inline-flex min-h-8 items-center justify-center rounded-md border border-[#66829b]/60 bg-[#11161d] px-[10px] text-[11px] font-semibold text-[#d2dfeb] transition hover:border-[#baff29]/50 hover:bg-[#0b3b60] focus-visible:outline-2 focus-visible:outline-[#baff29]"
                  type="button"
                  onClick={() =>
                    navigate(
                      `/transactions/${encodeURIComponent(transaction.id)}/edit`,
                    )
                  }
                >
                  Edit
                </button>
                <button
                  className="inline-flex min-h-8 items-center justify-center rounded-md border border-[#df7a83]/50 bg-[#663a48] px-[10px] text-[11px] font-semibold text-[#ffe4e7] transition hover:bg-[#784451] focus-visible:outline-2 focus-visible:outline-[#baff29]"
                  type="button"
                  onClick={() => setConfirmVoid(true)}
                >
                  Batalkan
                </button>
              </div>
            )}
          </div>

          {isEditing ? (
            <form
              className="grid grid-cols-2 gap-4 max-[600px]:grid-cols-1"
              onSubmit={handleSave}
            >
              <div  className="min-w-0">
                <CustomSelect
                  id="detail-edit-account"
                  label="Akun"
                  required
                  value={form.accountId}
                  onChange={(value) => updateField("accountId", value)}
                  placeholder="Pilih akun"
                  options={[
                    { value: "", label: "Pilih akun" },
                    ...accounts
                      .filter((account) => account.isActive !== false)
                      .map((account) => ({
                        value: account.id,
                        label: account.name,
                        description: account.currency,
                      })),
                  ]}
                />
              </div>

              {transaction.type !== "TRANSFER" && (
                <div  className="min-w-0">
                  <CustomSelect
                    id="detail-edit-category"
                    label="Kategori"
                    value={form.categoryId}
                    onChange={(value) => updateField("categoryId", value)}
                    options={[
                      { value: "", label: "Tanpa kategori" },
                      ...eligibleCategories.map((category) => ({
                        value: category.id,
                        label: category.name,
                      })),
                    ]}
                  />
                </div>
              )}

              <label  className="grid min-w-0 content-start gap-[7px]">
                <span className="text-[11px] font-semibold text-[#d2dfeb]">Nominal (IDR)</span>
                <input
                  className="min-h-[42px] w-full min-w-0 rounded-lg border border-[#34404d] bg-[#080a0e] px-[11px] py-[10px] text-xs text-[#dbe2e7] outline-none transition focus:border-[#baff29]/70 focus:ring-2 focus:ring-[#baff29]/10 [color-scheme:dark]"
                  type="number"
                  min="0.0001"
                  max="999999999999999.9999"
                  step="0.0001"
                  required
                  value={form.amount}
                  onChange={(event) =>
                    updateField("amount", event.target.value)
                  }
                />
              </label>

              <div  className="grid min-w-0 content-start gap-[7px]">
                <label className="text-[11px] font-semibold text-[#d2dfeb]" htmlFor="detail-edit-date">Tanggal dan waktu (WIB)</label>
                <DateTimePicker
                  id="detail-edit-date"
                  type="datetime-local"
                  ariaLabel="Tanggal dan waktu transaksi"
                  placeholder="Pilih tanggal dan waktu"
                  required
                  value={form.transactionDate}
                  onChange={(value) => updateField("transactionDate", value)}
                  className="w-full"
                />
              </div>

              <label  className="col-span-full grid min-w-0 content-start gap-[7px] max-[600px]:col-span-1">
                <span className="text-[11px] font-semibold text-[#d2dfeb]">Deskripsi</span>
                <textarea
                  className="min-h-[90px] w-full min-w-0 resize-y rounded-lg border border-[#34404d] bg-[#080a0e] px-[11px] py-[10px] text-xs text-[#dbe2e7] outline-none transition placeholder:text-[#82909d] focus:border-[#baff29]/70 focus:ring-2 focus:ring-[#baff29]/10"
                  rows={3}
                  maxLength={500}
                  value={form.description}
                  onChange={(event) =>
                    updateField("description", event.target.value)
                  }
                  placeholder="Tambahkan keterangan transaksi"
                />
                <small className="text-right text-[10px] text-[#91a0ad]">{form.description.length}/500 karakter</small>
              </label>

              <div  className="col-span-full flex justify-end gap-[9px] border-t border-[#293440] pt-[5px] max-[600px]:col-span-1 max-[600px]:flex-wrap">
                <button
                  className="inline-flex min-h-10 items-center justify-center rounded-lg border border-[#66829b]/60 bg-[#11161d] px-[14px] text-[11px] font-bold text-[#d2dfeb] transition hover:border-[#baff29]/50 hover:bg-[#0b3b60] disabled:cursor-wait disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-[#baff29] max-[600px]:flex-1"
                  type="button"
                  disabled={saving}
                  onClick={cancelEditing}
                >
                  Batal
                </button>
                <button
                  className="inline-flex min-h-10 items-center justify-center rounded-lg border border-[#baff29] bg-[#baff29] px-[14px] text-[11px] font-bold text-[#002a54] transition hover:bg-[#cbff62] disabled:cursor-wait disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-[#baff29] max-[600px]:flex-1"
                  type="submit"
                  disabled={saving}
                >
                  {saving ? "Menyimpan…" : "Simpan perubahan"}
                </button>
              </div>
            </form>
          ) : (
            <dl className="m-0 grid gap-0">
              <div  className="grid grid-cols-[minmax(105px,0.75fr)_minmax(0,1.25fr)] gap-[14px] border-b border-[#293440] py-[14px] first:pt-0 last:border-b-0 last:pb-0 max-[600px]:grid-cols-[minmax(85px,0.7fr)_minmax(0,1.3fr)] max-[600px]:gap-[10px]">
                <dt className="text-[11px] text-[#b2c5d6]">Jenis</dt>
                <dd className="m-0 min-w-0 text-[11px] font-semibold leading-[1.7] text-[#fffffa] [overflow-wrap:anywhere]">{getTypeLabel(transaction.type)}</dd>
              </div>
              <div  className="grid grid-cols-[minmax(105px,0.75fr)_minmax(0,1.25fr)] gap-[14px] border-b border-[#293440] py-[14px] first:pt-0 last:border-b-0 last:pb-0 max-[600px]:grid-cols-[minmax(85px,0.7fr)_minmax(0,1.3fr)] max-[600px]:gap-[10px]">
                <dt className="text-[11px] text-[#b2c5d6]">Akun</dt>
                <dd className="m-0 min-w-0 text-[11px] font-semibold leading-[1.7] text-[#fffffa] [overflow-wrap:anywhere]">{accountName}</dd>
              </div>
              <div  className="grid grid-cols-[minmax(105px,0.75fr)_minmax(0,1.25fr)] gap-[14px] border-b border-[#293440] py-[14px] first:pt-0 last:border-b-0 last:pb-0 max-[600px]:grid-cols-[minmax(85px,0.7fr)_minmax(0,1.3fr)] max-[600px]:gap-[10px]">
                <dt className="text-[11px] text-[#b2c5d6]">Kategori</dt>
                <dd className="m-0 min-w-0 text-[11px] font-semibold leading-[1.7] text-[#fffffa] [overflow-wrap:anywhere]">
                  {transaction.type === "TRANSFER"
                    ? "Tidak berlaku"
                    : categoryName}
                </dd>
              </div>
              <div  className="grid grid-cols-[minmax(105px,0.75fr)_minmax(0,1.25fr)] gap-[14px] border-b border-[#293440] py-[14px] first:pt-0 last:border-b-0 last:pb-0 max-[600px]:grid-cols-[minmax(85px,0.7fr)_minmax(0,1.3fr)] max-[600px]:gap-[10px]">
                <dt className="text-[11px] text-[#b2c5d6]">Deskripsi</dt>
                <dd className="m-0 min-w-0 text-[11px] font-semibold leading-[1.7] text-[#fffffa] [overflow-wrap:anywhere]">{transaction.description || "Tidak ada deskripsi"}</dd>
              </div>
              <div  className="grid grid-cols-[minmax(105px,0.75fr)_minmax(0,1.25fr)] gap-[14px] border-b border-[#293440] py-[14px] first:pt-0 last:border-b-0 last:pb-0 max-[600px]:grid-cols-[minmax(85px,0.7fr)_minmax(0,1.3fr)] max-[600px]:gap-[10px]">
                <dt className="text-[11px] text-[#b2c5d6]">Sumber</dt>
                <dd className="m-0 min-w-0 text-[11px] font-semibold leading-[1.7] text-[#fffffa] [overflow-wrap:anywhere]">{getSourceLabel(transaction.source)}</dd>
              </div>
              <div  className="grid grid-cols-[minmax(105px,0.75fr)_minmax(0,1.25fr)] gap-[14px] border-b border-[#293440] py-[14px] first:pt-0 last:border-b-0 last:pb-0 max-[600px]:grid-cols-[minmax(85px,0.7fr)_minmax(0,1.3fr)] max-[600px]:gap-[10px]">
                <dt className="text-[11px] text-[#b2c5d6]">Status</dt>
                <dd className="m-0 min-w-0 text-[11px] font-semibold leading-[1.7] text-[#fffffa] [overflow-wrap:anywhere]">{isActive ? "Aktif" : "Dibatalkan"}</dd>
              </div>
            </dl>
          )}

          {isActive && transaction.type === "TRANSFER" && (
            <div
              className="mt-4 rounded-[9px] border border-[#293440] bg-[#11161d] px-[14px] py-3 text-[11px] leading-[1.7] text-[#b2c5d6]"
              role="note"
            >
              <h4 className="mb-1 mt-0 text-[11px] font-bold text-[#baff29]">Transfer terlindungi</h4>
              <p className="m-0">
                Transfer terdiri dari dua catatan yang saling terhubung. Edit
                dan void transfer dinonaktifkan agar kedua sisi tidak berbeda.
              </p>
            </div>
          )}
        </section>
      </div>

      {confirmVoid && isActive && transaction.type !== "TRANSFER" && (
        <div
          ref={modalRef}
          className="fixed inset-0 z-[100] grid place-items-center bg-[rgb(0_10_20_/_72%)] p-5 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !voiding) {
              setConfirmVoid(false);
            }
          }}
        >
          <section
            data-dashboard-dialog-entrance
            className="w-full max-w-[440px] rounded-2xl border border-[#34404d] bg-[#11161d] p-[25px] text-[#fffffa] shadow-[0_24px_70px_rgba(0,0,0,0.55)] max-[600px]:p-5"
            role="dialog"
            aria-modal="true"
            aria-labelledby="void-transaction-title"
          >
            <div className="grid size-[38px] place-items-center rounded-full bg-[#663a48] text-xl font-extrabold text-[#ffd4dc]">!</div>
            <h3 className="mt-4 mb-[9px] text-[17px] font-semibold text-[#fffffa]" id="void-transaction-title">Batalkan transaksi ini?</h3>
            <p className="m-0 text-xs leading-[1.8] text-[#b2c5d6]">
              Transaksi senilai{" "}
              <strong className="text-[#fffffa]">
                <AnimatedNumberValue
                  value={Number(transaction.amount)}
                  format={(value) => formatCurrency(value)}
                />
              </strong>{" "}
              akan
              ditandai dibatalkan dan tetap tersimpan di riwayat. Tindakan ini
              tidak dapat dibatalkan.
            </p>
            <div className="mt-[23px] flex flex-wrap justify-end gap-[9px] max-[600px]:flex-col-reverse">
              <button
                className="inline-flex min-h-10 items-center justify-center rounded-lg border border-[#66829b]/60 bg-[#11161d] px-[14px] text-[11px] font-bold text-[#d2dfeb] transition hover:border-[#baff29]/50 hover:bg-[#0b3b60] disabled:cursor-wait disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-[#baff29] max-[600px]:w-full"
                type="button"
                disabled={voiding}
                onClick={() => setConfirmVoid(false)}
              >
                Batal
              </button>
              <button
                className="inline-flex min-h-10 items-center justify-center rounded-lg border border-[#df7a83]/50 bg-[#663a48] px-[14px] text-[11px] font-bold text-[#ffe4e7] transition hover:bg-[#784451] disabled:cursor-wait disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-[#baff29] max-[600px]:w-full"
                type="button"
                disabled={voiding}
                onClick={() => void handleVoid()}
              >
                {voiding ? "Memproses…" : "Ya, batalkan"}
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
