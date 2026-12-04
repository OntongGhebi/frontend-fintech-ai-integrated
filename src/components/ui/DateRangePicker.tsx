import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";

interface DateRangePickerProps {
  startDate: string;
  endDate: string;
  onChange: (range: { startDate: string; endDate: string }) => void;
}

interface Position {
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

function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseDateKey(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;

  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return toDateKey(date) === value ? date : null;
}

function calendarDays(month: Date): Date[] {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const mondayOffset = (first.getDay() + 6) % 7;
  const start = new Date(first.getFullYear(), first.getMonth(), 1 - mondayOffset);

  return Array.from(
    { length: 42 },
    (_, index) =>
      new Date(start.getFullYear(), start.getMonth(), start.getDate() + index),
  );
}

function addMonths(date: Date, amount: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + amount, 1);
}

function formatRange(startDate: string, endDate: string): string {
  const start = parseDateKey(startDate);
  const end = parseDateKey(endDate);

  if (!start) return "Pilih rentang tanggal";
  if (!end) return `${DATE_FORMATTER.format(start)} — Pilih tanggal akhir`;
  return `${DATE_FORMATTER.format(start)} — ${DATE_FORMATTER.format(end)}`;
}

function CalendarMonth({
  month,
  startDate,
  endDate,
  onSelect,
}: {
  month: Date;
  startDate: string;
  endDate: string;
  onSelect: (date: string) => void;
}) {
  const today = toDateKey(new Date());
  const days = useMemo(() => calendarDays(month), [month]);

  return (
    <div>
      <h3 className="mb-3 text-center text-sm font-semibold text-[#fffffa]">
        {MONTH_FORMATTER.format(month)}
      </h3>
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
        {days.map((date) => {
          const key = toDateKey(date);
          const isStart = key === startDate;
          const isEnd = key === endDate;
          const inRange = Boolean(startDate && endDate && key > startDate && key < endDate);
          const outsideMonth = date.getMonth() !== month.getMonth();
          const isToday = key === today;

          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelect(key)}
              aria-label={DATE_FORMATTER.format(date)}
              aria-pressed={isStart || isEnd}
              className={`relative grid aspect-square min-h-8 place-items-center rounded-lg text-[11px] font-medium tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#baff29] ${
                isStart || isEnd
                  ? "z-10 bg-[#baff29] font-bold text-[#111820]"
                  : inRange
                    ? "rounded-none bg-[rgb(186_255_41_/_15%)] text-[#fffffa]"
                    : outsideMonth
                      ? "text-[#526579] hover:bg-[#1d2732]"
                      : "text-[#b0c1d0] hover:bg-[#1d2732]"
              } ${isToday && !isStart && !isEnd ? "ring-1 ring-inset ring-[#baff29]/60" : ""}`}
            >
              {date.getDate()}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function DateRangePicker({
  startDate,
  endDate,
  onChange,
}: DateRangePickerProps) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [draftStart, setDraftStart] = useState(startDate);
  const [draftEnd, setDraftEnd] = useState(endDate);
  const [visibleMonth, setVisibleMonth] = useState(
    () => parseDateKey(startDate) ?? new Date(),
  );
  const [position, setPosition] = useState<Position>({
    top: 0,
    left: 12,
    width: 680,
  });

  useEffect(() => {
    if (!open) return;

    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;

      const width = Math.min(680, window.innerWidth - 24);
      const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
      const height = 490;
      const below = rect.bottom + 8;
      const top =
        below + height <= window.innerHeight
          ? below
          : Math.max(12, rect.top - height - 8);

      setPosition({ top, left, width });
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        !triggerRef.current?.contains(target) &&
        !popoverRef.current?.contains(target)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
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

  function openPicker() {
    setDraftStart(startDate);
    setDraftEnd(endDate);
    setVisibleMonth(
      new Date(
        (parseDateKey(startDate) ?? new Date()).getFullYear(),
        (parseDateKey(startDate) ?? new Date()).getMonth(),
        1,
      ),
    );
    setOpen(true);
  }

  function selectDate(date: string) {
    if (!draftStart || draftEnd) {
      setDraftStart(date);
      setDraftEnd("");
      return;
    }

    if (date < draftStart) {
      setDraftEnd(draftStart);
      setDraftStart(date);
    } else {
      setDraftEnd(date);
    }
  }

  function applyRange() {
    if (!draftStart || !draftEnd) return;
    onChange({ startDate: draftStart, endDate: draftEnd });
    setOpen(false);
  }

  function selectToday() {
    const today = toDateKey(new Date());
    setDraftStart(today);
    setDraftEnd(today);
    setVisibleMonth(new Date());
  }

  const nextMonth = addMonths(visibleMonth, 1);
  const popover =
    open && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Pilih rentang tanggal laporan"
            className="fixed z-[10000] rounded-2xl border border-[#34404d] bg-[#111820] p-4 text-[#fffffa] shadow-[0_24px_70px_rgba(0,0,0,0.55)]"
            style={{
              top: position.top,
              left: position.left,
              width: position.width,
              maxWidth: "calc(100vw - 24px)",
            }}
          >
            <div className="mb-4 flex items-center justify-between gap-3 border-b border-[#293440] pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#baff29]">
                  Rentang tanggal
                </span>
                <p className="mt-1 text-xs text-[#9bb2c4]">
                  Pilih tanggal awal, lalu tanggal akhir.
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Bulan sebelumnya"
                  className="grid size-8 place-items-center rounded-lg border border-[#34404d] bg-[#171e27] text-[#b0c1d0] hover:border-[#baff29]/60 hover:text-[#baff29]"
                  onClick={() => setVisibleMonth((month) => addMonths(month, -1))}
                >
                  <ChevronLeft size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Bulan berikutnya"
                  className="grid size-8 place-items-center rounded-lg border border-[#34404d] bg-[#171e27] text-[#b0c1d0] hover:border-[#baff29]/60 hover:text-[#baff29]"
                  onClick={() => setVisibleMonth((month) => addMonths(month, 1))}
                >
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Tutup pemilih tanggal"
                  className="ml-1 grid size-8 place-items-center rounded-lg text-[#9bb2c4] hover:bg-[#1d2732] hover:text-[#fffffa]"
                  onClick={() => setOpen(false)}
                >
                  <X size={15} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="grid gap-6 sm:grid-cols-2">
              <CalendarMonth
                month={visibleMonth}
                startDate={draftStart}
                endDate={draftEnd}
                onSelect={selectDate}
              />
              <div className="hidden sm:block">
                <CalendarMonth
                  month={nextMonth}
                  startDate={draftStart}
                  endDate={draftEnd}
                  onSelect={selectDate}
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#293440] pt-3">
              <button
                type="button"
                onClick={selectToday}
                className="inline-flex h-9 items-center gap-2 rounded-lg px-2 text-[11px] font-semibold text-[#b0c1d0] hover:bg-[#1d2732] hover:text-[#baff29]"
              >
                <CalendarDays size={14} aria-hidden="true" />
                Hari ini
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="h-9 rounded-lg px-3 text-[11px] font-semibold text-[#b0c1d0] hover:bg-[#1d2732]"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={applyRange}
                  disabled={!draftStart || !draftEnd}
                  className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#baff29] px-4 text-[11px] font-bold text-[#10160a] transition hover:bg-[#cbff62] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Terapkan <Check size={14} aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <div className="grid min-w-0 gap-[7px]">
      <span className="text-[11px] font-medium text-[#d2dfeb]">
        Rentang tanggal
      </span>
      <button
        ref={triggerRef}
        type="button"
        className={`flex h-[41px] w-full min-w-0 items-center gap-2 rounded-[9px] border bg-[#111820] px-[11px] text-left text-[11px] font-medium text-[#dbe2e7] transition-[border-color,background-color,box-shadow] hover:border-[#66829b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#baff29] ${
          open
            ? "border-[#baff29]/70 bg-[#171e27] ring-2 ring-[#baff29]/10"
            : "border-[#34404d]"
        }`}
        onClick={openPicker}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Rentang tanggal: ${formatRange(startDate, endDate)}`}
      >
        <span className="grid size-6 shrink-0 place-items-center rounded-md bg-[#1d2732] text-[#baff29]">
          <CalendarDays size={14} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1 truncate text-[#f5f7f3]">
          {formatRange(startDate, endDate)}
        </span>
      </button>
      {popover}
    </div>
  );
}
