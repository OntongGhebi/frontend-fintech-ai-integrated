import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock3,
} from "lucide-react";

type PickerType = "date" | "datetime-local";

interface DateTimePickerProps {
  id?: string;
  name?: string;
  type?: PickerType;
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  disabled?: boolean;
  required?: boolean;
  ariaLabel?: string;
  placeholder?: string;
  className?: string;
}

interface PopoverPosition {
  top: number;
  left: number;
  width: number;
}

const WEEKDAYS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
const MONTH_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  month: "long",
  year: "numeric",
});
const DATE_FORMATTER = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function toDateString(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function parseDate(value: string | undefined): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}/.test(value)) return null;
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  const date = new Date(year, month - 1, day);
  if (
    Number.isNaN(date.getTime()) ||
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  )
    return null;
  return date;
}

function parseTime(value: string): string {
  return value.match(/T(\d{2}:\d{2})/)?.[1] ?? "09:00";
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function buildCalendarDays(month: Date): Date[] {
  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1);
  const mondayOffset = (firstDay.getDay() + 6) % 7;
  const gridStart = new Date(
    firstDay.getFullYear(),
    firstDay.getMonth(),
    1 - mondayOffset,
  );
  return Array.from(
    { length: 42 },
    (_, index) =>
      new Date(
        gridStart.getFullYear(),
        gridStart.getMonth(),
        gridStart.getDate() + index,
      ),
  );
}

function getDateBoundary(value: string | undefined): string | null {
  return value ? value.slice(0, 10) : null;
}

export function DateTimePicker({
  id,
  name,
  type = "date",
  value,
  onChange,
  min,
  max,
  disabled = false,
  required = false,
  ariaLabel,
  placeholder = "Pilih tanggal",
  className = "",
}: DateTimePickerProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState(
    () => parseDate(value) ?? new Date(),
  );
  const [draftDate, setDraftDate] = useState(() => {
    const parsed = parseDate(value);
    return parsed ? toDateString(parsed) : toDateString(new Date());
  });
  const [draftTime, setDraftTime] = useState(() => parseTime(value));
  const [position, setPosition] = useState<PopoverPosition>({
    top: 0,
    left: 0,
    width: 328,
  });

  const selectedDate = useMemo(() => parseDate(value), [value]);
  const today = useMemo(() => toDateString(new Date()), []);
  const calendarDays = useMemo(() => buildCalendarDays(viewMonth), [viewMonth]);
  const isDateTime = type === "datetime-local";
  const selectedTime = isDateTime ? parseTime(value) : "";
  const displayValue = selectedDate
    ? `${DATE_FORMATTER.format(selectedDate)}${isDateTime ? ` · ${selectedTime}` : ""}`
    : placeholder;

  useEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.min(344, window.innerWidth - 24);
      const left = clamp(rect.left, 12, window.innerWidth - width - 12);
      const estimatedHeight = isDateTime ? 470 : 405;
      const below = rect.bottom + 10;
      const top =
        below + estimatedHeight <= window.innerHeight
          ? below
          : Math.max(12, rect.top - estimatedHeight - 10);
      setPosition({ top, left, width });
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open, isDateTime]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        !triggerRef.current?.contains(target) &&
        !popoverRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const openPicker = () => {
    if (disabled) return;
    const currentDate = parseDate(value) ?? new Date();
    setViewMonth(
      new Date(currentDate.getFullYear(), currentDate.getMonth(), 1),
    );
    setDraftDate(toDateString(currentDate));
    setDraftTime(parseTime(value));
    setOpen((current) => !current);
  };

  const isDisabledDate = (date: Date) => {
    const dateValue = toDateString(date);
    const minDate = getDateBoundary(min);
    const maxDate = getDateBoundary(max);
    return Boolean(
      (minDate && dateValue < minDate) || (maxDate && dateValue > maxDate),
    );
  };

  const chooseDate = (date: Date) => {
    if (isDisabledDate(date)) return;
    const nextDate = toDateString(date);
    setDraftDate(nextDate);
    setViewMonth(new Date(date.getFullYear(), date.getMonth(), 1));
    if (!isDateTime) {
      onChange(nextDate);
      setOpen(false);
    }
  };

  const updateTimePart = (part: "hour" | "minute", nextValue: string) => {
    const parsed = Number(nextValue.replace(/\D/g, "").slice(0, 2));
    if (!Number.isFinite(parsed)) return;
    const [hour, minute] = draftTime.split(":").map(Number);
    setDraftTime(
      `${pad(part === "hour" ? clamp(parsed, 0, 23) : hour)}:${pad(part === "minute" ? clamp(parsed, 0, 59) : minute)}`,
    );
  };

  const shiftTime = (part: "hour" | "minute", direction: -1 | 1) => {
    const [hour, minute] = draftTime.split(":").map(Number);
    const date = new Date(2000, 0, 1, hour, minute);
    if (part === "hour") date.setHours(date.getHours() + direction);
    else date.setMinutes(date.getMinutes() + direction);
    setDraftTime(`${pad(date.getHours())}:${pad(date.getMinutes())}`);
  };

  const applyDateTime = () => {
    const nextValue = `${draftDate}T${draftTime}`;
    if ((min && nextValue < min) || (max && nextValue > max)) return;
    onChange(nextValue);
    setOpen(false);
  };

  const setToday = () => {
    const now = new Date();
    if (isDisabledDate(now)) return;
    const date = toDateString(now);
    setDraftDate(date);
    if (isDateTime)
      setDraftTime(`${pad(now.getHours())}:${pad(now.getMinutes())}`);
    setViewMonth(new Date(now.getFullYear(), now.getMonth(), 1));
    if (!isDateTime) {
      onChange(date);
      setOpen(false);
    }
  };

  const handleTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (["ArrowDown", "Enter", " "].includes(event.key)) {
      event.preventDefault();
      if (!open) openPicker();
    }
  };

  const picker =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={popoverRef}
            className="date-picker-popover fixed z-[10000] overflow-hidden rounded-2xl border border-[#34404d] bg-[#111820] p-4 text-[#f5f7f3] shadow-[0_24px_70px_rgba(0,0,0,0.55)]"
            role="dialog"
            aria-label={
              isDateTime ? "Pilih tanggal dan waktu" : "Pilih tanggal"
            }
            style={{
              top: position.top,
              left: position.left,
              width: position.width,
            }}
          >
            <div className="mb-4 flex items-center justify-between gap-3 border-b border-[#293440] pb-3">
              <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.16em] text-[#baff29]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#baff29] shadow-[0_0_10px_rgba(186,255,41,0.7)]" />
                Calendar
              </div>
              <span className="text-[9px] font-semibold tracking-[0.12em] text-[#8493a1]">
                {isDateTime ? "WIB · UTC+7" : "DATE SELECTOR"}
              </span>
            </div>

            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="text-[10px] font-medium text-[#91a0ad]">
                  Pilih tanggal
                </span>
                <strong className="truncate text-[16px] font-semibold tracking-[-0.03em] text-[#f5f7f3]">
                  {MONTH_FORMATTER.format(viewMonth)}
                </strong>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Bulan sebelumnya"
                  className="grid h-8 w-8 place-items-center rounded-lg border border-[#34404d] bg-[#171e27] text-[#b9c4cd] transition hover:border-[#baff29]/50 hover:text-[#baff29] focus-visible:outline-2 focus-visible:outline-[#baff29]"
                  onClick={() =>
                    setViewMonth(
                      (date) =>
                        new Date(date.getFullYear(), date.getMonth() - 1, 1),
                    )
                  }
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  type="button"
                  aria-label="Bulan berikutnya"
                  className="grid h-8 w-8 place-items-center rounded-lg border border-[#34404d] bg-[#171e27] text-[#b9c4cd] transition hover:border-[#baff29]/50 hover:text-[#baff29] focus-visible:outline-2 focus-visible:outline-[#baff29]"
                  onClick={() =>
                    setViewMonth(
                      (date) =>
                        new Date(date.getFullYear(), date.getMonth() + 1, 1),
                    )
                  }
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>

            <div className="mb-1 grid grid-cols-7 gap-1">
              {WEEKDAYS.map((day) => (
                <span
                  key={day}
                  className="grid h-8 place-items-center text-[10px] font-semibold text-[#758493]"
                >
                  {day}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {calendarDays.map((date) => {
                const dateValue = toDateString(date);
                const outsideMonth = date.getMonth() !== viewMonth.getMonth();
                const selected = dateValue === draftDate;
                const currentDay = dateValue === today;
                const disabledDate = isDisabledDate(date);
                const dayTone = disabledDate
                  ? "text-[#687887]"
                  : outsideMonth
                    ? "text-[#91a0ad]"
                    : "text-[#91a0ad]";
                return (
                  <button
                    key={dateValue}
                    type="button"
                    disabled={disabledDate}
                    aria-pressed={selected}
                    aria-label={DATE_FORMATTER.format(date)}
                    onClick={() => chooseDate(date)}
                    className={`relative grid aspect-square min-h-8 place-items-center rounded-lg text-[11px] font-medium tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#baff29] disabled:cursor-not-allowed disabled:opacity-100 disabled:hover:bg-transparent ${selected ? "bg-[#baff29] font-bold text-[#111820] shadow-[0_0_18px_rgba(186,255,41,0.18)]" : `${dayTone} ${disabledDate ? "" : "hover:bg-[#263440]"}`} ${currentDay && !selected ? "ring-1 ring-inset ring-[#baff29]/60" : ""}`}
                  >
                    {date.getDate()}
                  </button>
                );
              })}
            </div>

            {isDateTime && (
              <div className="mt-4 border-t border-[#293440] pt-3">
                <div className="mb-3 flex items-center justify-between">
                  <span className="flex items-center gap-2 text-[11px] font-semibold text-[#dbe2e7]">
                    <Clock3 size={14} className="text-[#baff29]" /> Waktu
                    transaksi
                  </span>
                  <small className="text-[9px] font-bold tracking-[0.12em] text-[#758493]">
                    24-JAM
                  </small>
                </div>
                <div className="flex items-center justify-center gap-3 rounded-xl border border-[#293440] bg-[#0b1016] px-4 py-3">
                  {(["hour", "minute"] as const).map((part, index) => (
                    <div key={part} className="flex items-center gap-1">
                      {index === 1 && (
                        <span className="mr-2 text-xl font-semibold text-[#71808e]">
                          :
                        </span>
                      )}
                      <div className="flex flex-col items-center gap-1">
                        <button
                          type="button"
                          aria-label={
                            part === "hour" ? "Tambah jam" : "Tambah menit"
                          }
                          className="grid h-6 w-9 place-items-center rounded-md text-[#91a0ad] transition hover:bg-[#1d2732] hover:text-[#baff29]"
                          onClick={() => shiftTime(part, 1)}
                        >
                          <ChevronUp size={15} />
                        </button>
                        <input
                          aria-label={part === "hour" ? "Jam" : "Menit"}
                          inputMode="numeric"
                          maxLength={2}
                          value={draftTime.split(":")[index]}
                          onChange={(event) =>
                            updateTimePart(part, event.target.value)
                          }
                          className="h-10 w-12 rounded-lg border border-[#34404d] bg-[#171e27] text-center text-xl font-semibold tabular-nums text-[#f5f7f3] outline-none focus:border-[#baff29]"
                        />
                        <button
                          type="button"
                          aria-label={
                            part === "hour" ? "Kurangi jam" : "Kurangi menit"
                          }
                          className="grid h-6 w-9 place-items-center rounded-md text-[#91a0ad] transition hover:bg-[#1d2732] hover:text-[#baff29]"
                          onClick={() => shiftTime(part, -1)}
                        >
                          <ChevronDown size={15} />
                        </button>
                      </div>
                    </div>
                  ))}
                  <span className="ml-1 rounded-md bg-[#1d2732] px-2 py-1 text-[9px] font-bold text-[#baff29]">
                    WIB
                  </span>
                </div>
              </div>
            )}

            <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#293440] pt-3">
              <button
                type="button"
                onClick={setToday}
                className="inline-flex h-9 items-center gap-2 rounded-lg px-2 text-[11px] font-semibold text-[#a9b5bf] transition hover:bg-[#1d2732] hover:text-[#baff29]"
              >
                <CalendarDays size={14} /> Hari ini
              </button>
              {isDateTime ? (
                <button
                  type="button"
                  onClick={applyDateTime}
                  className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#baff29] px-4 text-[11px] font-bold text-[#10160a] transition hover:bg-[#cbff62] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5f7f3]"
                >
                  <Check size={14} /> Terapkan
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#baff29] px-4 text-[11px] font-bold text-[#10160a] transition hover:bg-[#cbff62] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5f7f3]"
                >
                  Selesai <Check size={14} />
                </button>
              )}
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <div className={`relative min-w-0 ${className}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className={`date-picker-trigger inline-flex w-full min-h-10 min-w-0 items-center gap-2 rounded-lg border border-[#34404d] bg-[#111820] px-3 py-2 text-left text-[11px] font-medium text-[#dbe2e7] shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] transition hover:border-[#baff29]/50 hover:bg-[#171e27] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#baff29] disabled:cursor-not-allowed disabled:opacity-50 ${open ? "border-[#baff29]/60 bg-[#171e27]" : ""}`}
        onClick={openPicker}
        onKeyDown={handleTriggerKeyDown}
        disabled={disabled}
        aria-label={ariaLabel ?? placeholder}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-required={required}
      >
        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-[#1d2732] text-[#baff29]">
          {isDateTime ? <Clock3 size={14} /> : <CalendarDays size={14} />}
        </span>
        <span
          className={`min-w-0 flex-1 truncate ${selectedDate ? "text-[#f5f7f3]" : "text-[#82909d]"}`}
        >
          {displayValue}
        </span>
        <ChevronDown
          size={14}
          className={`shrink-0 text-[#82909d] transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {name && <input type="hidden" name={name} value={value} />}
      {picker}
    </div>
  );
}
