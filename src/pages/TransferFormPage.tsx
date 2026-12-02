import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useGSAP } from "@gsap/react";
import { Link, useNavigate } from "react-router-dom";
import gsap from "gsap";
import {
  ArrowDownUp,
  ArrowLeft,
  ArrowLeftRight,
  CheckCircle2,
  Wallet,
} from "lucide-react";

import { CustomSelect } from "../components/ui/CustomSelect";
import { DateTimePicker } from "../components/ui/DateTimePicker";
import { AnimatedNumberValue } from "../components/ui/AnimatedNumberValue";
import { ApiRequestError, apiClient } from "../lib/api-client";

gsap.registerPlugin(useGSAP);

interface Account {
  id: string;
  name: string;
  type: string;
  currency: string;
  isActive: boolean;
}

interface AccountBalanceResponse {
  accountId: string;
  balance: string;
  currency: string;
}

interface TransactionResponse {
  id: string;
  accountId: string;
  amount: string;
  currency: string;
  description: string | null;
  transactionDate: string;
  type: string;
  transferGroupId: string | null;
}

interface TransferResponse {
  transferGroupId: string;
  transactions: TransactionResponse[];
}

interface TransferFormValues {
  sourceAccountId: string;
  destinationAccountId: string;
  amount: string;
  transactionDate: string;
  description: string;
}

const MAX_TRANSFER_AMOUNT = 999999999999999.875;
const TRANSFER_AMOUNT_PATTERN = /^\d+(\.\d{1,4})?$/;
const JAKARTA_TIME_ZONE = "Asia/Jakarta";

function getJakartaDateTimeValue(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: JAKARTA_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );

  return `${values.year}-${values.month}-${values.day}T${values.hour}:${values.minute}`;
}

function isValidJakartaDateTime(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
    return false;
  }

  const [datePart, timePart] = value.split("T");
  const [year, month, day] = (datePart ?? "").split("-").map(Number);
  const [hour, minute] = (timePart ?? "").split(":").map(Number);

  if (
    !year ||
    !month ||
    !day ||
    hour === undefined ||
    minute === undefined ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return false;
  }

  const calendarDate = new Date(Date.UTC(year, month - 1, day));

  return (
    calendarDate.getUTCFullYear() === year &&
    calendarDate.getUTCMonth() === month - 1 &&
    calendarDate.getUTCDate() === day
  );
}

function toJakartaIsoDateTime(value: string): string {
  if (!isValidJakartaDateTime(value)) {
    throw new Error("Tanggal dan waktu transfer tidak valid.");
  }

  return `${value}:00+07:00`;
}

function toAmountUnits(value: string | number): bigint | null {
  const normalized = String(value).trim();

  if (!/^-?\d+(\.\d{1,4})?$/.test(normalized)) {
    return null;
  }

  const isNegative = normalized.startsWith("-");
  const unsignedValue = isNegative ? normalized.slice(1) : normalized;
  const [wholePart, fractionPart = ""] = unsignedValue.split(".");
  const units =
    BigInt(wholePart || "0") * 10000n +
    BigInt((fractionPart + "0000").slice(0, 4));

  return isNegative ? -units : units;
}

function formatCurrency(value: string | number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 2,
  }).format(Number(value) || 0);
}

function formatDateTime(value: string): string {
  const date = isValidJakartaDateTime(value)
    ? new Date(toJakartaIsoDateTime(value))
    : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: JAKARTA_TIME_ZONE,
  }).format(date);
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 0) {
      return "Backend tidak dapat dijangkau. Pastikan server API sedang berjalan.";
    }

    if (error.status === 400 || error.status === 422) {
      return `Data transfer tidak valid: ${error.message}`;
    }

    if (error.status === 401) {
      return "Sesi Anda telah berakhir. Silakan masuk kembali.";
    }

    if (error.status === 403) {
      return "Anda tidak memiliki izin untuk menggunakan salah satu rekening tersebut.";
    }

    if (error.status === 404) {
      return "Rekening sumber atau tujuan tidak ditemukan. Segarkan halaman dan coba kembali.";
    }

    if (error.status === 409) {
      return "Transfer tidak dapat diproses karena kondisi rekening berubah. Periksa kembali rekening Anda.";
    }

    return error.message || "Transfer belum berhasil diproses.";
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "Terjadi kesalahan yang tidak diketahui. Silakan coba kembali.";
}

export function TransferFormPage() {
  const navigate = useNavigate();

  const pageRef = useRef<HTMLElement | null>(null);
  const successCardRef = useRef<HTMLElement | null>(null);
  const hasPlayedEntranceRef = useRef(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [isLoadingAccounts, setIsLoadingAccounts] = useState(true);
  const [accountsError, setAccountsError] = useState("");
  const [sourceBalance, setSourceBalance] = useState<string | null>(null);
  const [isLoadingSourceBalance, setIsLoadingSourceBalance] = useState(false);
  const [sourceBalanceError, setSourceBalanceError] = useState("");
  const [sourceBalanceReloadKey, setSourceBalanceReloadKey] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [isTransferOutcomeUncertain, setIsTransferOutcomeUncertain] =
    useState(false);
  const [transferResult, setTransferResult] = useState<TransferResponse | null>(
    null,
  );

  useGSAP(
    () => {
      if (
        isLoadingAccounts ||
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
    { scope: pageRef, dependencies: [isLoadingAccounts] },
  );

  useGSAP(
    () => {
      const successCard = successCardRef.current;

      if (
        !transferResult ||
        !successCard ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        return;
      }

      gsap.fromTo(
        successCard,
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
    { scope: pageRef, dependencies: [Boolean(transferResult)] },
  );

  const [form, setForm] = useState<TransferFormValues>({
    sourceAccountId: "",
    destinationAccountId: "",
    amount: "",
    transactionDate: getJakartaDateTimeValue(),
    description: "",
  });

  const loadAccounts = useCallback(async () => {
    setIsLoadingAccounts(true);
    setAccountsError("");

    try {
      const response = await apiClient.get<Account[]>("accounts");
      const activeAccounts = response.filter(
        (account) => account.isActive && account.currency === "IDR",
      );

      setAccounts(activeAccounts);
      setForm((current) => {
        const sourceStillAvailable = activeAccounts.some(
          (account) => account.id === current.sourceAccountId,
        );
        const destinationStillAvailable = activeAccounts.some(
          (account) => account.id === current.destinationAccountId,
        );
        const sourceAccountId = sourceStillAvailable
          ? current.sourceAccountId
          : (activeAccounts[0]?.id ?? "");
        const destinationAccountId = destinationStillAvailable
          ? current.destinationAccountId
          : (activeAccounts.find((account) => account.id !== sourceAccountId)
              ?.id ?? "");

        return {
          ...current,
          sourceAccountId,
          destinationAccountId,
        };
      });
    } catch (error) {
      setAccountsError(getErrorMessage(error));
      setAccounts([]);
    } finally {
      setIsLoadingAccounts(false);
    }
  }, []);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  const sourceAccount = useMemo(
    () => accounts.find((account) => account.id === form.sourceAccountId),
    [accounts, form.sourceAccountId],
  );

  const destinationAccount = useMemo(
    () => accounts.find((account) => account.id === form.destinationAccountId),
    [accounts, form.destinationAccountId],
  );

  useEffect(() => {
    if (!sourceAccount?.id || !sourceAccount.isActive) {
      setSourceBalance(null);
      setSourceBalanceError("");
      setIsLoadingSourceBalance(false);
      return;
    }

    const sourceAccountId = sourceAccount.id;

    let cancelled = false;

    async function loadBalance() {
      setIsLoadingSourceBalance(true);
      setSourceBalance(null);
      setSourceBalanceError("");

      try {
        const result = await apiClient.get<AccountBalanceResponse>(
          `accounts/${encodeURIComponent(sourceAccountId)}/balance`,
        );

        if (cancelled) return;

        if (
          result.accountId !== sourceAccountId ||
          result.currency !== "IDR" ||
          !Number.isFinite(Number(result.balance))
        ) {
          throw new Error("Saldo rekening sumber tidak dapat diverifikasi.");
        }

        setSourceBalance(result.balance);
      } catch (error) {
        if (!cancelled) {
          setSourceBalanceError(getErrorMessage(error));
          setSourceBalance(null);
        }
      } finally {
        if (!cancelled) setIsLoadingSourceBalance(false);
      }
    }

    void loadBalance();

    return () => {
      cancelled = true;
    };
  }, [sourceAccount?.id, sourceAccount?.isActive, sourceBalanceReloadKey]);

  const availableBalanceUnits =
    sourceBalance === null ? null : toAmountUnits(sourceBalance);
  const hasAvailableBalance =
    availableBalanceUnits !== null && availableBalanceUnits > 0n;

  const amount = Number(form.amount);
  const isAmountValid =
    form.amount.trim() !== "" &&
    TRANSFER_AMOUNT_PATTERN.test(form.amount.trim()) &&
    Number.isFinite(amount) &&
    amount > 0 &&
    amount <= MAX_TRANSFER_AMOUNT;
  const amountUnits = isAmountValid ? toAmountUnits(form.amount.trim()) : null;

  const sameAccount =
    Boolean(form.sourceAccountId) &&
    form.sourceAccountId === form.destinationAccountId;

  const isDateValid = isValidJakartaDateTime(form.transactionDate);

  const canSubmit =
    !isLoadingAccounts &&
    !isSubmitting &&
    !isTransferOutcomeUncertain &&
    accounts.length >= 2 &&
    Boolean(sourceAccount?.isActive && sourceAccount.currency === "IDR") &&
    Boolean(
      destinationAccount?.isActive && destinationAccount.currency === "IDR",
    ) &&
    !sameAccount &&
    !isLoadingSourceBalance &&
    !sourceBalanceError &&
    hasAvailableBalance &&
    isAmountValid &&
    amountUnits !== null &&
    availableBalanceUnits !== null &&
    amountUnits <= availableBalanceUnits &&
    isDateValid;

  function updateField<K extends keyof TransferFormValues>(
    field: K,
    value: TransferFormValues[K],
  ) {
    setForm((current) => ({ ...current, [field]: value }));
    setSubmitError("");
    setTransferResult(null);
  }

  function swapAccounts() {
    setForm((current) => ({
      ...current,
      sourceAccountId: current.destinationAccountId,
      destinationAccountId: current.sourceAccountId,
    }));
    setSubmitError("");
    setTransferResult(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSubmitting) return;

    setSubmitError("");
    setTransferResult(null);

    if (!sourceAccount || !destinationAccount) {
      setSubmitError("Pilih rekening sumber dan rekening tujuan yang aktif.");
      return;
    }

    if (sameAccount) {
      setSubmitError("Rekening sumber dan tujuan harus berbeda.");
      return;
    }

    if (
      isLoadingSourceBalance ||
      sourceBalance === null ||
      sourceBalanceError
    ) {
      setSubmitError(
        "Saldo rekening sumber belum dapat diverifikasi. Muat ulang saldo sebelum melakukan transfer.",
      );
      return;
    }

    const verifiedAvailableBalance = toAmountUnits(sourceBalance);

    if (verifiedAvailableBalance === null || verifiedAvailableBalance <= 0n) {
      setSubmitError(
        "Saldo rekening sumber Rp0 atau negatif. Rekening ini tidak dapat digunakan untuk transfer.",
      );
      return;
    }

    if (!isAmountValid) {
      setSubmitError(
        "Nominal harus lebih besar dari 0, tidak melebihi batas maksimum, dan maksimal 4 angka desimal.",
      );
      return;
    }

    const requestedAmountUnits = toAmountUnits(form.amount.trim());

    if (
      requestedAmountUnits === null ||
      requestedAmountUnits > verifiedAvailableBalance
    ) {
      setSubmitError(
        `Nominal transfer melebihi saldo tersedia (${formatCurrency(sourceBalance)}). Kurangi nominal transfer.`,
      );
      return;
    }

    if (!isDateValid) {
      setSubmitError("Tanggal dan waktu transfer tidak valid.");
      return;
    }

    if (form.description.length > 500) {
      setSubmitError("Deskripsi maksimal 500 karakter.");
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await apiClient.post<TransferResponse>(
        "transactions/transfer",
        {
          sourceAccountId: sourceAccount.id,
          destinationAccountId: destinationAccount.id,
          amount,
          transactionDate: toJakartaIsoDateTime(form.transactionDate),
          ...(form.description.trim()
            ? { description: form.description.trim() }
            : {}),
        },
      );

      if (
        !response ||
        typeof response.transferGroupId !== "string" ||
        !Array.isArray(response.transactions) ||
        response.transactions.length !== 2
      ) {
        setIsTransferOutcomeUncertain(true);
        setSubmitError(
          "Permintaan transfer mendapat respons yang tidak lengkap. Jangan kirim ulang dulu karena transfer mungkin sudah diproses. Periksa daftar transaksi untuk memastikan hasilnya.",
        );
        return;
      }

      setTransferResult(response);
    } catch (error) {
      if (
        error instanceof TypeError ||
        (error instanceof ApiRequestError &&
          (error.status === 0 || error.status >= 500))
      ) {
        setIsTransferOutcomeUncertain(true);
        setSubmitError(
          "Koneksi atau server terputus saat memproses transfer. Hasil transaksi belum dapat dipastikan. Jangan kirim ulang dulu; periksa daftar transaksi untuk menghindari transfer ganda.",
        );
      } else {
        setSubmitError(getErrorMessage(error));
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  if (transferResult) {
    return (
      <section ref={pageRef} className="min-h-full grid w-full min-w-0 gap-[9px] bg-[#080a0e] text-[#fffffa]">
        <section ref={successCardRef}  className="mx-auto grid w-full max-w-[640px] gap-[13px] rounded-[15px] border border-[#293440] bg-[#11161d] p-7 text-center shadow-none max-[650px]:rounded-xl max-[650px]:p-4" aria-live="polite">
          <div className="mx-auto mb-[3px] grid h-[58px] w-[58px] place-items-center rounded-full border border-[rgb(186_255_41_/_25%)] bg-[rgb(186_255_41_/_9%)] text-[#baff29]">
            <CheckCircle2 size={32} aria-hidden="true" />
          </div>

          <span className="text-[10px] font-bold tracking-[1.1px] text-[#baff29]">TRANSFER BERHASIL</span>
          <h2 className="m-0 text-[22px] font-semibold tracking-[-0.6px] text-[#fffffa]">Dana berhasil dipindahkan</h2>

          <div className="my-2 grid rounded-[10px] border border-[#293440] bg-[#11161d] px-[14px] py-[10px] text-left">
            <div className="flex items-start justify-between gap-[15px] border-b border-[#293440] py-[10px] text-[10px] leading-[1.6] last:border-b-0">
              <span className="shrink-0 text-[#b2c5d6]">Nominal transfer</span>
              <AnimatedNumberValue className="max-w-[65%] text-right font-semibold text-[#fffffa] [overflow-wrap:anywhere]" value={amount} format={(value) => formatCurrency(value)} />
            </div>
            <div className="flex items-start justify-between gap-[15px] border-b border-[#293440] py-[10px] text-[10px] leading-[1.6] last:border-b-0">
              <span className="shrink-0 text-[#b2c5d6]">Dari rekening</span>
              <strong className="max-w-[65%] text-right font-semibold text-[#fffffa] [overflow-wrap:anywhere]">{sourceAccount?.name ?? "Rekening sumber"}</strong>
            </div>
            <div className="flex items-start justify-between gap-[15px] border-b border-[#293440] py-[10px] text-[10px] leading-[1.6] last:border-b-0">
              <span className="shrink-0 text-[#b2c5d6]">Ke rekening</span>
              <strong className="max-w-[65%] text-right font-semibold text-[#fffffa] [overflow-wrap:anywhere]">{destinationAccount?.name ?? "Rekening tujuan"}</strong>
            </div>
            <div className="flex items-start justify-between gap-[15px] border-b border-[#293440] py-[10px] text-[10px] leading-[1.6] last:border-b-0">
              <span className="shrink-0 text-[#b2c5d6]">Tanggal transfer</span>
              <strong className="max-w-[65%] text-right font-semibold text-[#fffffa] [overflow-wrap:anywhere]">{formatDateTime(form.transactionDate)}</strong>
            </div>
            <div className="flex items-start justify-between gap-[15px] border-b border-[#293440] py-[10px] text-[10px] leading-[1.6] last:border-b-0">
              <span className="shrink-0 text-[#b2c5d6]">ID grup transfer</span>
              <code className="max-w-[65%] text-right font-mono text-[9px] text-[#d3dee7] [overflow-wrap:anywhere]">{transferResult.transferGroupId}</code>
            </div>
            <div className="flex items-start justify-between gap-[15px] border-b border-[#293440] py-[10px] text-[10px] leading-[1.6] last:border-b-0">
              <span className="shrink-0 text-[#b2c5d6]">Catatan transaksi</span>
              <strong className="max-w-[65%] text-right font-semibold text-[#fffffa] [overflow-wrap:anywhere]">{transferResult.transactions.length} transaksi</strong>
            </div>
          </div>

          <div className="mt-[3px] flex flex-wrap justify-center gap-[9px]">
            <button
              type="button"
              className="inline-flex min-h-10 items-center justify-center gap-[7px] rounded-[9px] border border-[#baff29] bg-[#baff29] px-[14px] text-[11px] font-semibold leading-none text-[#002a54] transition-colors hover:border-[#d0ff68] hover:bg-[#d0ff68] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
              onClick={() => navigate("/transactions", { replace: true })}
            >
              Lihat transaksi
            </button>
            <button
              type="button"
              className="inline-flex min-h-10 items-center justify-center gap-[7px] rounded-[9px] border border-[#293440] bg-[#0b1016] px-[14px] text-[11px] font-semibold leading-none text-[#d3dee7] transition-colors hover:border-[#66829b] hover:bg-[#1d2732] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
              onClick={() => {
                setForm((current) => ({
                  ...current,
                  amount: "",
                  description: "",
                  transactionDate: getJakartaDateTimeValue(),
                }));
                setTransferResult(null);
                setSubmitError("");
                setSourceBalanceReloadKey((current) => current + 1);
              }}
            >
              Transfer lagi
            </button>
          </div>
        </section>
      </section>
    );
  }

  return (
    <section ref={pageRef} className="min-h-full grid w-full min-w-0 gap-[9px] bg-[#080a0e] text-[#fffffa]">
      <Link
        
        to="/transactions"
        className="grid h-10 w-10 place-items-center rounded-full border border-[#293440] bg-[#11161d] text-[#baff29] transition-colors hover:border-[#536579] hover:bg-[#1d2732] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
        aria-label="Kembali ke daftar transaksi"
        title="Kembali ke daftar transaksi"
      >
        <ArrowLeft size={20} aria-hidden="true" />
      </Link>

      <div className="grid grid-cols-[minmax(0,1.45fr)_minmax(280px,0.85fr)] items-start gap-[18px] max-[900px]:grid-cols-1 max-[650px]:gap-[14px]">
        <form data-dashboard-entrance className="grid min-w-0 gap-[18px] rounded-[15px] border border-[#293440] bg-[#11161d] p-[22px] shadow-none max-[650px]:gap-[15px] max-[650px]:rounded-xl max-[650px]:p-4" onSubmit={handleSubmit} noValidate>
          <div  className="flex items-start justify-between gap-[14px] border-b border-[#293440] pb-[15px]">
            <div>
              <h3 className="m-0 text-[15px] font-semibold tracking-[-0.25px] text-[#fffffa] max-[650px]:text-[13px]">Detail transfer</h3>
              <p className="mt-[6px] mb-0 text-[11px] leading-[1.65] text-[#b2c5d6] max-[650px]:text-[10px]">Lengkapi informasi pemindahan dana berikut.</p>
            </div>
            <span className="rounded-[7px] border border-[#3b4a32] bg-[#1a2114] px-[9px] py-[6px] text-[10px] font-extrabold text-[#baff29]">IDR</span>
          </div>

          {accountsError && (
            <div  className="flex flex-col items-start gap-[5px] rounded-[9px] border border-[#6b3438] bg-[#2b171a] p-[11px_12px] text-[10px] leading-[1.65] text-[#ffb4b4] [overflow-wrap:anywhere]" role="alert">
              <p className="m-0">{accountsError}</p>
              <button
                className="border-0 bg-transparent p-0 text-left text-[10px] font-semibold text-[#ffb4b4] underline focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
                type="button"
                onClick={() => void loadAccounts()}
                disabled={isLoadingAccounts}
              >
                {isLoadingAccounts ? "Memuat…" : "Coba lagi"}
              </button>
            </div>
          )}

          {submitError && (
            <div  className="flex flex-col items-start gap-[5px] rounded-[9px] border border-[#6b3438] bg-[#2b171a] p-[11px_12px] text-[10px] leading-[1.65] text-[#ffb4b4] [overflow-wrap:anywhere]" role="alert">
              <p className="m-0">{submitError}</p>
              {isTransferOutcomeUncertain && (
                <button className="border-0 bg-transparent p-0 text-left text-[10px] font-semibold text-[#ffb4b4] underline" type="button" onClick={() => navigate("/transactions")}>
                  Periksa daftar transaksi
                </button>
              )}
            </div>
          )}

          {isLoadingAccounts ? (
            <div  className="flex min-h-[180px] items-center justify-center gap-[10px] text-[11px] text-[#b2c5d6]" role="status">
              <span className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-[#293440] border-t-[#baff29] motion-reduce:animate-none" />
              <span>Memuat rekening aktif...</span>
            </div>
          ) : accounts.length < 2 ? (
            <div  className="flex flex-col items-center gap-[11px] py-6 px-[10px] text-center text-[#baff29]">
              <Wallet size={28} aria-hidden="true" />
              <strong className="text-[13px] font-semibold text-[#fffffa]">Belum cukup rekening untuk transfer</strong>
              <p className="mb-[5px] mt-0 max-w-[360px] text-[10px] leading-[1.75] text-[#b2c5d6]">
                Kamu membutuhkan setidaknya dua rekening aktif dengan mata uang
                IDR untuk melakukan transfer.
              </p>
              <Link to="/accounts" className="inline-flex min-h-10 items-center justify-center gap-[7px] rounded-[9px] border border-[#293440] bg-[#0b1016] px-[14px] text-[11px] font-semibold text-[#d3dee7] no-underline transition-colors hover:border-[#66829b] hover:bg-[#1d2732] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2">
                Buka rekening
              </Link>
            </div>
          ) : (
            <>
              <div  className="grid grid-cols-[minmax(0,1fr)_38px_minmax(0,1fr)] items-end gap-[10px] max-[650px]:grid-cols-1">
                <CustomSelect
                    id="sourceAccountId"
                    label="Dari rekening"
                    value={form.sourceAccountId}
                    onChange={(value) => updateField("sourceAccountId", value)}
                    placeholder="Pilih rekening sumber"
                    required
                    options={accounts.map((account) => ({
                      value: account.id,
                      label: account.name,
                      description: `${account.type} · ${account.currency}`,
                    }))}
                  />

                <button
                  type="button"
                  className="mb-[1px] grid h-[38px] w-[38px] place-items-center rounded-[10px] border border-[#293440] bg-[#0b1016] text-[#baff29] transition-[transform,background,border-color] hover:border-[#66829b] hover:bg-[#1d2732] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2 max-[650px]:justify-self-center max-[650px]:rotate-90 max-[650px]:hover:rotate-[270deg]"
                  onClick={swapAccounts}
                  aria-label="Tukar rekening sumber dan tujuan"
                  title="Tukar rekening"
                >
                  <ArrowDownUp size={18} aria-hidden="true" />
                </button>

                <CustomSelect
                    id="destinationAccountId"
                    label="Ke rekening"
                    value={form.destinationAccountId}
                    onChange={(value) =>
                      updateField("destinationAccountId", value)
                    }
                    placeholder="Pilih rekening tujuan"
                    required
                    options={accounts.map((account) => ({
                      value: account.id,
                      label: account.name,
                      description: `${account.type} · ${account.currency}`,
                    }))}
                  />
              </div>

              {/* Informasi saldo dipindahkan ke bawah baris dropdown agar
                  kedua field rekening selalu sejajar. */}
              <div
                className="text-[11px] leading-[1.5] text-[#b2c5d6]"
                aria-live="polite"
              >
                {sourceAccount ? (
                  isLoadingSourceBalance ? (
                    <small>Memuat saldo tersedia...</small>
                  ) : sourceBalanceError ? (
                    <small>{sourceBalanceError}</small>
                  ) : sourceBalance !== null ? (
                    <small>
                      Saldo tersedia: {formatCurrency(sourceBalance)}
                    </small>
                  ) : (
                    <small>Saldo tersedia belum diketahui.</small>
                  )
                ) : (
                  <small>
                    Pilih rekening sumber untuk melihat saldo tersedia.
                  </small>
                )}
              </div>

              {sameAccount && (
                <p className="m-0 text-[10px] leading-[1.6] text-[#ff9292]" role="alert">
                  Pilih dua rekening yang berbeda.
                </p>
              )}

              {availableBalanceUnits !== null &&
                availableBalanceUnits <= 0n && (
                  <div
                    className="rounded-[9px] border border-[#6b3438] bg-[#2b171a] p-[11px_12px] text-[10px] leading-[1.65] text-[#ffb4b4]"
                    role="alert"
                  >
                    Saldo rekening sumber tidak tersedia (Rp0 atau negatif).
                    Pilih rekening lain yang memiliki saldo tersedia.
                  </div>
                )}

              {isAmountValid &&
                amountUnits !== null &&
                availableBalanceUnits !== null &&
                amountUnits > availableBalanceUnits && (
                  <p className="m-0 text-[10px] leading-[1.6] text-[#ff9292]" role="alert">
                    Nominal transfer melebihi saldo tersedia sebesar{" "}
                    {formatCurrency(sourceBalance ?? "0")}.
                  </p>
                )}

              {sourceBalanceError && (
                <div
                  className="flex flex-col items-start gap-[5px] rounded-[9px] border border-[#6b3438] bg-[#2b171a] p-[11px_12px] text-[10px] leading-[1.65] text-[#ffb4b4] [overflow-wrap:anywhere]"
                  role="alert"
                >
                  <p className="m-0">{sourceBalanceError}</p>
                  <button
                    className="border-0 bg-transparent p-0 text-left text-[10px] font-semibold text-[#ffb4b4] underline"
                    type="button"
                    onClick={() =>
                      setSourceBalanceReloadKey((current) => current + 1)
                    }
                  >
                    Muat ulang saldo dengan memilih ulang rekening sumber
                  </button>
                </div>
              )}

              <div  className="grid min-w-0 gap-[7px]">
                <label className="text-[11px] font-medium text-[#d2dfeb]" htmlFor="transferAmount">Nominal transfer</label>
                <div className="flex min-w-0 items-center gap-[10px] rounded-[9px] border border-[#293440] bg-[#080a0e] px-[11px]">
                  <span className="text-[17px] font-semibold text-[#b2c5d6]">Rp</span>
                  <input
                    className="h-[41px] w-full min-w-0 border-0 bg-transparent text-[13px] text-[#fffffa] outline-none placeholder:text-[#66829b] focus-visible:outline-2 focus-visible:outline-[#baff29] [color-scheme:dark]"
                    id="transferAmount"
                    type="number"
                    inputMode="decimal"
                    min="0.0001"
                    max={MAX_TRANSFER_AMOUNT}
                    step="0.0001"
                    placeholder="0"
                    value={form.amount}
                    onChange={(event) =>
                      updateField("amount", event.target.value)
                    }
                    required
                  />
                </div>
                {form.amount && !isAmountValid && (
                  <p className="m-0 text-[10px] leading-[1.6] text-[#ff9292]">
                    Masukkan nominal positif, maksimal 4 angka desimal, dan
                    tidak melebihi batas nominal backend.
                  </p>
                )}
              </div>

              <div  className="grid min-w-0 gap-[7px]">
                <label className="text-[11px] font-medium text-[#d2dfeb]" htmlFor="transferDate">Tanggal dan waktu</label>
                <DateTimePicker
                  id="transferDate"
                  type="datetime-local"
                  ariaLabel="Tanggal dan waktu transfer"
                  placeholder="Pilih tanggal dan waktu"
                  value={form.transactionDate}
                  onChange={(value) => updateField("transactionDate", value)}
                  required
                  className="w-full"
                />
                {!isDateValid && form.transactionDate && (
                  <small className="text-[10px] text-[#ff9292]">
                    Masukkan tanggal dan waktu yang valid.
                  </small>
                )}
                <small className="text-[10px] leading-[1.65] text-[#91a0ad]">Zona waktu: Asia/Jakarta (UTC+07:00).</small>
              </div>

              <div  className="grid min-w-0 gap-[7px]">
                <label className="text-[11px] font-medium text-[#d2dfeb]" htmlFor="transferDescription">
                  Deskripsi <span>(opsional)</span>
                </label>
                <textarea
                  className="w-full min-w-0 resize-y rounded-[9px] border border-[#293440] bg-[#080a0e] px-[11px] py-[10px] text-[11px] leading-[1.65] text-[#fffffa] outline-none placeholder:text-[#91a0ad] transition-[border-color,box-shadow] focus:border-[#baff29] focus:ring-[3px] focus:ring-[rgb(186_255_41_/_10%)]"
                  id="transferDescription"
                  rows={3}
                  maxLength={500}
                  placeholder="Contoh: Memindahkan dana ke tabungan"
                  value={form.description}
                  onChange={(event) =>
                    updateField("description", event.target.value)
                  }
                />
                <small className="text-[10px] text-[#91a0ad]">{form.description.length}/500 karakter</small>
              </div>

              <div  className="flex items-center justify-end gap-[10px] border-t border-[#293440] pt-[14px] max-[650px]:flex-col-reverse max-[650px]:items-stretch max-[650px]:gap-[7px]">
                <Link to="/transactions" className="inline-flex min-h-10 items-center justify-center px-[13px] text-[11px] font-medium text-[#b2c5d6] no-underline transition-colors hover:text-[#fffffa] max-[650px]:w-full">
                  Batal
                </Link>
                <button
                  type="submit"
                  className="inline-flex min-h-10 items-center justify-center gap-[7px] rounded-[9px] border border-[#baff29] bg-[#baff29] px-[14px] text-[11px] font-semibold leading-none text-[#002a54] transition-colors hover:border-[#d0ff68] hover:bg-[#d0ff68] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2 max-[650px]:w-full"
                  disabled={!canSubmit}
                >
                  {isSubmitting ? (
                    <>
                      <span className="h-[14px] w-[14px] shrink-0 animate-spin rounded-full border-2 border-[rgb(0_42_84_/_35%)] border-t-[#002a54] motion-reduce:animate-none" />
                      Memproses transfer...
                    </>
                  ) : (
                    <>
                      <ArrowLeftRight size={16} aria-hidden="true" />
                      Transfer sekarang
                    </>
                  )}
                </button>
              </div>
            </>
          )}
        </form>

        <aside data-dashboard-entrance className="sticky top-5 grid gap-[13px] rounded-[14px] border border-[#293440] bg-[#11161d] p-5 shadow-none max-[900px]:static">
          <div className="grid h-9 w-9 place-items-center rounded-[9px] border border-[rgb(186_255_41_/_20%)] bg-[rgb(186_255_41_/_9%)] text-[#baff29]" aria-hidden="true">
            <Wallet size={20} />
          </div>
          <h3 className="m-0 text-[14px] font-semibold text-[#fffffa]">Ringkasan transfer</h3>
          <p className="mt-[-7px] mb-[1px] text-[11px] leading-[1.65] text-[#b2c5d6]">Periksa kembali detail berikut sebelum melanjutkan.</p>

          <div className="grid gap-0 rounded-[10px] border border-[#293440] bg-[#11161d] px-3 py-[14px] max-[900px]:grid-cols-2 max-[900px]:items-center max-[900px]:gap-[10px] max-[650px]:grid-cols-1">
            <div className="flex min-w-0 items-center gap-[9px]">
              <span className="h-[9px] w-[9px] shrink-0 rounded-full bg-[#a5b8ff]" />
              <div className="grid min-w-0 gap-1">
                <small className="text-[9px] font-semibold tracking-[0.8px] text-[#91a0ad]">DARI</small>
                <strong className="text-[11px] font-semibold text-[#d3dee7] [overflow-wrap:anywhere]">
                  {sourceAccount?.name || "Pilih rekening sumber"}
                </strong>
              </div>
            </div>
            <div className="my-[6px] ml-1 h-5 border-l border-dashed border-[#66829b] max-[900px]:hidden" aria-hidden="true" />
            <div className="flex min-w-0 items-center gap-[9px]">
              <span className="h-[9px] w-[9px] shrink-0 rounded-full bg-[#baff29]" />
              <div className="grid min-w-0 gap-1">
                <small className="text-[9px] font-semibold tracking-[0.8px] text-[#91a0ad]">KE</small>
                <strong className="text-[11px] font-semibold text-[#d3dee7] [overflow-wrap:anywhere]">
                  {destinationAccount?.name || "Pilih rekening tujuan"}
                </strong>
              </div>
            </div>
          </div>

          <div className="grid gap-[7px] border-b border-[#293440] py-3">
            <span className="text-[10px] text-[#b2c5d6]">Total yang dipindahkan</span>
            <strong className="text-[clamp(21px,2.2vw,27px)] font-semibold tracking-[-0.8px] text-[#baff29] [overflow-wrap:anywhere]">
              <AnimatedNumberValue value={isAmountValid ? amount : 0} format={(value) => formatCurrency(value)} />
            </strong>
          </div>

          <div className="flex items-start justify-between gap-[10px] text-[10px]">
            <span className="text-[#b2c5d6]">Mata uang</span>
            <strong className="text-right font-semibold text-[#d3dee7]">IDR</strong>
          </div>
          <div className="flex items-start justify-between gap-[10px] text-[10px]">
            <span className="text-[#b2c5d6]">Biaya transfer</span>
            <strong className="text-right font-semibold text-[#d3dee7]">Belum ditetapkan</strong>
          </div>
        </aside>
      </div>
    </section>
  );
}
