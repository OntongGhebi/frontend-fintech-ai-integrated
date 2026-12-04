import { useCallback, useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import {
  AlertTriangle,
  Bell,
  BellRing,
  Check,
  LoaderCircle,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import gsap from "gsap";

import { ApiRequestError, apiClient } from "../../lib/api-client";
import { CustomSelect } from "../../components/ui/CustomSelect";

gsap.registerPlugin(useGSAP);

type NotificationChannel = "IN_APP" | "EMAIL" | "TELEGRAM";

interface BudgetAlert {
  id: string;
  budgetId: string;
  thresholdPercentage: number;
  channel: NotificationChannel;
  isEnabled: boolean;
  createdAt?: string;
  updatedAt?: string;
}

interface BudgetAlertsPanelProps {
  budgetId: string;
  budgetName: string;
}

interface AlertFormState {
  thresholdPercentage: string;
  channel: NotificationChannel;
}

const CHANNEL_LABELS: Record<NotificationChannel, string> = {
  IN_APP: "Notifikasi aplikasi",
  EMAIL: "Email",
  TELEGRAM: "Telegram",
};

const DEFAULT_FORM: AlertFormState = {
  thresholdPercentage: "80",
  channel: "IN_APP",
};

function isNotificationChannel(value: string): value is NotificationChannel {
  return value === "IN_APP" || value === "EMAIL" || value === "TELEGRAM";
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 0) {
      return "Tidak dapat terhubung ke backend. Periksa koneksi API.";
    }

    if (error.status === 401) {
      return "Sesi akun berakhir. Silakan masuk kembali.";
    }

    return error.message || "Terjadi kesalahan saat mengelola alert.";
  }

  if (error instanceof Error) return error.message;

  return "Terjadi kesalahan yang tidak diketahui.";
}

function parseAlerts(response: unknown): BudgetAlert[] {
  if (Array.isArray(response)) return response as BudgetAlert[];

  if (typeof response === "object" && response !== null) {
    const record = response as Record<string, unknown>;

    if (Array.isArray(record["data"])) {
      return record["data"] as BudgetAlert[];
    }

    if (Array.isArray(record["items"])) {
      return record["items"] as BudgetAlert[];
    }

    if (Array.isArray(record["alerts"])) {
      return record["alerts"] as BudgetAlert[];
    }
  }

  throw new Error("Format respons budget alerts tidak sesuai kontrak API.");
}

export function BudgetAlertsPanel({
  budgetId,
  budgetName,
}: BudgetAlertsPanelProps) {
  const panelRef = useRef<HTMLElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [hasLoadedAlerts, setHasLoadedAlerts] = useState(false);
  const [alerts, setAlerts] = useState<BudgetAlert[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [busyAlertId, setBusyAlertId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingAlert, setEditingAlert] = useState<BudgetAlert | null>(null);
  const [alertToDelete, setAlertToDelete] = useState<BudgetAlert | null>(null);
  const [form, setForm] = useState<AlertFormState>(DEFAULT_FORM);
  const [formError, setFormError] = useState("");

  useGSAP(
    () => {
      if (!isOpen && !isFormOpen && !alertToDelete) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      const isNestedDialogOpen = isFormOpen || Boolean(alertToDelete);
      const backdrop = panelRef.current?.querySelector<HTMLElement>(
        isNestedDialogOpen
          ? "[data-budget-alert-dialog-backdrop]"
          : "[data-budget-alert-manager-backdrop]",
      );
      const dialog = panelRef.current?.querySelector<HTMLElement>(
        isNestedDialogOpen
          ? "[data-budget-alert-dialog-panel]"
          : "[data-budget-alert-manager-panel]",
      );

      if (!backdrop || !dialog) return;

      gsap.fromTo(
        backdrop,
        { autoAlpha: 0 },
        { autoAlpha: 1, duration: 0.18, ease: "power2.out" },
      );
      gsap.fromTo(
        dialog,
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
      scope: panelRef,
      dependencies: [isOpen, isFormOpen, alertToDelete],
      revertOnUpdate: true,
    },
  );

  const loadAlerts = useCallback(async () => {
    setIsLoading(true);
    setError("");

    try {
      const response = await apiClient.get<unknown>(
        `/budgets/${encodeURIComponent(budgetId)}/alerts`,
      );

      setAlerts(parseAlerts(response));
      setHasLoadedAlerts(true);
    } catch (loadError: unknown) {
      setError(getErrorMessage(loadError));
    } finally {
      setIsLoading(false);
    }
  }, [budgetId]);

  const openCreateForm = () => {
    setEditingAlert(null);
    setForm(DEFAULT_FORM);
    setFormError("");
    setSuccess("");
    setIsFormOpen(true);
  };

  const openEditForm = (alert: BudgetAlert) => {
    setEditingAlert(alert);
    setForm({
      thresholdPercentage: String(alert.thresholdPercentage),
      channel: alert.channel,
    });
    setFormError("");
    setSuccess("");
    setIsFormOpen(true);
  };

  const closeForm = () => {
    if (isSaving) return;

    setIsFormOpen(false);
    setEditingAlert(null);
    setForm(DEFAULT_FORM);
    setFormError("");
  };

  const closeManager = () => {
    if (isSaving || busyAlertId) return;

    setIsOpen(false);
    setIsFormOpen(false);
    setEditingAlert(null);
    setAlertToDelete(null);
    setFormError("");
  };

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const threshold = Number(form.thresholdPercentage);

    if (!Number.isInteger(threshold) || threshold < 1 || threshold > 100) {
      setFormError("Ambang alert harus berupa bilangan bulat 1–100.");
      return;
    }

    setIsSaving(true);
    setFormError("");
    setError("");
    setSuccess("");

    try {
      const payload = {
        thresholdPercentage: threshold,
        channel: form.channel,
      };

      if (editingAlert) {
        await apiClient.patch(
          `/budget-alerts/${encodeURIComponent(editingAlert.id)}`,
          payload,
        );
        setSuccess("Konfigurasi alert berhasil diperbarui.");
      } else {
        await apiClient.post(
          `/budgets/${encodeURIComponent(budgetId)}/alerts`,
          payload,
        );
        setSuccess("Alert budget berhasil dibuat.");
      }

      setIsFormOpen(false);
      setEditingAlert(null);
      setForm(DEFAULT_FORM);

      await loadAlerts();
    } catch (saveError: unknown) {
      setFormError(getErrorMessage(saveError));
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggle = async (alert: BudgetAlert) => {
    if (busyAlertId) return;

    setBusyAlertId(alert.id);
    setError("");
    setSuccess("");

    try {
      await apiClient.patch(
        `/budget-alerts/${encodeURIComponent(alert.id)}/enabled`,
        { isEnabled: !alert.isEnabled },
      );

      setAlerts((current) =>
        current.map((item) =>
          item.id === alert.id
            ? { ...item, isEnabled: !alert.isEnabled }
            : item,
        ),
      );

      setSuccess(
        !alert.isEnabled
          ? "Alert berhasil diaktifkan."
          : "Alert berhasil dinonaktifkan.",
      );
    } catch (toggleError: unknown) {
      setError(getErrorMessage(toggleError));
      await loadAlerts();
    } finally {
      setBusyAlertId(null);
    }
  };

  const handleDelete = async (alert: BudgetAlert) => {
    if (busyAlertId) return;

    setBusyAlertId(alert.id);
    setError("");
    setSuccess("");

    try {
      await apiClient.delete(`/budget-alerts/${encodeURIComponent(alert.id)}`);

      setAlerts((current) => current.filter((item) => item.id !== alert.id));
      setAlertToDelete(null);

      setSuccess("Alert berhasil dihapus.");
    } catch (deleteError: unknown) {
      setError(getErrorMessage(deleteError));
    } finally {
      setBusyAlertId(null);
    }
  };

  return (
    <section
      ref={panelRef}
      className="mt-[18px] border-t border-[#293440] pt-[15px]"
    >
      <button
        type="button"
        className="flex w-full items-center gap-[11px] border-0 bg-transparent p-0 text-left text-[#d3dee7] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        aria-controls={`budget-alerts-${budgetId}`}
        onClick={() => {
          setIsOpen(true);
          setError("");
          setSuccess("");
          void loadAlerts();
        }}
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-[rgb(186_255_41_/_10%)] text-[#baff29]">
          <BellRing size={17} aria-hidden="true" />
        </span>

        <span className="grid min-w-0 flex-1 gap-[3px]">
          <strong className="text-xs font-semibold text-[#d3dee7]">
            Budget alerts
          </strong>
          <small className="text-[10px] text-[#91a9bc]">
            {hasLoadedAlerts
              ? `${alerts.filter((alert) => alert.isEnabled).length} alert aktif`
              : "Kelola pengingat penggunaan"}
          </small>
        </span>

        <span className="text-[10px] font-semibold text-[#baff29]">Kelola</span>
      </button>

      {isOpen && (
        <div
          data-budget-alert-manager-backdrop
          className="fixed inset-0 z-[1350] grid place-items-center overflow-y-auto bg-[rgb(4_7_10_/_72%)] p-5 backdrop-blur-[4px] max-[520px]:items-end max-[520px]:p-0"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeManager();
          }}
        >
          <section
            data-budget-alert-manager-panel
            id={`budget-alerts-${budgetId}`}
            className="flex max-h-[min(86dvh,760px)] w-full max-w-[640px] min-h-0 flex-col overflow-hidden rounded-[15px] border border-[#293440] bg-[#11161d] text-[#fffffa] shadow-[0_24px_70px_rgb(0_0_0_/_48%)] max-[520px]:max-h-[92dvh] max-[520px]:max-w-none max-[520px]:rounded-t-[17px] max-[520px]:rounded-b-none"
            role="dialog"
            aria-modal="true"
            aria-labelledby={`budget-alert-manager-title-${budgetId}`}
          >
            <header className="flex shrink-0 items-start justify-between gap-4 border-b border-[#293440] px-[22px] py-[18px] max-[520px]:px-[17px]">
              <div className="min-w-0">
                <span className="mb-1.5 block text-[9px] font-bold tracking-[0.12em] text-[#baff29]">
                  PENGATURAN NOTIFIKASI
                </span>
                <h3
                  id={`budget-alert-manager-title-${budgetId}`}
                  className="m-0 text-[17px] font-semibold tracking-[-0.03em] text-[#fffffa]"
                >
                  {budgetName}
                </h3>
              </div>
              <button
                type="button"
                className="grid size-[34px] shrink-0 place-items-center rounded-full border border-[#293440] bg-[#171e27] text-[#b0c1d0] transition-colors hover:border-[#526579] hover:text-[#fffffa] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
                onClick={closeManager}
                disabled={isSaving || Boolean(busyAlertId)}
                aria-label="Tutup pengelolaan alert"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </header>

            <div className="min-h-0 overflow-y-auto px-[22px] py-[19px] max-[520px]:px-[17px]">
              <div className="mb-[14px] flex items-start justify-between gap-[14px] max-[520px]:flex-col">
                <div>
                  <h4 className="m-0 mb-1 text-[13px] font-semibold text-[#fffffa]">
                    Pengingat anggaran
                  </h4>
                  <p className="m-0 max-w-[460px] text-[10px] leading-[1.55] text-[#9bb2c4]">
                    Atur kapan kamu ingin mendapat pemberitahuan saat penggunaan
                    budget mencapai ambang tertentu.
                  </p>
                </div>

                <button
                  type="button"
                  className="inline-flex min-h-[34px] shrink-0 items-center justify-center gap-[7px] rounded-[9px] border border-[#34404d] bg-[#171e27] px-[10px] text-[10px] font-semibold text-[#baff29] transition-colors hover:border-[#baff29] hover:bg-[rgb(186_255_41_/_10%)] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2 max-[520px]:w-full"
                  onClick={openCreateForm}
                  disabled={isLoading || Boolean(busyAlertId) || isSaving}
                >
                  <Plus size={15} aria-hidden="true" />
                  <span>Tambah alert</span>
                </button>
              </div>

              {error && (
                <div
                  className="my-[10px] flex items-start gap-2 rounded-[9px] border border-[#6b3438] bg-[#2b171a] p-[10px_12px] text-[10px] leading-[1.5] text-[#ffb4b4]"
                  role="alert"
                >
                  <AlertTriangle
                    size={15}
                    className="mt-px shrink-0"
                    aria-hidden="true"
                  />
                  <span>{error}</span>
                </div>
              )}

              {success && (
                <div
                  className="my-[10px] flex items-start gap-2 rounded-[9px] border border-[#315d49] bg-[#11281d] p-[10px_12px] text-[10px] leading-[1.5] text-[#a6e2bf]"
                  role="status"
                >
                  <Check
                    size={15}
                    className="mt-px shrink-0"
                    aria-hidden="true"
                  />
                  <span>{success}</span>
                </div>
              )}

              {isLoading ? (
                <div
                  className="flex min-h-[80px] items-center justify-center gap-2 rounded-[10px] border border-dashed border-[#293440] text-[11px] text-[#9bb2c4]"
                  role="status"
                >
                  <LoaderCircle
                    size={17}
                    className="animate-spin motion-reduce:animate-none"
                    aria-hidden="true"
                  />
                  <span>Memuat alert...</span>
                </div>
              ) : alerts.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 rounded-[10px] border border-dashed border-[#293440] p-5 text-center">
                  <Bell
                    size={19}
                    className="text-[#91a9bc]"
                    aria-hidden="true"
                  />
                  <p className="m-0 text-xs font-semibold text-[#d3dee7]">
                    Belum ada alert untuk budget ini.
                  </p>
                  <span className="max-w-[320px] text-[10px] leading-[1.5] text-[#91a9bc]">
                    Tambahkan alert agar kamu dapat memantau penggunaan
                    anggaran.
                  </span>
                </div>
              ) : (
                <div className="flex flex-col gap-[9px]">
                  {alerts.map((alert) => (
                    <article
                      className="flex items-center justify-between gap-3 rounded-[10px] border border-[#293440] bg-[#0b1016] p-3 max-[520px]:gap-2"
                      key={alert.id}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-[11px]">
                        <span className="inline-flex min-h-[38px] min-w-[52px] items-center justify-center rounded-[9px] bg-[rgb(186_255_41_/_10%)] px-2 text-[13px] font-bold text-[#baff29]">
                          {alert.thresholdPercentage}%
                        </span>

                        <div className="grid min-w-0 gap-1">
                          <strong className="truncate text-[11px] font-semibold text-[#d3dee7]">
                            {CHANNEL_LABELS[alert.channel]}
                          </strong>
                          <span className="text-[10px] leading-[1.45] text-[#91a9bc]">
                            {alert.isEnabled ? "Aktif" : "Nonaktif"} ·
                            Penggunaan budget {alert.thresholdPercentage}%
                          </span>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5 max-[520px]:gap-1">
                        <button
                          type="button"
                          className={`grid size-[34px] place-items-center rounded-[9px] border transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2 ${
                            alert.isEnabled
                              ? "border-[#315d49] bg-[#11281d] text-[#a6e2bf] hover:bg-[#173c2a]"
                              : "border-[#293440] bg-[#171e27] text-[#b0c1d0] hover:border-[#526579] hover:text-[#baff29]"
                          }`}
                          onClick={() => void handleToggle(alert)}
                          disabled={Boolean(busyAlertId) || isSaving}
                          aria-label={
                            alert.isEnabled
                              ? "Nonaktifkan alert"
                              : "Aktifkan alert"
                          }
                          title={
                            alert.isEnabled
                              ? "Nonaktifkan alert"
                              : "Aktifkan alert"
                          }
                        >
                          {busyAlertId === alert.id ? (
                            <LoaderCircle
                              size={16}
                              className="animate-spin motion-reduce:animate-none"
                              aria-hidden="true"
                            />
                          ) : alert.isEnabled ? (
                            <Check size={16} aria-hidden="true" />
                          ) : (
                            <Bell size={16} aria-hidden="true" />
                          )}
                        </button>

                        <button
                          type="button"
                          className="grid size-[34px] place-items-center rounded-[9px] border border-[#293440] bg-[#171e27] text-[#b0c1d0] transition-colors hover:border-[#baff29] hover:bg-[rgb(186_255_41_/_10%)] hover:text-[#baff29] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
                          onClick={() => openEditForm(alert)}
                          disabled={Boolean(busyAlertId) || isSaving}
                          aria-label="Edit alert"
                          title="Edit alert"
                        >
                          <Pencil size={15} aria-hidden="true" />
                        </button>

                        <button
                          type="button"
                          className="grid size-[34px] place-items-center rounded-[9px] border border-[#3c2d31] bg-[#21171a] text-[#e99898] transition-colors hover:border-[#e5484d] hover:bg-[rgb(229_72_77_/_14%)] hover:text-[#ffb4b4] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#ff9292] focus-visible:outline-offset-2"
                          onClick={() => setAlertToDelete(alert)}
                          disabled={Boolean(busyAlertId) || isSaving}
                          aria-label="Hapus alert"
                          title="Hapus alert"
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}

              {isFormOpen && (
                <div
                  data-budget-alert-dialog-backdrop
                  className="fixed inset-0 z-[1400] grid place-items-center overflow-y-auto bg-[rgb(4_7_10_/_72%)] p-5 backdrop-blur-[4px] max-[520px]:p-3"
                  role="presentation"
                  onMouseDown={(event) => {
                    if (event.target === event.currentTarget && !isSaving) {
                      closeForm();
                    }
                  }}
                >
                  <section
                    data-budget-alert-dialog-panel
                    className="w-full max-w-[500px] overflow-y-auto rounded-[15px] border border-[#293440] bg-[#11161d] p-[21px_22px_22px] text-[#fffffa] shadow-[0_24px_70px_rgb(0_0_0_/_48%)] max-[520px]:max-h-[calc(100dvh-24px)] max-[520px]:p-[18px_17px]"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="budget-alert-form-title"
                  >
                    <div className="mb-[18px] flex items-start justify-between gap-3 border-b border-[#293440] pb-4">
                      <div>
                        <span className="mb-1.5 block text-[9px] font-bold tracking-[0.12em] text-[#baff29]">
                          {editingAlert ? "EDIT ALERT" : "ALERT BARU"}
                        </span>
                        <h3
                          id="budget-alert-form-title"
                          className="m-0 text-[17px] font-semibold tracking-[-0.03em] text-[#fffffa]"
                        >
                          {editingAlert
                            ? "Ubah budget alert"
                            : "Buat budget alert"}
                        </h3>
                      </div>

                      <button
                        type="button"
                        className="grid size-[33px] shrink-0 place-items-center rounded-full border border-[#293440] bg-[#171e27] text-[#b0c1d0] transition-colors hover:border-[#526579] hover:text-[#fffffa] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
                        onClick={closeForm}
                        disabled={isSaving}
                        aria-label="Tutup form"
                      >
                        <X size={18} aria-hidden="true" />
                      </button>
                    </div>

                    <form onSubmit={handleSave}>
                      <label className="mb-[17px] grid gap-[7px] text-[11px] font-medium text-[#d3dee7]">
                        <span>Ambang penggunaan (%)</span>
                        <input
                          className="min-h-[41px] w-full rounded-[9px] border border-[#34404d] bg-[#0b1016] px-[11px] text-xs text-[#fffffa] outline-none transition-[border-color,box-shadow] focus:border-[#baff29] focus:ring-[3px] focus:ring-[rgb(186_255_41_/_12%)]"
                          type="number"
                          min={1}
                          max={100}
                          step={1}
                          required
                          value={form.thresholdPercentage}
                          onChange={(event) =>
                            setForm((current) => ({
                              ...current,
                              thresholdPercentage: event.target.value,
                            }))
                          }
                          placeholder="80"
                        />
                        <small className="text-[10px] leading-[1.5] text-[#91a9bc]">
                          Contoh: 80 berarti alert disetel pada penggunaan
                          budget 80%.
                        </small>
                      </label>

                      <div className="mb-[17px]">
                        <CustomSelect
                          id={`budget-alert-channel-${budgetId}`}
                          label="Channel notifikasi"
                          value={form.channel}
                          options={[
                            { value: "IN_APP", label: "Notifikasi aplikasi" },
                            { value: "EMAIL", label: "Email" },
                            { value: "TELEGRAM", label: "Telegram" },
                          ]}
                          onChange={(value) => {
                            if (isNotificationChannel(value)) {
                              setForm((current) => ({
                                ...current,
                                channel: value,
                              }));
                            }
                          }}
                          disabled={isSaving}
                          required
                        />
                      </div>

                      {formError && (
                        <div
                          className="my-[10px] flex items-start gap-2 rounded-[9px] border border-[#6b3438] bg-[#2b171a] p-[10px_12px] text-[10px] leading-[1.5] text-[#ffb4b4]"
                          role="alert"
                        >
                          <AlertTriangle
                            size={15}
                            className="mt-px shrink-0"
                            aria-hidden="true"
                          />
                          <span>{formError}</span>
                        </div>
                      )}

                      <div className="mt-[22px] flex justify-end gap-[9px] border-t border-[#293440] pt-[15px] max-[520px]:flex-col-reverse">
                        <button
                          type="button"
                          className="min-h-10 rounded-[9px] border border-[#293440] bg-[#171e27] px-[14px] text-xs font-semibold text-[#b0c1d0] transition-colors hover:border-[#526579] hover:text-[#fffffa] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2 max-[520px]:w-full"
                          onClick={closeForm}
                          disabled={isSaving}
                        >
                          Batal
                        </button>

                        <button
                          type="submit"
                          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-[9px] border border-[#baff29] bg-[#baff29] px-[14px] text-xs font-semibold text-[#002a54] transition-colors hover:border-[#d0ff68] hover:bg-[#d0ff68] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2 max-[520px]:w-full"
                          disabled={isSaving}
                        >
                          {isSaving ? (
                            <>
                              <LoaderCircle
                                size={16}
                                className="animate-spin motion-reduce:animate-none"
                                aria-hidden="true"
                              />
                              Menyimpan...
                            </>
                          ) : (
                            <>
                              <Check size={16} aria-hidden="true" />
                              Simpan alert
                            </>
                          )}
                        </button>
                      </div>
                    </form>
                  </section>
                </div>
              )}

              {alertToDelete && (
                <div
                  data-budget-alert-dialog-backdrop
                  className="fixed inset-0 z-[1400] grid place-items-center overflow-y-auto bg-[rgb(4_7_10_/_72%)] p-5 backdrop-blur-[4px] max-[520px]:p-3"
                  role="presentation"
                  onMouseDown={(event) => {
                    if (event.target === event.currentTarget && !busyAlertId) {
                      setAlertToDelete(null);
                    }
                  }}
                >
                  <section
                    data-budget-alert-dialog-panel
                    className="w-full max-w-[420px] rounded-[15px] border border-[#293440] bg-[#11161d] p-6 text-[#fffffa] shadow-[0_24px_70px_rgb(0_0_0_/_48%)] max-[520px]:p-[18px]"
                    role="alertdialog"
                    aria-modal="true"
                    aria-labelledby="budget-alert-delete-title"
                  >
                    <span className="mb-[14px] grid size-11 place-items-center rounded-xl border border-[#6b3438] bg-[#2b171a] text-[#ff9292]">
                      <Trash2 size={19} aria-hidden="true" />
                    </span>
                    <h3
                      id="budget-alert-delete-title"
                      className="mb-2 text-base font-semibold"
                    >
                      Hapus alert ini?
                    </h3>
                    <p className="m-0 text-xs leading-[1.7] text-[#9bb2c4]">
                      Alert {alertToDelete.thresholdPercentage}% untuk budget{" "}
                      <strong className="text-[#d3dee7]">{budgetName}</strong>{" "}
                      melalui {CHANNEL_LABELS[alertToDelete.channel]} akan
                      dihapus. Tindakan ini tidak dapat dibatalkan.
                    </p>

                    <div className="mt-5 flex justify-end gap-[9px] border-t border-[#293440] pt-[14px] max-[520px]:flex-col-reverse">
                      <button
                        type="button"
                        className="min-h-10 rounded-[9px] border border-[#293440] bg-[#171e27] px-[14px] text-xs font-semibold text-[#b0c1d0] transition-colors hover:border-[#526579] hover:text-[#fffffa] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2 max-[520px]:w-full"
                        onClick={() => setAlertToDelete(null)}
                        disabled={Boolean(busyAlertId)}
                      >
                        Batal
                      </button>
                      <button
                        type="button"
                        className="inline-flex min-h-10 items-center justify-center gap-2 rounded-[9px] border border-[#e5484d] bg-[#e5484d] px-[14px] text-xs font-semibold text-[#1a0809] transition-colors hover:border-[#ff767a] hover:bg-[#ff767a] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#ff9292] focus-visible:outline-offset-2 max-[520px]:w-full"
                        onClick={() => void handleDelete(alertToDelete)}
                        disabled={Boolean(busyAlertId)}
                      >
                        {busyAlertId === alertToDelete.id ? (
                          <>
                            <LoaderCircle
                              size={15}
                              className="animate-spin motion-reduce:animate-none"
                              aria-hidden="true"
                            />
                            Menghapus...
                          </>
                        ) : (
                          <>
                            <Trash2 size={15} aria-hidden="true" />
                            Hapus alert
                          </>
                        )}
                      </button>
                    </div>
                  </section>
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
