import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useGSAP } from "@gsap/react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, RefreshCw, Wallet } from "lucide-react";
import gsap from "gsap";
import { ApiRequestError, apiClient } from "../lib/api-client";
import { AnimatedNumberValue } from "../components/ui/AnimatedNumberValue";

gsap.registerPlugin(useGSAP);

type AccountType = "CASH" | "BANK" | "E_WALLET" | "CREDIT_CARD" | "OTHER";
type TransactionType = "INCOME" | "EXPENSE" | "TRANSFER";
type TransactionStatus = "ACTIVE" | "VOIDED";

interface Account {
  id: string;
  name: string;
  type: AccountType;
  openingBalance: string | number;
  currency: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface AccountBalanceResponse {
  accountId: string;
  balance: string;
  currency: string;
}

interface Transaction {
  id: string;
  accountId: string;
  categoryId: string | null;
  type: TransactionType;
  amount: string | number;
  currency: string;
  description: string | null;
  transactionDate: string;
  status: TransactionStatus;
}

interface TransactionListResponse {
  data: Transaction[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

function formatCurrency(amount: string | number, currency = "IDR"): string {
  const numericAmount = Number(amount);

  if (!Number.isFinite(numericAmount)) {
    return `${currency} 0`;
  }

  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(numericAmount);
}

function formatDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 404) {
      return "Akun tidak ditemukan atau tidak dapat diakses.";
    }

    if (error.status === 401) {
      return "Sesi Anda telah berakhir. Silakan masuk kembali.";
    }

    return error.message || "Permintaan gagal diproses.";
  }

  return "Tidak dapat terhubung ke server. Periksa koneksi dan coba kembali.";
}

export function AccountDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const pageRef = useRef<HTMLElement | null>(null);
  const hasPlayedEntranceRef = useRef(false);

  const [account, setAccount] = useState<Account | null>(null);
  const [currentBalance, setCurrentBalance] = useState<string | null>(null);
  const [loadingBalance, setLoadingBalance] = useState(true);
  const [balanceError, setBalanceError] = useState("");
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loadingAccount, setLoadingAccount] = useState(true);
  const [loadingTransactions, setLoadingTransactions] = useState(true);
  const [pageError, setPageError] = useState("");
  const [transactionError, setTransactionError] = useState("");

  const loadAccount = useCallback(async () => {
    if (!id) {
      setPageError("ID akun tidak valid.");
      setLoadingAccount(false);
      return;
    }

    setLoadingAccount(true);
    setPageError("");

    try {
      const result = await apiClient.get<Account>(
        `accounts/${encodeURIComponent(id)}`,
      );
      setAccount(result);
    } catch (error) {
      setPageError(getErrorMessage(error));
      setAccount(null);
    } finally {
      setLoadingAccount(false);
    }
  }, [id]);

  const loadCurrentBalance = useCallback(async () => {
    if (!id) {
      setCurrentBalance(null);
      setBalanceError("ID akun tidak valid.");
      setLoadingBalance(false);
      return;
    }

    setLoadingBalance(true);
    setBalanceError("");

    try {
      const result = await apiClient.get<AccountBalanceResponse>(
        `accounts/${encodeURIComponent(id)}/balance`,
      );
      setCurrentBalance(result.balance);
    } catch (error) {
      setCurrentBalance(null);
      setBalanceError(getErrorMessage(error));
    } finally {
      setLoadingBalance(false);
    }
  }, [id]);

  const loadTransactions = useCallback(async () => {
    if (!id) {
      setLoadingTransactions(false);
      return;
    }

    setLoadingTransactions(true);
    setTransactionError("");

    try {
      const query = new URLSearchParams({
        accountId: id,
        page: String(page),
        limit: "10",
      });

      const result = await apiClient.get<TransactionListResponse>(
        `transactions?${query.toString()}`,
      );

      setTransactions(result.data ?? []);
      setTotal(result.meta?.total ?? 0);
      setTotalPages(result.meta?.totalPages ?? 0);
    } catch (error) {
      setTransactionError(getErrorMessage(error));
      setTransactions([]);
      setTotal(0);
      setTotalPages(0);
    } finally {
      setLoadingTransactions(false);
    }
  }, [id, page]);

  useEffect(() => {
    void loadAccount();
  }, [loadAccount]);

  useEffect(() => {
    void loadTransactions();
  }, [loadTransactions]);

  useEffect(() => {
    void loadCurrentBalance();
  }, [loadCurrentBalance]);

  const summary = useMemo(() => {
    const activeTransactions = transactions.filter(
      (transaction) => transaction.status === "ACTIVE",
    );

    const income = activeTransactions
      .filter((transaction) => transaction.type === "INCOME")
      .reduce((sum, transaction) => sum + Number(transaction.amount), 0);

    const expense = activeTransactions
      .filter((transaction) => transaction.type === "EXPENSE")
      .reduce((sum, transaction) => sum + Number(transaction.amount), 0);

    return {
      income,
      expense,
      net: income - expense,
    };
  }, [transactions]);

  useGSAP(
    () => {
      if (loadingAccount || hasPlayedEntranceRef.current) return;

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
    { scope: pageRef, dependencies: [loadingAccount] },
  );

  if (loadingAccount) {
    return (
      <main
        ref={pageRef}
        className="grid w-full min-w-0 content-start gap-5 text-[#fffffa] max-[600px]:gap-4"
      >
        <div
          className="grid min-h-[220px] place-items-center rounded-2xl border border-[#293440] bg-[#11161d] text-[13px] text-[#9bb2c4]"
          role="status"
        >
          Memuat detail akun…
        </div>
      </main>
    );
  }

  if (pageError || !account) {
    return (
      <main
        ref={pageRef}
        className="grid w-full min-w-0 content-start gap-5 text-[#fffffa] max-[600px]:gap-4"
      >
        <Link
          className="inline-grid size-10 place-items-center rounded-full border border-[#293440] bg-[#11161d] text-[#b0c1d0] transition-colors hover:border-[#526579] hover:bg-[#171e27] hover:text-[#baff29] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
          to="/accounts"
          aria-label="Kembali ke Accounts"
          title="Kembali ke Accounts"
        >
          <ArrowLeft size={18} aria-hidden="true" />
        </Link>
        <section
          data-dashboard-entrance
          className="grid min-h-[220px] justify-items-center content-center gap-[10px] rounded-2xl border border-[#6b3438] bg-[#11161d] p-6 text-center"
        >
          <h2 className="m-0 text-base font-semibold text-[#fffffa]">
            Akun tidak dapat ditampilkan
          </h2>
          <p className="m-0 max-w-[460px] text-[13px] leading-[1.6] text-[#ffb4b4]">
            {pageError || "Data akun tidak tersedia."}
          </p>
          <button
            type="button"
            className="mt-2 inline-flex min-h-10 items-center justify-center rounded-[9px] border border-[#baff29] bg-[#baff29] px-[14px] text-xs font-semibold text-[#002a54] hover:bg-[#d0ff68] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
            onClick={() => void loadAccount()}
          >
            Coba lagi
          </button>
        </section>
      </main>
    );
  }

  return (
    <main
      ref={pageRef}
      className="grid w-full min-w-0 content-start gap-5 text-[#fffffa] max-[600px]:gap-4"
    >
      <section
        data-dashboard-entrance
        className="flex items-center justify-between gap-[18px] rounded-2xl border border-[#293440] bg-[linear-gradient(115deg,#11161d_0%,#13231e_65%,#1d2732_100%)] p-[25px] shadow-[0_12px_30px_rgb(0_0_0_/_16%)] max-[600px]:p-4"
      >
        <div>
          <p className="mb-2 text-[13px] text-[#9bb2c4]">Saldo berjalan</p>
          <h2 className="m-0 mb-2 [overflow-wrap:anywhere] text-[clamp(24px,3vw,32px)] font-semibold tracking-[-0.03em] text-[#fffffa] max-[600px]:text-[23px]">
            {loadingBalance
              ? "Memuat…"
              : currentBalance === null
                ? "—"
                : (
                    <AnimatedNumberValue
                      value={Number(currentBalance)}
                      format={(value) => formatCurrency(value, account.currency)}
                    />
                  )}
          </h2>
          <span className="text-xs text-[#9bb2c4]">
            Saldo awal:{" "}
            {formatCurrency(account.openingBalance, account.currency)}
          </span>
          {balanceError && (
            <div
              className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#6b3438] bg-[#2b171a] p-[13px] text-[#ffb4b4]"
              role="alert"
            >
              <p className="m-0 text-xs">
                Saldo terkini gagal dimuat. {balanceError}
              </p>
              <button
                type="button"
                className="min-h-9 rounded-[9px] border border-[#6b3438] bg-[#341c20] px-3 text-xs font-medium text-[#ffb4b4] hover:bg-[#452326] focus-visible:outline-2 focus-visible:outline-[#ff9292] focus-visible:outline-offset-2"
                onClick={() => void loadCurrentBalance()}
                disabled={loadingBalance}
              >
                {loadingBalance ? "Memuat…" : "Coba lagi"}
              </button>
            </div>
          )}
        </div>
        <div
          className="grid size-[54px] shrink-0 place-items-center rounded-[15px] border border-[rgb(186_255_41_/_20%)] bg-[rgb(186_255_41_/_8%)] text-[#baff29] max-[600px]:size-[42px]"
          aria-hidden="true"
        >
          <Wallet size={25} aria-hidden="true" />
        </div>
      </section>

      <section className="grid grid-cols-3 gap-4 max-[900px]:grid-cols-2 max-[900px]:[&>article:last-child:nth-child(odd)]:col-span-full max-[600px]:grid-cols-1">
        <article
          data-dashboard-entrance
          className="flex min-w-0 flex-col items-start gap-[11px] rounded-[14px] border border-[#293440] bg-[#11161d] p-5 transition-[border-color,box-shadow,transform] hover:-translate-y-px hover:border-[#526579] hover:shadow-[0_8px_22px_rgb(0_0_0_/_20%)] max-[900px]:gap-2"
        >
          <span className="text-xs text-[#9bb2c4]">Pemasukan di halaman ini</span>
          <strong className="max-w-full [overflow-wrap:anywhere] text-[clamp(17px,2vw,23px)] font-semibold tracking-[-0.025em] tabular-nums text-[#a6e2bf]">
            {loadingTransactions ? (
              "—"
            ) : (
              <AnimatedNumberValue
                value={summary.income}
                format={(value) => formatCurrency(value, account.currency)}
              />
            )}
          </strong>
          <small className="text-[11px] leading-[1.5] text-[#91a9bc]">
            Transaksi aktif pada halaman yang sedang ditampilkan
          </small>
        </article>
        <article
          data-dashboard-entrance
          className="flex min-w-0 flex-col items-start gap-[11px] rounded-[14px] border border-[#293440] bg-[#11161d] p-5 transition-[border-color,box-shadow,transform] hover:-translate-y-px hover:border-[#526579] hover:shadow-[0_8px_22px_rgb(0_0_0_/_20%)] max-[900px]:gap-2"
        >
          <span className="text-xs text-[#9bb2c4]">Pengeluaran di halaman ini</span>
          <strong className="max-w-full [overflow-wrap:anywhere] text-[clamp(17px,2vw,23px)] font-semibold tracking-[-0.025em] tabular-nums text-[#ffb4b4]">
            {loadingTransactions ? (
              "—"
            ) : (
              <AnimatedNumberValue
                value={summary.expense}
                format={(value) => formatCurrency(value, account.currency)}
              />
            )}
          </strong>
          <small className="text-[11px] leading-[1.5] text-[#91a9bc]">
            Transaksi aktif pada halaman yang sedang ditampilkan
          </small>
        </article>
        <article
          data-dashboard-entrance
          className="flex min-w-0 flex-col items-start gap-[11px] rounded-[14px] border border-[#293440] bg-[#11161d] p-5 transition-[border-color,box-shadow,transform] hover:-translate-y-px hover:border-[#526579] hover:shadow-[0_8px_22px_rgb(0_0_0_/_20%)] max-[900px]:gap-2"
        >
          <span className="text-xs text-[#9bb2c4]">Selisih di halaman ini</span>
          <strong
            className={`max-w-full [overflow-wrap:anywhere] text-[clamp(17px,2vw,23px)] font-semibold tracking-[-0.025em] tabular-nums ${
              summary.net < 0 ? "text-[#ff9292]" : "text-[#fffffa]"
            }`}
          >
            {loadingTransactions ? (
              "—"
            ) : (
              <AnimatedNumberValue
                value={summary.net}
                format={(value) => formatCurrency(value, account.currency)}
              />
            )}
          </strong>
          <small className="text-[11px] leading-[1.5] text-[#91a9bc]">
            Pemasukan dikurangi pengeluaran pada halaman ini
          </small>
        </article>
      </section>

      <section
        data-dashboard-entrance
        className="min-w-0 rounded-2xl border border-[#293440] bg-[#11161d] p-[22px] shadow-[0_12px_30px_rgb(0_0_0_/_16%)] max-[600px]:p-4"
      >
        <div className="mb-5 flex flex-wrap items-center justify-between gap-[14px]">
          <div>
            <h2 className="m-0 text-lg font-semibold tracking-[-0.02em] text-[#fffffa]">
              Riwayat transaksi
            </h2>
            <p className="mt-1.5 mb-0 text-xs text-[#9bb2c4]">
              {total} transaksi ditemukan untuk akun ini
            </p>
          </div>
          <button
            type="button"
            className="inline-flex min-h-9 items-center justify-center gap-2 rounded-[9px] border border-[#293440] bg-[#171e27] px-3 text-xs font-medium text-[#b0c1d0] transition-colors hover:border-[#526579] hover:bg-[#1d2732] hover:text-[#fffffa] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
            onClick={() => {
              void loadCurrentBalance();
              void loadTransactions();
            }}
            disabled={loadingTransactions || loadingBalance}
          >
            <RefreshCw
              size={14}
              className={
                loadingTransactions || loadingBalance
                  ? "animate-spin motion-reduce:animate-none"
                  : ""
              }
              aria-hidden="true"
            />
            {loadingTransactions || loadingBalance ? "Memuat…" : "Muat ulang"}
          </button>
        </div>

        {transactionError && (
          <div
            className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#6b3438] bg-[#2b171a] p-[13px]"
            role="alert"
          >
            <p className="m-0 text-xs text-[#ffb4b4]">{transactionError}</p>
            <button
              type="button"
              className="min-h-9 rounded-[9px] border border-[#6b3438] bg-[#341c20] px-3 text-xs font-medium text-[#ffb4b4] hover:bg-[#452326] focus-visible:outline-2 focus-visible:outline-[#ff9292] focus-visible:outline-offset-2"
              onClick={() => void loadTransactions()}
            >
              Coba lagi
            </button>
          </div>
        )}

        {loadingTransactions ? (
          <div
            className="flex min-h-[150px] items-center justify-center rounded-xl border border-dashed border-[#293440] text-center text-xs text-[#9bb2c4]"
            role="status"
          >
            Memuat riwayat transaksi…
          </div>
        ) : transactionError ? null : transactions.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-[10px] rounded-xl border border-dashed border-[#293440] px-[18px] py-12 text-center">
            <span className="text-[#91a9bc]" aria-hidden="true">
              <RefreshCw size={26} />
            </span>
            <h3 className="m-0 text-base font-semibold text-[#fffffa]">
              Belum ada transaksi
            </h3>
            <p className="m-0 max-w-[460px] text-[13px] leading-[1.6] text-[#9bb2c4]">
              Transaksi yang menggunakan akun ini akan muncul di sini.
            </p>
            <button
              type="button"
              className="mt-1 inline-flex min-h-[42px] items-center justify-center rounded-[10px] border border-[#baff29] bg-[#baff29] px-[15px] text-[13px] font-semibold text-[#002a54] hover:border-[#d0ff68] hover:bg-[#d0ff68] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-[3px]"
              onClick={() =>
                navigate(
                  `/transactions/new?accountId=${encodeURIComponent(account.id)}`,
                )
              }
            >
              Buat transaksi pertama
            </button>
          </div>
        ) : (
          <>
            <div className="w-full overflow-x-auto [scrollbar-width:thin]">
              <table className="w-full min-w-[760px] border-collapse text-left whitespace-nowrap">
                <thead className="bg-[#171e27] text-[#9bb2c4]">
                  <tr>
                    <th className="border-b border-[#293440] px-[13px] py-3 text-[11px] font-semibold">Transaksi</th>
                    <th className="border-b border-[#293440] px-[13px] py-3 text-[11px] font-semibold">Tanggal</th>
                    <th className="border-b border-[#293440] px-[13px] py-3 text-[11px] font-semibold">Jenis</th>
                    <th className="border-b border-[#293440] px-[13px] py-3 text-[11px] font-semibold">Status</th>
                    <th className="border-b border-[#293440] px-[13px] py-3 text-right text-[11px] font-semibold tabular-nums">Nominal</th>
                    <th className="border-b border-[#293440] px-[13px] py-3 text-[11px] font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.map((transaction) => (
                    <tr
                      key={transaction.id}
                      className="transition-colors hover:bg-[#171e27]/70"
                    >
                      <td className="max-w-[280px] min-w-[180px] whitespace-normal border-b border-[#293440] px-[13px] py-[15px] align-middle text-xs text-[#d3dee7]">
                        <strong className="block [overflow-wrap:anywhere] text-xs font-semibold text-[#fffffa]">
                          {transaction.description?.trim() ||
                            "Transaksi tanpa deskripsi"}
                        </strong>
                        <small className="mt-[5px] block text-[10px] text-[#71808e]">
                          {transaction.id.slice(0, 8)}…
                        </small>
                      </td>
                      <td className="border-b border-[#293440] px-[13px] py-[15px] align-middle text-xs text-[#b0c1d0]">
                        {formatDate(transaction.transactionDate)}
                      </td>
                      <td className="border-b border-[#293440] px-[13px] py-[15px] align-middle text-xs text-[#b0c1d0]">
                        <span
                          className={`inline-flex items-center rounded-[7px] border px-2 py-[5px] text-[11px] ${
                            transaction.type === "INCOME"
                              ? "border-[#315d49] bg-[#11281d] text-[#a6e2bf]"
                              : transaction.type === "EXPENSE"
                                ? "border-[#6b3438] bg-[#2b171a] text-[#ffb4b4]"
                                : "border-[#31516b] bg-[#102235] text-[#9fc7f5]"
                          }`}
                        >
                          {transaction.type === "INCOME"
                            ? "Pemasukan"
                            : transaction.type === "EXPENSE"
                              ? "Pengeluaran"
                              : "Transfer"}
                        </span>
                      </td>
                      <td className="border-b border-[#293440] px-[13px] py-[15px] align-middle text-xs text-[#b0c1d0]">
                        <span
                          className={`rounded-full border px-2 py-1 text-[10px] font-semibold ${
                            transaction.status === "ACTIVE"
                              ? "border-[#315d49] bg-[#11281d] text-[#a6e2bf]"
                              : "border-[#3c4651] bg-[#171e27] text-[#9bb2c4]"
                          }`}
                        >
                          {transaction.status === "ACTIVE" ? "Aktif" : "Void"}
                        </span>
                      </td>
                      <td
                        className={`border-b border-[#293440] px-[13px] py-[15px] text-right align-middle text-xs font-semibold tabular-nums ${
                          transaction.type === "EXPENSE"
                            ? "text-[#ff9292]"
                            : transaction.type === "INCOME"
                              ? "text-[#a6e2bf]"
                              : "text-[#fffffa]"
                        }`}
                      >
                        {transaction.type === "EXPENSE"
                          ? "−"
                          : transaction.type === "INCOME"
                            ? "+"
                            : ""}
                        {formatCurrency(
                          transaction.amount,
                          transaction.currency,
                        )}
                      </td>
                      <td className="border-b border-[#293440] px-[13px] py-[15px] align-middle text-xs text-[#b0c1d0]">
                        <Link
                          className="font-semibold text-[#baff29] no-underline hover:text-[#d0ff68] hover:underline focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
                          to={`/transactions/${encodeURIComponent(transaction.id)}`}
                        >
                          Detail
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-[18px] text-xs text-[#9bb2c4] max-[600px]:items-start max-[600px]:flex-col">
              <span className="tabular-nums">
                Halaman {totalPages === 0 ? 0 : page} dari {totalPages}
              </span>
              <div className="flex gap-2 max-[600px]:w-full">
                <button
                  type="button"
                  className="min-h-9 rounded-[9px] border border-[#293440] bg-[#171e27] px-3 text-xs font-medium text-[#b0c1d0] hover:border-[#526579] hover:bg-[#1d2732] hover:text-[#fffffa] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2 max-[600px]:flex-1"
                  disabled={loadingTransactions || page <= 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                >
                  <ArrowLeft size={13} className="mr-1 inline" aria-hidden="true" />
                  Sebelumnya
                </button>
                <button
                  type="button"
                  className="min-h-9 rounded-[9px] border border-[#293440] bg-[#171e27] px-3 text-xs font-medium text-[#b0c1d0] hover:border-[#526579] hover:bg-[#1d2732] hover:text-[#fffffa] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2 max-[600px]:flex-1"
                  disabled={
                    loadingTransactions ||
                    totalPages === 0 ||
                    page >= totalPages
                  }
                  onClick={() =>
                    setPage((current) => Math.min(totalPages, current + 1))
                  }
                >
                  Berikutnya
                  <ArrowRight size={13} className="ml-1 inline" aria-hidden="true" />
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
