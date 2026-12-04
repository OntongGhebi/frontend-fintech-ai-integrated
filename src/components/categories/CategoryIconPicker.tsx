import { useMemo, useRef, useState } from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import {
  Activity,
  Baby,
  Bike,
  BookOpen,
  BriefcaseBusiness,
  Bus,
  Car,
  ChartNoAxesCombined,
  Coffee,
  Dumbbell,
  Film,
  Gamepad2,
  Gift,
  GraduationCap,
  Heart,
  HeartPulse,
  House,
  Laptop,
  Music,
  PawPrint,
  Plane,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Stethoscope,
  Tag,
  TrainFront,
  TrendingUp,
  Utensils,
  Wallet,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";

gsap.registerPlugin(useGSAP);

export const CATEGORY_ICON_MAP: Record<string, LucideIcon> = {
  Activity,
  Baby,
  Bike,
  BookOpen,
  BriefcaseBusiness,
  Bus,
  Car,
  ChartNoAxesCombined,
  Coffee,
  Dumbbell,
  Film,
  Gamepad2,
  Gift,
  GraduationCap,
  Heart,
  HeartPulse,
  House,
  Laptop,
  Music,
  PawPrint,
  Plane,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Stethoscope,
  Tag,
  TrainFront,
  TrendingUp,
  Utensils,
  Wallet,
  Wrench,
  Zap,
};

const ICONS: { name: string; label: string; Icon: LucideIcon }[] = [
  { name: "Utensils", label: "Makanan", Icon: Utensils },
  { name: "Coffee", label: "Kopi", Icon: Coffee },
  { name: "ShoppingCart", label: "Belanja", Icon: ShoppingCart },
  { name: "ShoppingBag", label: "Tas belanja", Icon: ShoppingBag },
  { name: "Car", label: "Mobil", Icon: Car },
  { name: "Bike", label: "Sepeda", Icon: Bike },
  { name: "Bus", label: "Bus", Icon: Bus },
  { name: "TrainFront", label: "Kereta", Icon: TrainFront },
  { name: "Plane", label: "Pesawat", Icon: Plane },
  { name: "House", label: "Rumah", Icon: House },
  { name: "Zap", label: "Listrik", Icon: Zap },
  { name: "Smartphone", label: "Telepon", Icon: Smartphone },
  { name: "Laptop", label: "Laptop", Icon: Laptop },
  { name: "Heart", label: "Kesehatan", Icon: Heart },
  { name: "HeartPulse", label: "Medis", Icon: HeartPulse },
  { name: "Stethoscope", label: "Dokter", Icon: Stethoscope },
  { name: "GraduationCap", label: "Pendidikan", Icon: GraduationCap },
  { name: "BookOpen", label: "Buku", Icon: BookOpen },
  { name: "BriefcaseBusiness", label: "Pekerjaan", Icon: BriefcaseBusiness },
  { name: "TrendingUp", label: "Investasi", Icon: TrendingUp },
  {
    name: "ChartNoAxesCombined",
    label: "Pendapatan",
    Icon: ChartNoAxesCombined,
  },
  { name: "Wallet", label: "Keuangan", Icon: Wallet },
  { name: "Gift", label: "Hadiah", Icon: Gift },
  { name: "Film", label: "Film", Icon: Film },
  { name: "Music", label: "Musik", Icon: Music },
  { name: "Gamepad2", label: "Permainan", Icon: Gamepad2 },
  { name: "Dumbbell", label: "Olahraga", Icon: Dumbbell },
  { name: "PawPrint", label: "Hewan peliharaan", Icon: PawPrint },
  { name: "Baby", label: "Anak", Icon: Baby },
  { name: "Sparkles", label: "Perawatan", Icon: Sparkles },
  { name: "Wrench", label: "Perbaikan", Icon: Wrench },
  { name: "Activity", label: "Aktivitas", Icon: Activity },
  { name: "Tag", label: "Lainnya", Icon: Tag },
];

interface CategoryIconPickerProps {
  value: string;
  onChange: (value: string) => void;
}

export function CategoryIconPicker({
  value,
  onChange,
}: CategoryIconPickerProps) {
  const pickerRef = useRef<HTMLDivElement | null>(null);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);

  const selectedIcon = CATEGORY_ICON_MAP[value];
  const SelectedIcon = selectedIcon ?? Tag;

  const visibleIcons = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("id-ID");

    if (!normalized) {
      return ICONS;
    }

    return ICONS.filter(
      ({ name, label }) =>
        name.toLocaleLowerCase("id-ID").includes(normalized) ||
        label.toLocaleLowerCase("id-ID").includes(normalized),
    );
  }, [query]);

  useGSAP(
    () => {
      if (!expanded || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        return;
      }

      const catalog =
        pickerRef.current?.querySelector<HTMLElement>("[data-icon-catalog]");

      if (!catalog) return;

      gsap.fromTo(
        catalog,
        { autoAlpha: 0, y: 7 },
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.18,
          ease: "power2.out",
          clearProps: "opacity,visibility,transform",
        },
      );
    },
    { scope: pickerRef, dependencies: [expanded], revertOnUpdate: true },
  );

  return (
    <div ref={pickerRef} className="grid min-w-0 gap-2">
      <span className="text-[11px] font-medium text-[#d3dee7]">
        Pilih ikon kategori
      </span>

      <button
        type="button"
        className="flex min-h-[66px] w-full items-center gap-3 rounded-[11px] border border-[#34404d] bg-[#0b1016] px-3 py-[10px] text-left text-[#fffffa] transition-colors hover:border-[#526579] hover:bg-[#111820] focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2"
        onClick={() => setExpanded((current) => !current)}
        aria-expanded={expanded}
        aria-label="Buka katalog ikon kategori"
      >
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[rgb(186_255_41_/_10%)] text-[#baff29]">
          <SelectedIcon size={23} strokeWidth={1.8} />
        </span>
        <span className="grid min-w-0 flex-1 gap-1">
          <strong className="truncate text-xs font-semibold">
            {value || "Tag"}
          </strong>
          <small className="text-[10px] text-[#91a9bc]">
            {ICONS.find((item) => item.name === value)?.label ??
              "Pilih ikon yang sesuai"}
          </small>
        </span>
        <span className="shrink-0 text-[11px] font-semibold text-[#baff29] max-[420px]:text-[10px]">
          {expanded ? "Tutup" : "Ganti ikon"}
        </span>
      </button>

      {expanded && (
        <div
          data-icon-catalog
          className="rounded-xl border border-[#293440] bg-[#0d1218] p-3"
        >
          <label className="flex min-h-10 items-center gap-2 rounded-[9px] border border-[#34404d] bg-[#0b1016] px-[10px] text-[#91a9bc] transition-[border-color,box-shadow] focus-within:border-[#baff29] focus-within:shadow-[0_0_0_3px_rgb(186_255_41_/_9%)]">
            <SearchIcon />
            <input
              type="search"
              className="w-full min-w-0 border-0 bg-transparent text-xs text-[#fffffa] outline-none placeholder:text-[#657687]"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari ikon, misalnya makanan..."
              aria-label="Cari ikon kategori"
            />
          </label>

          <div className="mt-3 grid max-h-[270px] grid-cols-4 gap-2 overflow-y-auto max-[420px]:grid-cols-3">
            {visibleIcons.map(({ name, label, Icon }) => {
              const selected = value === name;

              return (
                <button
                  key={name}
                  type="button"
                  className={`grid min-h-[78px] min-w-0 content-center justify-items-center gap-2 rounded-[10px] border px-1 py-[9px] transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2 ${
                    selected
                      ? "border-[#baff29] bg-[rgb(186_255_41_/_10%)] text-[#baff29] shadow-[inset_0_0_0_1px_#baff29]"
                      : "border-[#293440] bg-[#11161d] text-[#b0c1d0] hover:border-[#526579] hover:bg-[#171e27] hover:text-[#fffffa]"
                  }`}
                  onClick={() => {
                    onChange(name);
                    setExpanded(false);
                    setQuery("");
                  }}
                  aria-pressed={selected}
                  title={label}
                >
                  <Icon size={22} strokeWidth={1.8} />
                  <span className="max-w-full truncate text-[10px]">
                    {label}
                  </span>
                </button>
              );
            })}
          </div>

          {visibleIcons.length === 0 && (
            <p className="mt-[14px] mb-1 text-center text-xs text-[#91a9bc]">
              Ikon tidak ditemukan. Coba kata kunci lain.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function SearchIcon() {
  return (
    <svg
      className="size-4 shrink-0"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </svg>
  );
}
