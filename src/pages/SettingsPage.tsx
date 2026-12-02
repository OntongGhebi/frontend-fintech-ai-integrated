import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  Save,
  Settings2,
  ShieldCheck,
  UserRound,
  XCircle,
} from "lucide-react";

import { useAuth } from "../contexts/AuthContext";
import { ApiRequestError, clearAuthTokens } from "../lib/api-client";
import {
  usersApi,
  type UserPreferences,
  type UserProfile,
} from "../lib/users-api";

type SettingsTab = "profile" | "preferences" | "security";

type Notice = {
  type: "success" | "error";
  message: string;
} | null;

const DEFAULT_PREFERENCES: UserPreferences = {
  currency: "IDR",
  timezone: "Asia/Jakarta",
  locale: "id-ID",
  weekStartsOn: 1,
};

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) {
      return "Sesi Anda berakhir atau data autentikasi tidak valid. Silakan masuk kembali.";
    }

    if (error.status === 409) {
      return (
        error.message ||
        "Data tersebut sudah digunakan atau tidak dapat diproses."
      );
    }

    if (error.status === 400) {
      return error.message || "Data yang dikirim belum valid.";
    }

    if (error.status === 404) {
      return error.message || "Data yang diminta tidak ditemukan.";
    }

    return error.message || fallback;
  }

  return error instanceof Error ? error.message : fallback;
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "Belum tersedia";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "Belum tersedia";

  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

interface SettingsSelectOption {
  value: string;
  label: string;
  description: string;
}

interface SettingsSelectProps {
  id: string;
  label: string;
  value: string;
  options: SettingsSelectOption[];
  onChange: (value: string) => void;
}

const TIMEZONE_OPTIONS: SettingsSelectOption[] = [
  {
    value: "Asia/Jakarta",
    label: "Asia/Jakarta (WIB)",
    description: "UTC+7 · Waktu Indonesia Barat",
  },
  {
    value: "Asia/Makassar",
    label: "Asia/Makassar (WITA)",
    description: "UTC+8 · Waktu Indonesia Tengah",
  },
  {
    value: "Asia/Jayapura",
    label: "Asia/Jayapura (WIT)",
    description: "UTC+9 · Waktu Indonesia Timur",
  },
  {
    value: "UTC",
    label: "UTC",
    description: "Coordinated Universal Time",
  },
];

const CURRENCY_OPTIONS: SettingsSelectOption[] = [
  {
    value: "IDR",
    label: "Rupiah Indonesia (IDR)",
    description: "Mata uang untuk transaksi keuangan",
  },
];

const LOCALE_OPTIONS: SettingsSelectOption[] = [
  {
    value: "id-ID",
    label: "Bahasa Indonesia",
    description: "Indonesia · id-ID",
  },
  {
    value: "en-US",
    label: "English (United States)",
    description: "United States · en-US",
  },
];

function SettingsSelect({
  id,
  label,
  value,
  options,
  onChange,
}: SettingsSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const listboxRef = useRef<HTMLDivElement | null>(null);
  const selectedIndex = options.findIndex((option) => option.value === value);
  const selectedOption = options[selectedIndex];
  const listboxId = `${id}-options`;
  const labelId = `${id}-label`;

  useEffect(() => {
    if (!isOpen) return;

    listboxRef.current?.focus();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !rootRef.current?.contains(event.target)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [isOpen]);

  function selectOption(index: number) {
    const option = options[index];
    if (!option) return;

    onChange(option.value);
    setIsOpen(false);
    triggerRef.current?.focus();
  }

  function handleTriggerKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    if (
      event.key === "ArrowDown" ||
      event.key === "ArrowUp" ||
      event.key === "Home" ||
      event.key === "End" ||
      event.key === "Enter" ||
      event.key === " "
    ) {
      event.preventDefault();
      setActiveIndex(
        event.key === "Home"
          ? 0
          : event.key === "End"
            ? options.length - 1
            : selectedIndex >= 0
              ? selectedIndex
              : 0,
      );
      setIsOpen(true);
    }
  }

  function handleListboxKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((current) => (current + 1) % options.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex(
        (current) => (current - 1 + options.length) % options.length,
      );
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(options.length - 1);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      selectOption(activeIndex);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setIsOpen(false);
      triggerRef.current?.focus();
    } else if (event.key === "Tab") {
      setIsOpen(false);
    }
  }

  return (
    <div className="relative grid min-w-0 gap-2" ref={rootRef}>
      <label
        className="text-xs font-semibold text-[#d3dee7]"
        id={labelId}
        htmlFor={id}
      >
        {label}
      </label>
      <button
        id={id}
        type="button"
        ref={triggerRef}
        className={`flex min-h-[52px] w-full items-center justify-between gap-3 rounded-xl border bg-[#080a0e] px-4 py-[10px] text-left transition-colors focus-visible:outline-2 focus-visible:outline-[rgb(186_255_41_/_45%)] focus-visible:outline-offset-2 ${
          isOpen
            ? "border-[#baff29] ring-2 ring-[rgb(186_255_41_/_10%)]"
            : "border-[#293440] hover:border-[#526579]"
        }`}
        aria-labelledby={`${labelId} ${id}-value`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        onClick={() => {
          if (isOpen) {
            setIsOpen(false);
          } else {
            setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
            setIsOpen(true);
          }
        }}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className="grid min-w-0 gap-[3px]">
          <span
            id={`${id}-value`}
            className="truncate text-[13px] font-semibold text-[#fffffa]"
          >
            {selectedOption?.label ?? "Pilih opsi"}
          </span>
          {selectedOption && (
            <span className="truncate text-[10px] font-normal text-[#9bb2c4]">
              {selectedOption.description}
            </span>
          )}
        </span>
        <ChevronDown
          className={`shrink-0 text-[#9bb2c4] transition-transform duration-150 ${
            isOpen ? "rotate-180 text-[#baff29]" : ""
          }`}
          size={17}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          id={listboxId}
          ref={listboxRef}
          className="absolute top-[calc(100%+8px)] left-0 z-50 max-h-60 w-full overflow-y-auto rounded-xl border border-[#293440] bg-[#11161d] p-1.5 shadow-[0_16px_38px_rgb(0_0_0_/_48%)] outline-none"
          role="listbox"
          aria-labelledby={labelId}
          aria-activedescendant={`${listboxId}-option-${activeIndex}`}
          tabIndex={0}
          onKeyDown={handleListboxKeyDown}
        >
          {options.map((option, index) => {
            const isSelected = index === selectedIndex;
            const isActive = index === activeIndex;

            return (
              <div
                id={`${listboxId}-option-${index}`}
                key={option.value}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-[10px] transition-colors ${
                  isActive ? "bg-[#1d2732]" : "hover:bg-[#1d2732]"
                }`}
                role="option"
                aria-selected={isSelected}
                onPointerEnter={() => setActiveIndex(index)}
                onClick={() => selectOption(index)}
              >
                <span className="grid min-w-0 gap-[3px]">
                  <span
                    className={`truncate text-[13px] font-medium ${
                      isSelected ? "text-[#baff29]" : "text-[#fffffa]"
                    }`}
                  >
                    {option.label}
                  </span>
                  <span className="truncate text-[10px] text-[#9bb2c4]">
                    {option.description}
                  </span>
                </span>
                {isSelected && (
                  <Check
                    className="shrink-0 text-[#baff29]"
                    size={16}
                    aria-hidden="true"
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function SettingsPage() {
  const { refreshUser } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<SettingsTab>("profile");
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [preferences, setPreferences] =
    useState<UserPreferences>(DEFAULT_PREFERENCES);

  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPreferences, setSavingPreferences] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  const [notice, setNotice] = useState<Notice>(null);
  const [profileForm, setProfileForm] = useState({
    name: "",
    email: "",
  });
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  });
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setNotice(null);

    try {
      const [loadedProfile, loadedPreferences] = await Promise.all([
        usersApi.getProfile(),
        usersApi.getPreferences(),
      ]);

      setProfile(loadedProfile);
      setProfileForm({
        name: loadedProfile.name ?? "",
        email: loadedProfile.email ?? "",
      });
      setPreferences({
        ...DEFAULT_PREFERENCES,
        ...loadedPreferences,
      });
    } catch (error) {
      setNotice({
        type: "error",
        message: errorMessage(
          error,
          "Pengaturan akun gagal dimuat. Silakan coba kembali.",
        ),
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const name = profileForm.name.trim();
    const email = profileForm.email.trim().toLowerCase();

    if (name.length < 2 || name.length > 100) {
      setNotice({
        type: "error",
        message: "Nama harus terdiri dari 2 sampai 100 karakter.",
      });
      return;
    }

    if (!email) {
      setNotice({
        type: "error",
        message: "Email wajib diisi.",
      });
      return;
    }

    setSavingProfile(true);
    setNotice(null);

    try {
      const updated = await usersApi.updateProfile({ name, email });

      setProfile(updated);
      setProfileForm({
        name: updated.name,
        email: updated.email,
      });

      await refreshUser();

      setNotice({
        type: "success",
        message:
          updated.email !== profile?.email
            ? "Profil diperbarui. Perubahan email memerlukan verifikasi ulang jika alamat email berubah."
            : "Profil berhasil diperbarui.",
      });
    } catch (error) {
      setNotice({
        type: "error",
        message: errorMessage(error, "Profil gagal diperbarui."),
      });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handlePreferencesSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setSavingPreferences(true);
    setNotice(null);

    try {
      const updated = await usersApi.updatePreferences(preferences);

      setPreferences({
        ...DEFAULT_PREFERENCES,
        ...updated,
      });

      setNotice({
        type: "success",
        message: "Preferensi berhasil disimpan.",
      });
    } catch (error) {
      setNotice({
        type: "error",
        message: errorMessage(error, "Preferensi gagal disimpan."),
      });
    } finally {
      setSavingPreferences(false);
    }
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice(null);

    if (
      passwordForm.currentPassword.length < 8 ||
      passwordForm.currentPassword.length > 128
    ) {
      setNotice({
        type: "error",
        message: "Password saat ini harus terdiri dari 8 sampai 128 karakter.",
      });
      return;
    }

    if (
      passwordForm.newPassword.length < 8 ||
      passwordForm.newPassword.length > 128
    ) {
      setNotice({
        type: "error",
        message: "Password baru harus terdiri dari 8 sampai 128 karakter.",
      });
      return;
    }

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setNotice({
        type: "error",
        message: "Konfirmasi password baru tidak cocok.",
      });
      return;
    }

    if (passwordForm.currentPassword === passwordForm.newPassword) {
      setNotice({
        type: "error",
        message: "Password baru harus berbeda dari password saat ini.",
      });
      return;
    }

    setChangingPassword(true);

    try {
      await usersApi.changePassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });

      setPasswordForm({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      });

      clearAuthTokens();
      window.dispatchEvent(new Event("auth:session-expired"));

      navigate("/login", {
        replace: true,
        state: {
          message:
            "Password berhasil diubah. Semua sesi telah dicabut; silakan masuk dengan password baru.",
        },
      });
    } catch (error) {
      setNotice({
        type: "error",
        message: errorMessage(error, "Password gagal diubah."),
      });
    } finally {
      setChangingPassword(false);
    }
  }

  return (
    <div className="max-w-[1200px]">
      {notice && (
        <div
          className={`mb-5 flex items-start gap-[10px] rounded-xl border p-[13px_14px] text-[13px] leading-[1.6] ${
            notice.type === "success"
              ? "border-[#315d49] bg-[#11281d] text-[#a6e2bf]"
              : "border-[#6b3438] bg-[#2b171a] text-[#ffb4b4]"
          }`}
          role={notice.type === "error" ? "alert" : "status"}
          aria-live="polite"
        >
          {notice.type === "success" ? (
            <CheckCircle2 className="mt-px shrink-0" size={18} />
          ) : (
            <AlertCircle className="mt-px shrink-0" size={18} />
          )}

          <span className="min-w-0 flex-1">{notice.message}</span>

          <button
            type="button"
            className="inline-flex cursor-pointer border-0 bg-transparent p-0 text-inherit"
            aria-label="Tutup pesan"
            onClick={() => setNotice(null)}
          >
            <XCircle size={17} />
          </button>
        </div>
      )}

      <div className="grid grid-cols-[245px_minmax(0,1fr)] items-start gap-[22px] max-[900px]:grid-cols-1">
        <nav
          className="grid gap-[7px] rounded-2xl border border-[#293440] bg-[#11161d] p-[9px] shadow-[0_8px_24px_rgb(0_0_0_/_20%)] max-[900px]:grid-cols-3 max-[600px]:gap-1 max-[600px]:p-[6px]"
          aria-label="Menu pengaturan"
        >
          <button
            type="button"
            className={`flex w-full items-center gap-3 rounded-[10px] border px-3 py-[13px] text-left text-[13px] cursor-pointer focus-visible:outline-2 focus-visible:outline-[rgb(186_255_41_/_45%)] focus-visible:outline-offset-2 max-[900px]:justify-center max-[600px]:flex-col max-[600px]:gap-[7px] max-[600px]:px-[5px] max-[600px]:py-[11px] max-[600px]:text-center ${
              activeTab === "profile"
                ? "border-[rgb(186_255_41_/_28%)] bg-[rgb(186_255_41_/_10%)] text-[#baff29]"
                : "border-transparent bg-transparent text-[#b0c1d0] hover:bg-[#1d2732] hover:text-[#fffffa]"
            }`}
            aria-current={activeTab === "profile" ? "page" : undefined}
            onClick={() => setActiveTab("profile")}
          >
            <UserRound size={18} className="shrink-0" />
            <strong className="text-[13px] font-semibold">Profil</strong>
          </button>

          <button
            type="button"
            className={`flex w-full items-center gap-3 rounded-[10px] border px-3 py-[13px] text-left text-[13px] cursor-pointer focus-visible:outline-2 focus-visible:outline-[rgb(186_255_41_/_45%)] focus-visible:outline-offset-2 max-[900px]:justify-center max-[600px]:flex-col max-[600px]:gap-[7px] max-[600px]:px-[5px] max-[600px]:py-[11px] max-[600px]:text-center ${
              activeTab === "preferences"
                ? "border-[rgb(186_255_41_/_28%)] bg-[rgb(186_255_41_/_10%)] text-[#baff29]"
                : "border-transparent bg-transparent text-[#b0c1d0] hover:bg-[#1d2732] hover:text-[#fffffa]"
            }`}
            aria-current={activeTab === "preferences" ? "page" : undefined}
            onClick={() => setActiveTab("preferences")}
          >
            <Settings2 size={18} className="shrink-0" />
            <strong className="text-[13px] font-semibold">Preferensi</strong>
          </button>

          <button
            type="button"
            className={`flex w-full items-center gap-3 rounded-[10px] border px-3 py-[13px] text-left text-[13px] cursor-pointer focus-visible:outline-2 focus-visible:outline-[rgb(186_255_41_/_45%)] focus-visible:outline-offset-2 max-[900px]:justify-center max-[600px]:flex-col max-[600px]:gap-[7px] max-[600px]:px-[5px] max-[600px]:py-[11px] max-[600px]:text-center ${
              activeTab === "security"
                ? "border-[rgb(186_255_41_/_28%)] bg-[rgb(186_255_41_/_10%)] text-[#baff29]"
                : "border-transparent bg-transparent text-[#b0c1d0] hover:bg-[#1d2732] hover:text-[#fffffa]"
            }`}
            aria-current={activeTab === "security" ? "page" : undefined}
            onClick={() => setActiveTab("security")}
          >
            <ShieldCheck size={18} className="shrink-0" />
            <strong className="text-[13px] font-semibold">Keamanan</strong>
          </button>
        </nav>

        <div className="min-w-0">
          {loading ? (
            <div
              className="flex min-h-[230px] items-center justify-center gap-[10px] rounded-2xl border border-[#293440] bg-[#11161d] text-[13px] text-[#9bb2c4]"
              role="status"
            >
              <LoaderCircle
                className="animate-spin motion-reduce:animate-none"
                size={22}
              />
              Memuat pengaturan akun…
            </div>
          ) : (
            <>
              {activeTab === "profile" && (
                <section className="rounded-2xl border border-[#293440] bg-[#11161d] p-6 shadow-[0_8px_24px_rgb(0_0_0_/_20%)] max-[600px]:p-[18px]">
                  <div className="mb-6 flex items-start gap-[13px]">
                    <div className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-xl border border-[rgb(186_255_41_/_28%)] bg-[rgb(186_255_41_/_8%)] text-[#baff29]">
                      <UserRound size={20} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="mt-0.5 mb-[6px] text-base font-semibold tracking-[-0.25px] text-[#fffffa]">
                        Profil pengguna
                      </h3>
                      <p className="m-0 text-xs leading-[1.7] text-[#9bb2c4]">
                        Informasi dasar yang digunakan pada akun Anda.
                      </p>
                    </div>
                  </div>

                  <form
                    className="grid gap-[18px]"
                    onSubmit={handleProfileSubmit}
                  >
                    <label className="grid min-w-0 gap-2 text-xs font-semibold text-[#d3dee7]">
                      <span>Nama lengkap</span>
                      <input
                        className="min-h-[43px] w-full rounded-[9px] border border-[#293440] bg-[#080a0e] px-3 py-[10px] text-[13px] font-normal text-[#fffffa] outline-none focus:border-[#baff29] focus:ring-[3px] focus:ring-[rgb(186_255_41_/_12%)]"
                        value={profileForm.name}
                        onChange={(event) =>
                          setProfileForm((current) => ({
                            ...current,
                            name: event.target.value,
                          }))
                        }
                        minLength={2}
                        maxLength={100}
                        required
                        autoComplete="name"
                      />
                    </label>

                    <label className="grid min-w-0 gap-2 text-xs font-semibold text-[#d3dee7]">
                      <span>Email</span>
                      <input
                        className="min-h-[43px] w-full rounded-[9px] border border-[#293440] bg-[#080a0e] px-3 py-[10px] text-[13px] font-normal text-[#fffffa] outline-none focus:border-[#baff29] focus:ring-[3px] focus:ring-[rgb(186_255_41_/_12%)]"
                        type="email"
                        value={profileForm.email}
                        onChange={(event) =>
                          setProfileForm((current) => ({
                            ...current,
                            email: event.target.value,
                          }))
                        }
                        maxLength={255}
                        required
                        autoComplete="email"
                      />
                      <small className="text-[11px] leading-[1.6] font-normal text-[#9bb2c4]">
                        Perubahan email dapat memerlukan verifikasi ulang.
                        Periksa email Anda setelah menyimpan.
                      </small>
                    </label>

                    <div className="grid grid-cols-3 gap-[10px] rounded-[11px] border border-[#293440] bg-[#0b1016] p-[15px] max-[600px]:grid-cols-1">
                      <div className="grid min-w-0 gap-[7px]">
                        <span className="text-[11px] text-[#9bb2c4]">
                          Status email
                        </span>
                        <strong className="[overflow-wrap:anywhere] text-xs font-semibold text-[#fffffa]">
                          {profile?.emailVerifiedAt
                            ? "Terverifikasi"
                            : "Belum terverifikasi"}
                        </strong>
                      </div>
                      <div className="grid min-w-0 gap-[7px]">
                        <span className="text-[11px] text-[#9bb2c4]">
                          Bergabung sejak
                        </span>
                        <strong className="[overflow-wrap:anywhere] text-xs font-semibold text-[#fffffa]">
                          {formatDate(profile?.createdAt)}
                        </strong>
                      </div>
                      <div className="grid min-w-0 gap-[7px]">
                        <span className="text-[11px] text-[#9bb2c4]">
                          Status akun
                        </span>
                        <strong className="[overflow-wrap:anywhere] text-xs font-semibold text-[#fffffa]">
                          {profile?.status ?? "—"}
                        </strong>
                      </div>
                    </div>

                    <div className="flex justify-end pt-1">
                      <button
                        className="inline-flex min-h-[39px] items-center justify-center gap-2 rounded-[9px] border border-[#baff29] bg-[#baff29] px-[14px] py-[9px] text-xs font-semibold text-[#002a54] transition-[opacity,background] duration-150 hover:bg-[#d0ff68] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-[rgb(186_255_41_/_45%)] focus-visible:outline-offset-2"
                        type="submit"
                        disabled={savingProfile}
                      >
                        <Save size={16} />
                        {savingProfile ? "Menyimpan…" : "Simpan profil"}
                      </button>
                    </div>
                  </form>
                </section>
              )}

              {activeTab === "preferences" && (
                <section className="rounded-2xl border border-[#293440] bg-[#11161d] p-6 shadow-[0_8px_24px_rgb(0_0_0_/_20%)] max-[600px]:p-[18px]">
                  <div className="mb-6 flex items-start gap-[13px]">
                    <div className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-xl border border-[rgb(186_255_41_/_28%)] bg-[rgb(186_255_41_/_8%)] text-[#baff29]">
                      <Settings2 size={20} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="mt-0.5 mb-[6px] text-base font-semibold tracking-[-0.25px] text-[#fffffa]">
                        Preferensi aplikasi
                      </h3>
                      <p className="m-0 text-xs leading-[1.7] text-[#9bb2c4]">
                        Sesuaikan format lokal, zona waktu, dan hari pertama
                        dalam seminggu.
                      </p>
                    </div>
                  </div>

                  <form
                    className="grid gap-[18px]"
                    onSubmit={handlePreferencesSubmit}
                  >
                    <SettingsSelect
                      id="settings-currency"
                      label="Mata uang default"
                      value={preferences.currency}
                      options={CURRENCY_OPTIONS}
                      onChange={(currency) =>
                        setPreferences((current) => ({
                          ...current,
                          currency,
                        }))
                      }
                    />

                    <SettingsSelect
                      id="settings-timezone"
                      label="Zona waktu"
                      value={preferences.timezone}
                      options={TIMEZONE_OPTIONS}
                      onChange={(timezone) =>
                        setPreferences((current) => ({
                          ...current,
                          timezone,
                        }))
                      }
                    />

                    <SettingsSelect
                      id="settings-locale"
                      label="Bahasa dan format lokal"
                      value={preferences.locale}
                      options={LOCALE_OPTIONS}
                      onChange={(locale) =>
                        setPreferences((current) => ({
                          ...current,
                          locale,
                        }))
                      }
                    />

                    <fieldset className="m-0 grid min-w-0 gap-2 border-0 p-0 text-xs font-semibold text-[#d3dee7]">
                      <legend className="mb-[9px] text-xs font-semibold">
                        Hari pertama dalam seminggu
                      </legend>
                      <div className="flex flex-wrap gap-2">
                        {[
                          { value: 0, label: "Minggu" },
                          { value: 1, label: "Senin" },
                          { value: 2, label: "Selasa" },
                          { value: 3, label: "Rabu" },
                          { value: 4, label: "Kamis" },
                          { value: 5, label: "Jumat" },
                          { value: 6, label: "Sabtu" },
                        ].map((day) => (
                          <label
                            key={day.value}
                            className={`inline-flex cursor-pointer items-center gap-[7px] rounded-[9px] border px-[13px] py-[10px] text-xs ${
                              preferences.weekStartsOn === day.value
                                ? "border-[rgb(186_255_41_/_40%)] bg-[rgb(186_255_41_/_10%)] text-[#baff29]"
                                : "border-[#293440] text-[#b0c1d0] hover:border-[#526579]"
                            }`}
                          >
                            <input
                              className="accent-[#baff29]"
                              type="radio"
                              name="weekStartsOn"
                              value={day.value}
                              checked={preferences.weekStartsOn === day.value}
                              onChange={() =>
                                setPreferences((current) => ({
                                  ...current,
                                  weekStartsOn: day.value,
                                }))
                              }
                            />
                            <span>{day.label}</span>
                          </label>
                        ))}
                      </div>
                    </fieldset>

                    <div className="flex justify-end pt-1">
                      <button
                        className="inline-flex min-h-[39px] items-center justify-center gap-2 rounded-[9px] border border-[#baff29] bg-[#baff29] px-[14px] py-[9px] text-xs font-semibold text-[#002a54] transition-[opacity,background] duration-150 hover:bg-[#d0ff68] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-[rgb(186_255_41_/_45%)] focus-visible:outline-offset-2"
                        type="submit"
                        disabled={savingPreferences}
                      >
                        <Save size={16} />
                        {savingPreferences ? "Menyimpan…" : "Simpan preferensi"}
                      </button>
                    </div>
                  </form>
                </section>
              )}

              {activeTab === "security" && (
                <section className="rounded-2xl border border-[#293440] bg-[#11161d] p-6 shadow-[0_8px_24px_rgb(0_0_0_/_20%)] max-[600px]:p-[18px]">
                  <div className="mb-6 flex items-start gap-[13px]">
                    <div className="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-xl border border-[rgb(186_255_41_/_28%)] bg-[rgb(186_255_41_/_8%)] text-[#baff29]">
                      <KeyRound size={20} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="mt-0.5 mb-[6px] text-base font-semibold tracking-[-0.25px] text-[#fffffa]">
                        Ganti password
                      </h3>
                      <p className="m-0 text-xs leading-[1.7] text-[#9bb2c4]">
                        Setelah password berhasil diubah, backend mencabut
                        seluruh sesi refresh token. Anda harus masuk kembali.
                      </p>
                    </div>
                  </div>

                  <form
                    className="grid gap-[18px]"
                    onSubmit={handlePasswordSubmit}
                  >
                    <label className="grid min-w-0 gap-2 text-xs font-semibold text-[#d3dee7]">
                      <span>Password saat ini</span>
                      <div className="relative flex w-full items-center">
                        <input
                          className="min-h-[43px] w-full min-w-0 rounded-[9px] border border-[#293440] bg-[#080a0e] py-[10px] pr-12 pl-3 text-[13px] font-normal text-[#fffffa] outline-none focus:border-[#baff29] focus:ring-[3px] focus:ring-[rgb(186_255_41_/_12%)]"
                          type={showCurrentPassword ? "text" : "password"}
                          value={passwordForm.currentPassword}
                          onChange={(event) =>
                            setPasswordForm((current) => ({
                              ...current,
                              currentPassword: event.target.value,
                            }))
                          }
                          minLength={8}
                          maxLength={128}
                          autoComplete="current-password"
                          required
                        />
                        <button
                          type="button"
                          className="absolute right-[5px] grid h-[35px] w-[35px] place-items-center rounded-[7px] border-0 bg-transparent text-[#9bb2c4] cursor-pointer hover:bg-[#1d2732] hover:text-[#baff29] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-1"
                          onClick={() =>
                            setShowCurrentPassword((visible) => !visible)
                          }
                          aria-label={
                            showCurrentPassword
                              ? "Sembunyikan password saat ini"
                              : "Tampilkan password saat ini"
                          }
                          aria-pressed={showCurrentPassword}
                        >
                          {showCurrentPassword ? (
                            <EyeOff size={18} />
                          ) : (
                            <Eye size={18} />
                          )}
                        </button>
                      </div>
                    </label>

                    <label className="grid min-w-0 gap-2 text-xs font-semibold text-[#d3dee7]">
                      <span>Password baru</span>
                      <div className="relative flex w-full items-center">
                        <input
                          className="min-h-[43px] w-full min-w-0 rounded-[9px] border border-[#293440] bg-[#080a0e] py-[10px] pr-12 pl-3 text-[13px] font-normal text-[#fffffa] outline-none focus:border-[#baff29] focus:ring-[3px] focus:ring-[rgb(186_255_41_/_12%)]"
                          type={showNewPassword ? "text" : "password"}
                          value={passwordForm.newPassword}
                          onChange={(event) =>
                            setPasswordForm((current) => ({
                              ...current,
                              newPassword: event.target.value,
                            }))
                          }
                          minLength={8}
                          maxLength={128}
                          autoComplete="new-password"
                          required
                        />
                        <button
                          type="button"
                          className="absolute right-[5px] grid h-[35px] w-[35px] place-items-center rounded-[7px] border-0 bg-transparent text-[#9bb2c4] cursor-pointer hover:bg-[#1d2732] hover:text-[#baff29] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-1"
                          onClick={() =>
                            setShowNewPassword((visible) => !visible)
                          }
                          aria-label={
                            showNewPassword
                              ? "Sembunyikan password baru"
                              : "Tampilkan password baru"
                          }
                          aria-pressed={showNewPassword}
                        >
                          {showNewPassword ? (
                            <EyeOff size={18} />
                          ) : (
                            <Eye size={18} />
                          )}
                        </button>
                      </div>
                      <small className="text-[11px] leading-[1.6] font-normal text-[#9bb2c4]">
                        Gunakan minimal 8 karakter.
                      </small>
                    </label>

                    <label className="grid min-w-0 gap-2 text-xs font-semibold text-[#d3dee7]">
                      <span>Konfirmasi password baru</span>
                      <div className="relative flex w-full items-center">
                        <input
                          className="min-h-[43px] w-full min-w-0 rounded-[9px] border border-[#293440] bg-[#080a0e] py-[10px] pr-12 pl-3 text-[13px] font-normal text-[#fffffa] outline-none focus:border-[#baff29] focus:ring-[3px] focus:ring-[rgb(186_255_41_/_12%)]"
                          type={showConfirmPassword ? "text" : "password"}
                          value={passwordForm.confirmPassword}
                          onChange={(event) =>
                            setPasswordForm((current) => ({
                              ...current,
                              confirmPassword: event.target.value,
                            }))
                          }
                          minLength={8}
                          maxLength={128}
                          autoComplete="new-password"
                          required
                        />
                        <button
                          type="button"
                          className="absolute right-[5px] grid h-[35px] w-[35px] place-items-center rounded-[7px] border-0 bg-transparent text-[#9bb2c4] cursor-pointer hover:bg-[#1d2732] hover:text-[#baff29] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-1"
                          onClick={() =>
                            setShowConfirmPassword((visible) => !visible)
                          }
                          aria-label={
                            showConfirmPassword
                              ? "Sembunyikan konfirmasi password"
                              : "Tampilkan konfirmasi password"
                          }
                          aria-pressed={showConfirmPassword}
                        >
                          {showConfirmPassword ? (
                            <EyeOff size={18} />
                          ) : (
                            <Eye size={18} />
                          )}
                        </button>
                      </div>
                    </label>

                    <div className="flex justify-end pt-1">
                      <button
                        className="inline-flex min-h-[39px] items-center justify-center gap-2 rounded-[9px] border border-[#baff29] bg-[#baff29] px-[14px] py-[9px] text-xs font-semibold text-[#002a54] transition-[opacity,background] duration-150 hover:bg-[#d0ff68] disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-[rgb(186_255_41_/_45%)] focus-visible:outline-offset-2"
                        type="submit"
                        disabled={changingPassword}
                      >
                        <KeyRound size={16} />
                        {changingPassword
                          ? "Mengubah password…"
                          : "Ubah password"}
                      </button>
                    </div>
                  </form>
                </section>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
