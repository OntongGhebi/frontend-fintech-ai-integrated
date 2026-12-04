import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import {
  Archive,
  Check,
  CircleAlert,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Tag,
  X,
} from "lucide-react";
import { AnimatedNumberValue } from "../components/ui/AnimatedNumberValue";
import { CustomSelect } from "../components/ui/CustomSelect";
import {
  CATEGORY_ICON_MAP,
  CategoryIconPicker,
} from "../components/categories/CategoryIconPicker";

import { ApiRequestError, apiClient } from "../lib/api-client";

gsap.registerPlugin(useGSAP);

type CategoryType = "INCOME" | "EXPENSE";
type CategoryFilter = "ALL" | CategoryType;
type FormMode = "create" | "edit";

interface Category {
  id: string;
  userId: string;
  name: string;
  type: CategoryType;
  icon: string | null;
  color: string | null;
  isSystem: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

interface ApiEnvelope<T> {
  data: T;
}

interface CategoryForm {
  name: string;
  type: CategoryType;
  icon: string;
  color: string;
}

const EMPTY_FORM: CategoryForm = {
  name: "",
  type: "EXPENSE",
  icon: "",
  color: "#BAFF29",
};

const TYPE_OPTIONS: { value: CategoryType; label: string }[] = [
  { value: "EXPENSE", label: "Pengeluaran" },
  { value: "INCOME", label: "Pemasukan" },
];

const formFieldClassName =
  "grid min-w-0 gap-[7px] text-[11px] font-medium text-[#d3dee7]";
const formInputClassName =
  "h-[41px] w-full min-w-0 rounded-[9px] border border-[#34404d] bg-[#0b1016] px-[11px] text-[11px] font-normal text-[#fffffa] outline-none transition-[border-color,box-shadow] placeholder:text-[#657687] focus:border-[#baff29]/70 focus:shadow-[0_0_0_3px_rgb(186_255_41_/_9%)] disabled:cursor-not-allowed disabled:opacity-50";

function unwrapData<T>(response: T | ApiEnvelope<T>): T {
  if (typeof response === "object" && response !== null && "data" in response) {
    return (response as ApiEnvelope<T>).data;
  }

  return response as T;
}

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 400) {
      return `Data tidak valid. Periksa kembali input Anda. ${error.message}`;
    }

    if (error.status === 403) {
      return "Kategori sistem tidak dapat diubah atau diarsipkan.";
    }

    if (error.status === 404) {
      return "Kategori tidak ditemukan atau sudah diarsipkan. Muat ulang daftar.";
    }

    if (error.status === 409) {
      return "Nama kategori tersebut sudah digunakan. Gunakan nama lain.";
    }

    return error.message;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return "Terjadi kesalahan. Silakan coba kembali.";
}

function getTypeLabel(type: CategoryType): string {
  return type === "INCOME" ? "Pemasukan" : "Pengeluaran";
}

function formatDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "—";
  }

  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

export function CategoriesPage() {
  const pageRef = useRef<HTMLElement | null>(null);
  const entrancePlayedRef = useRef(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");
  const [notice, setNotice] = useState("");

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<CategoryFilter>("ALL");

  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<FormMode>("create");
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(
    null,
  );
  const [form, setForm] = useState<CategoryForm>(EMPTY_FORM);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const [categoryToArchive, setCategoryToArchive] = useState<Category | null>(
    null,
  );
  const [archiving, setArchiving] = useState(false);

  const loadCategories = useCallback(async () => {
    setLoading(true);
    setPageError("");

    try {
      const query =
        typeFilter === "ALL" ? "" : `?type=${encodeURIComponent(typeFilter)}`;

      const response = await apiClient.get<
        Category[] | ApiEnvelope<Category[]>
      >(`categories${query}`);

      const result = unwrapData(response);
      setCategories(Array.isArray(result) ? result : []);
    } catch (error) {
      setPageError(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [typeFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => void loadCategories(), 0);
    return () => window.clearTimeout(timer);
  }, [loadCategories]);

  useGSAP(
    () => {
      if (loading || entrancePlayedRef.current) return;
      entrancePlayedRef.current = true;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      gsap.fromTo(
        "[data-category-entrance]",
        { autoAlpha: 0, y: 12 },
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.42,
          stagger: 0.07,
          ease: "power2.out",
          clearProps: "opacity,visibility,transform",
        },
      );
    },
    { scope: pageRef, dependencies: [loading], revertOnUpdate: true },
  );

  useGSAP(
    () => {
      if (
        (!formOpen && !categoryToArchive) ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        return;
      }

      const backdrop =
        pageRef.current?.querySelector<HTMLElement>("[data-category-backdrop]");
      const panel =
        pageRef.current?.querySelector<HTMLElement>("[data-category-modal]");
      if (!backdrop || !panel) return;

      gsap.fromTo(
        backdrop,
        { autoAlpha: 0 },
        { autoAlpha: 1, duration: 0.16, ease: "power1.out" },
      );
      gsap.fromTo(
        panel,
        { autoAlpha: 0, y: 10, scale: 0.99 },
        {
          autoAlpha: 1,
          y: 0,
          scale: 1,
          duration: 0.22,
          ease: "power2.out",
          clearProps: "opacity,visibility,transform",
        },
      );
    },
    {
      scope: pageRef,
      dependencies: [formOpen, categoryToArchive],
      revertOnUpdate: true,
    },
  );

  const filteredCategories = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase("id-ID");

    return categories.filter((category) => {
      if (!category.isActive) {
        return false;
      }

      return (
        normalizedSearch.length === 0 ||
        category.name.toLocaleLowerCase("id-ID").includes(normalizedSearch) ||
        getTypeLabel(category.type)
          .toLocaleLowerCase("id-ID")
          .includes(normalizedSearch)
      );
    });
  }, [categories, search]);

  const activeCategories = useMemo(
    () => categories.filter((category) => category.isActive),
    [categories],
  );

  const incomeCount = useMemo(
    () =>
      activeCategories.filter((category) => category.type === "INCOME").length,
    [activeCategories],
  );

  const expenseCount = useMemo(
    () =>
      activeCategories.filter((category) => category.type === "EXPENSE").length,
    [activeCategories],
  );

  function openCreateForm() {
    setFormMode("create");
    setEditingCategoryId(null);
    setForm(EMPTY_FORM);
    setFormError("");
    setNotice("");
    setFormOpen(true);
  }

  function openEditForm(category: Category) {
    if (category.isSystem) {
      return;
    }

    setFormMode("edit");
    setEditingCategoryId(category.id);
    setForm({
      name: category.name,
      type: category.type,
      icon: category.icon ?? "",
      color: category.color ?? "#BAFF29",
    });
    setFormError("");
    setNotice("");
    setFormOpen(true);
  }

  function closeForm() {
    if (saving) {
      return;
    }

    setFormOpen(false);
    setEditingCategoryId(null);
    setForm(EMPTY_FORM);
    setFormError("");
  }

  function updateForm<K extends keyof CategoryForm>(
    key: K,
    value: CategoryForm[K],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    setNotice("");

    const name = form.name.trim();
    const icon = form.icon.trim();
    const color = form.color.trim();

    if (!name || name.length > 100) {
      setFormError("Nama kategori wajib diisi, maksimal 100 karakter.");
      return;
    }

    if (icon.length > 50) {
      setFormError("Nama ikon maksimal 50 karakter.");
      return;
    }

    if (color && !/^#[0-9A-Fa-f]{6}$/.test(color)) {
      setFormError("Warna harus menggunakan format hex, contoh #BAFF29.");
      return;
    }

    if (formMode === "edit" && !editingCategoryId) {
      setFormError("Kategori yang akan diubah tidak valid.");
      return;
    }

    setSaving(true);

    try {
      const payload = {
        name,
        type: form.type,
        icon: icon || "Tag",
        color: color || "#BAFF29",
      };

      if (formMode === "create") {
        await apiClient.post("categories", payload);
        setNotice("Kategori berhasil ditambahkan.");
      } else {
        await apiClient.patch(
          `categories/${encodeURIComponent(editingCategoryId!)}`,
          payload,
        );
        setNotice("Kategori berhasil diperbarui.");
      }

      setFormOpen(false);
      setEditingCategoryId(null);
      setForm(EMPTY_FORM);
      await loadCategories();
    } catch (error) {
      setFormError(getErrorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive() {
    if (!categoryToArchive || archiving) {
      return;
    }

    setArchiving(true);
    setPageError("");
    setNotice("");

    try {
      await apiClient.delete(
        `categories/${encodeURIComponent(categoryToArchive.id)}`,
      );

      setNotice(`Kategori "${categoryToArchive.name}" berhasil diarsipkan.`);
      setCategoryToArchive(null);
      await loadCategories();
    } catch (error) {
      setPageError(getErrorMessage(error));
    } finally {
      setArchiving(false);
    }
  }

  return (
    <section
      ref={pageRef}
      className="mx-auto grid w-full min-w-0 max-w-[1440px] content-start gap-6 pb-8 text-[#fffffa] max-[760px]:gap-[18px]"
    >
      <div
        data-category-entrance
        className="grid grid-cols-3 gap-[15px] max-[1000px]:grid-cols-2 max-[1000px]:[&>article:last-child]:col-span-full max-[640px]:grid-cols-1 max-[640px]:gap-[10px] max-[640px]:[&>article:last-child]:col-span-1"
      >
        <article className="flex min-w-0 items-center gap-3 rounded-[14px] border border-[#293440] bg-[#111820] p-[17px] shadow-[0_3px_14px_rgb(0_0_0_/_10%)] max-[640px]:p-[14px]">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#1a2734] text-[#baff29]">
            <Tag size={18} />
          </span>
          <div className="grid min-w-0 gap-1">
            <span className="text-[11px] text-[#91a9bc]">
              Total kategori aktif
            </span>
            <strong className="text-xl font-semibold tracking-tight text-[#fffffa]">
              <AnimatedNumberValue value={activeCategories.length} />
            </strong>
          </div>
        </article>

        <article className="flex min-w-0 items-center gap-3 rounded-[14px] border border-[#293440] bg-[#111820] p-[17px] shadow-[0_3px_14px_rgb(0_0_0_/_10%)] max-[640px]:p-[14px]">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[rgb(73_217_153_/_10%)] text-[#49d999]">
            <Check size={18} />
          </span>
          <div className="grid min-w-0 gap-1">
            <span className="text-[11px] text-[#91a9bc]">
              Kategori pemasukan
            </span>
            <strong className="text-xl font-semibold tracking-tight text-[#49d999]">
              <AnimatedNumberValue value={incomeCount} />
            </strong>
          </div>
        </article>

        <article className="flex min-w-0 items-center gap-3 rounded-[14px] border border-[#293440] bg-[#111820] p-[17px] shadow-[0_3px_14px_rgb(0_0_0_/_10%)] max-[640px]:p-[14px]">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[rgb(255_111_125_/_10%)] text-[#ff7d89]">
            <Archive size={18} />
          </span>
          <div className="grid min-w-0 gap-1">
            <span className="text-[11px] text-[#91a9bc]">
              Kategori pengeluaran
            </span>
            <strong className="text-xl font-semibold tracking-tight text-[#ff7d89]">
              <AnimatedNumberValue value={expenseCount} />
            </strong>
          </div>
        </article>
      </div>

      {notice && (
        <div
          className="flex items-center gap-3 rounded-[10px] border border-[#255a45] bg-[#10251d] px-4 py-3 text-xs leading-relaxed text-[#8ce8ba]"
          role="status"
        >
          <Check size={17} />
          <span className="min-w-0 flex-1">{notice}</span>
          <button
            type="button"
            className="grid size-7 shrink-0 place-items-center rounded-md text-current transition-colors hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-[#baff29]"
            aria-label="Tutup pesan"
            onClick={() => setNotice("")}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {pageError && (
        <div
          className="flex items-center gap-3 rounded-[10px] border border-[#693c43] bg-[#28161b] px-4 py-3 text-xs leading-relaxed text-[#ff9da5]"
          role="alert"
        >
          <CircleAlert size={17} />
          <span className="min-w-0 flex-1">{pageError}</span>
          <button
            type="button"
            className="shrink-0 rounded-md px-2 py-1 font-semibold text-current underline underline-offset-2 transition-colors hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-[#baff29] disabled:opacity-50"
            onClick={() => void loadCategories()}
            disabled={loading}
          >
            Coba lagi
          </button>
        </div>
      )}

      <div
        data-category-entrance
        className="min-w-0 overflow-hidden rounded-[14px] border border-[#293440] bg-[#111820] shadow-[0_4px_18px_rgb(0_0_0_/_12%)]"
      >
        <div className="flex items-center justify-between gap-5 border-b border-[#293440] px-[22px] py-[21px] max-[650px]:items-start max-[650px]:flex-col max-[650px]:gap-[13px] max-[650px]:px-[14px] max-[650px]:py-[17px]">
          <div>
            <h3 className="m-0 mb-[5px] text-[15px] font-bold leading-[1.4] tracking-[-0.025em] text-[#fffffa]">
              Daftar kategori
            </h3>
            <p className="m-0 text-[13px] leading-[1.7] text-[#9bb2c4]">
              {loading
                ? "Mengambil data kategori..."
                : `${filteredCategories.length} kategori ditampilkan`}
            </p>
          </div>
          <div className="flex min-w-0 shrink-0 items-center justify-end gap-[9px] max-[650px]:w-full max-[650px]:[&>button]:flex-1 max-[380px]:gap-[7px]">
            <button
              type="button"
              className="inline-flex h-8 min-h-8 items-center justify-center gap-1.5 rounded-[9px] border border-[#293440] bg-[#171e27] px-[10px] text-[11px] font-semibold text-[#b0c1d0] transition-[background,border-color,transform] hover:border-[#526579] hover:bg-[#1d2732] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-55 focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2 max-[650px]:h-10 max-[650px]:min-h-10 max-[650px]:rounded-[10px] max-[380px]:gap-[5px] max-[380px]:px-[9px]"
              onClick={() => void loadCategories()}
              disabled={loading}
              aria-label="Segarkan daftar kategori"
            >
              {loading ? (
                "Memuat…"
              ) : (
                <>
                  <RefreshCw size={15} strokeWidth={1.8} aria-hidden="true" />
                  Segarkan
                </>
              )}
            </button>
            <button
              type="button"
              className="inline-flex h-8 min-h-8 items-center justify-center gap-1.5 rounded-[9px] border border-[#baff29] bg-[#baff29] px-[10px] text-[11px] font-semibold text-[#002a54] shadow-[0_2px_10px_rgb(186_255_41_/_14%)] transition-[background,border-color,transform] hover:border-[#d0ff68] hover:bg-[#d0ff68] active:translate-y-px focus-visible:outline-2 focus-visible:outline-[#baff29] focus-visible:outline-offset-2 max-[650px]:h-10 max-[650px]:min-h-10 max-[650px]:rounded-[10px] max-[380px]:gap-[5px] max-[380px]:px-[9px]"
              onClick={openCreateForm}
            >
              <Plus size={16} strokeWidth={2} aria-hidden="true" />
              Tambah kategori
            </button>
          </div>
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-[14px] border-b border-[#293440] px-[22px] py-4 max-[900px]:grid-cols-1 max-[900px]:justify-items-stretch max-[650px]:gap-3 max-[650px]:px-[14px] max-[650px]:py-[14px]">
          <label className="flex h-9 w-full max-w-[420px] min-w-0 items-center gap-2 rounded-[9px] border border-[#34404d] bg-[#0b1016] px-[9px] text-[#91a9bc] transition-[border-color,background-color,box-shadow] focus-within:border-[#baff29] focus-within:bg-[#111820] focus-within:shadow-[0_0_0_3px_rgb(186_255_41_/_9%)] max-[900px]:max-w-none max-[650px]:h-10">
            <Search
              size={16}
              strokeWidth={1.8}
              className="shrink-0 text-[#91a9bc]"
              aria-hidden="true"
            />
            <input
              type="search"
              className="block h-full w-full min-w-0 flex-1 border-0 bg-transparent p-0 text-[11px] text-[#fffffa] outline-none placeholder:text-[#657687]"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari kategori berdasarkan nama atau jenis"
              aria-label="Cari kategori berdasarkan nama atau jenis"
            />
          </label>

          <div className="flex shrink-0 items-center gap-[10px] whitespace-nowrap text-[11px] text-[#9bb2c4] max-[650px]:justify-between">
            <span>Jenis</span>
            <CustomSelect
              id="categories-type-filter"
              label="Jenis kategori"
              value={typeFilter}
              className="min-w-[155px] gap-0 [&>label]:sr-only"
              options={[
                { value: "ALL", label: "Semua jenis" },
                ...TYPE_OPTIONS,
              ]}
              onChange={(value) => {
                if (
                  value === "ALL" ||
                  value === "INCOME" ||
                  value === "EXPENSE"
                ) {
                  setTypeFilter(value);
                }
              }}
            />
          </div>
        </div>

        {loading ? (
          <div className="grid min-h-48 place-content-center justify-items-center gap-3 p-8 text-center text-xs text-[#91a9bc]">
            <LoaderCircle
              size={25}
              className="animate-spin text-[#baff29] motion-reduce:animate-none"
            />
            <p>Memuat kategori...</p>
          </div>
        ) : filteredCategories.length === 0 ? (
          <div className="grid min-h-64 place-content-center justify-items-center gap-3 p-8 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-[#1a2734] text-[#baff29]">
              <Tag size={24} />
            </span>
            <h3 className="m-0 text-base font-semibold text-[#fffffa]">
              {search.trim()
                ? "Kategori tidak ditemukan"
                : "Belum ada kategori"}
            </h3>
            <p className="max-w-[420px] text-xs leading-relaxed text-[#91a9bc]">
              {search.trim()
                ? "Coba kata kunci lain atau ubah filter jenis kategori."
                : "Tambahkan kategori agar transaksi lebih mudah dikelola."}
            </p>
            {!search.trim() && (
              <button
                type="button"
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-[10px] border border-[#baff29] bg-[#baff29] px-4 text-xs font-semibold text-[#002a54] transition-colors hover:bg-[#caff55] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#baff29]"
                onClick={openCreateForm}
              >
                <Plus size={16} />
                Tambah kategori
              </button>
            )}
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left">
              <thead>
                <tr className="bg-[#171e27]">
                  <th className="px-[18px] py-3 text-[10px] font-semibold tracking-wide text-[#91a9bc]">Kategori</th>
                  <th className="px-[18px] py-3 text-[10px] font-semibold tracking-wide text-[#91a9bc]">Jenis</th>
                  <th className="px-[18px] py-3 text-[10px] font-semibold tracking-wide text-[#91a9bc]">Status</th>
                  <th className="px-[18px] py-3 text-[10px] font-semibold tracking-wide text-[#91a9bc]">Diperbarui</th>
                  <th className="px-[18px] py-3 text-right text-[10px] font-semibold tracking-wide text-[#91a9bc]">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredCategories.map((category) => (
                  <tr key={category.id} className="border-t border-[#242f3a] transition-colors hover:bg-[#141c25]">
                    <td className="px-[18px] py-[15px] text-[11px] text-[#d3dee7]">
                      <div className="flex min-w-[155px] items-center gap-[11px]">
                        <span
                          className="grid size-[38px] shrink-0 place-items-center rounded-[11px] bg-[#1a2734]"
                          style={{
                            color:
                              category.color &&
                              /^#[0-9A-Fa-f]{6}$/.test(category.color)
                                ? category.color
                                : "#BAFF29",
                          }}
                          aria-hidden="true"
                        >
                          {(() => {
                            const Icon =
                              CATEGORY_ICON_MAP[category.icon ?? ""] ??
                              CATEGORY_ICON_MAP.Tag ??
                              Tag;

                            return <Icon size={20} strokeWidth={1.8} />;
                          })()}
                        </span>

                        <div className="grid min-w-0 gap-1">
                          <strong className="truncate text-xs font-semibold text-[#fffffa]">{category.name}</strong>
                          <span className="text-[10px] text-[#8297a9]">
                            {CATEGORY_ICON_MAP[category.icon ?? ""]
                              ? `Ikon: ${category.icon}`
                              : "Ikon kategori umum"}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-[18px] py-[15px] text-[11px] text-[#d3dee7]">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-medium ${
                          category.type === "INCOME"
                            ? "border-[#255a45] bg-[#10251d] text-[#8ce8ba]"
                            : "border-[#693c43] bg-[#28161b] text-[#ff9da5]"
                        }`}
                      >
                        {getTypeLabel(category.type)}
                      </span>
                    </td>
                    <td className="px-[18px] py-[15px] text-[11px] text-[#d3dee7]">
                      {category.isSystem ? (
                        <span className="inline-flex rounded-full border border-[#34404d] bg-[#1a2734] px-2.5 py-1 text-[10px] font-medium text-[#c2d0dc]">Sistem</span>
                      ) : (
                        <span className="inline-flex rounded-full border border-[#34404d] bg-[#111820] px-2.5 py-1 text-[10px] font-medium text-[#91a9bc]">Kustom</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-[18px] py-[15px] text-[11px] text-[#91a9bc]">
                      {formatDate(category.updatedAt)}
                    </td>
                    <td className="px-[18px] py-[15px] text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          className="grid size-[34px] place-items-center rounded-[9px] border border-[#34404d] bg-[#111820] text-[#b7c8d6] transition-colors hover:border-[#6b8297] hover:bg-[#1a2734] hover:text-[#baff29] focus-visible:outline-2 focus-visible:outline-[#baff29] disabled:cursor-not-allowed disabled:opacity-35"
                          title={
                            category.isSystem
                              ? "Kategori sistem tidak dapat diedit"
                              : "Edit kategori"
                          }
                          aria-label={`Edit kategori ${category.name}`}
                          disabled={category.isSystem}
                          onClick={() => openEditForm(category)}
                        >
                          <Pencil size={16} />
                        </button>
                        <button
                          type="button"
                          className="grid size-[34px] place-items-center rounded-[9px] border border-[#34404d] bg-[#111820] text-[#ff9da5] transition-colors hover:border-[#8d4a53] hover:bg-[#28161b] focus-visible:outline-2 focus-visible:outline-[#baff29] disabled:cursor-not-allowed disabled:opacity-35"
                          title={
                            category.isSystem
                              ? "Kategori sistem tidak dapat diarsipkan"
                              : "Arsipkan kategori"
                          }
                          aria-label={`Arsipkan kategori ${category.name}`}
                          disabled={category.isSystem}
                          onClick={() => setCategoryToArchive(category)}
                        >
                          <Archive size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {formOpen && (
        <div
          data-category-backdrop
          className="fixed inset-0 z-[1300] grid place-items-center overflow-y-auto bg-[#05080c]/75 p-5 backdrop-blur-[4px] max-[760px]:p-[14px]"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeForm();
            }
          }}
        >
          <section
            data-category-modal
            className="max-h-[min(90vh,820px)] w-full max-w-[540px] overflow-y-auto rounded-[16px] border border-[#34404d] bg-[#111820] p-6 text-[#fffffa] shadow-[0_24px_70px_rgb(0_0_0_/_55%)] max-[760px]:max-h-[92dvh] max-[760px]:rounded-[13px] max-[760px]:p-[17px]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="categories-form-title"
          >
            <div className="mb-[18px] flex items-start justify-between gap-4">
              <div>
                <p className="mb-2 text-[10px] font-semibold tracking-[0.13em] text-[#91a9bc]">
                  {formMode === "create"
                    ? "KATEGORI BARU"
                    : "PERBARUI KATEGORI"}
                </p>
                <h3 id="categories-form-title" className="m-0 text-lg font-semibold tracking-tight text-[#fffffa]">
                  {formMode === "create" ? "Tambah kategori" : "Edit kategori"}
                </h3>
                <p className="mt-1.5 text-[11px] leading-relaxed text-[#91a9bc]">
                  Gunakan nama yang jelas agar transaksi mudah dikelompokkan.
                </p>
              </div>
              <button
                type="button"
                className="grid size-[34px] shrink-0 place-items-center rounded-[9px] border border-[#34404d] bg-[#0b1016] text-[#91a9bc] transition-colors hover:bg-[#1a2734] hover:text-[#fffffa] focus-visible:outline-2 focus-visible:outline-[#baff29] disabled:opacity-40"
                aria-label="Tutup formulir"
                onClick={closeForm}
                disabled={saving}
              >
                <X size={19} />
              </button>
            </div>

            <form
              className="grid gap-[15px]"
              onSubmit={(event) => void handleSubmit(event)}
            >
              {formError && (
                <div
                  className="mb-3 flex items-center gap-2.5 rounded-[9px] border border-[#693c43] bg-[#28161b] px-3 py-2.5 text-[11px] leading-relaxed text-[#ff9da5]"
                  role="alert"
                >
                  <CircleAlert size={17} />
                  <span>{formError}</span>
                </div>
              )}

              <label className={formFieldClassName}>
                <span>
                  Nama kategori <b className="text-[#baff29]">*</b>
                </span>
                <input
                  className={formInputClassName}
                  autoFocus
                  value={form.name}
                  onChange={(event) => updateForm("name", event.target.value)}
                  maxLength={100}
                  required
                  placeholder="Contoh: Makan dan minum"
                />
                <small className="text-[10px] font-normal text-[#8297a9]">{form.name.length}/100 karakter</small>
              </label>

              <div className="grid min-w-0 gap-2">
                <CustomSelect
                  id="category-form-type"
                  label="Jenis kategori"
                  value={form.type}
                  options={TYPE_OPTIONS}
                  onChange={(value) => {
                    if (value === "INCOME" || value === "EXPENSE") {
                      updateForm("type", value);
                    }
                  }}
                  required
                />
                {formMode === "edit" && (
                  <small className="text-[10px] leading-relaxed text-[#8297a9]">
                    Perubahan jenis kategori mengikuti aturan backend dan
                    validasi transaksi terkait.
                  </small>
                )}
              </div>

              <div className={formFieldClassName}>
                <span>
                  Identitas ikon <small className="text-[10px] font-normal text-[#8297a9]">(opsional)</small>
                </span>

                <CategoryIconPicker
                  value={form.icon || "Tag"}
                  onChange={(iconName) => updateForm("icon", iconName)}
                />

                <small className="text-[10px] font-normal leading-relaxed text-[#8297a9]">
                  Pilih ikon yang paling sesuai dengan kategori. Ikon akan
                  ditampilkan pada daftar kategori dan disimpan sebagai nama
                  ikon.
                </small>
              </div>

              <label className={formFieldClassName}>
                <span>Warna kategori</span>
                <div className="flex min-w-0 gap-[9px]">
                  <input
                    type="color"
                    className="h-[41px] w-[46px] shrink-0 cursor-pointer rounded-[9px] border border-[#34404d] bg-[#0b1016] p-1 disabled:cursor-not-allowed"
                    value={
                      /^#[0-9A-Fa-f]{6}$/.test(form.color)
                        ? form.color
                        : "#BAFF29"
                    }
                    onChange={(event) =>
                      updateForm("color", event.target.value.toUpperCase())
                    }
                    aria-label="Pilih warna kategori"
                  />
                  <input
                    className={formInputClassName}
                    value={form.color}
                    onChange={(event) =>
                      updateForm("color", event.target.value)
                    }
                    maxLength={20}
                    placeholder="#BAFF29"
                    aria-label="Kode warna hex"
                  />
                </div>
                <small className="text-[10px] font-normal text-[#8297a9]">Format warna: #RRGGBB.</small>
              </label>

              <div className="mt-1 flex flex-wrap items-center justify-end gap-[9px] border-t border-[#293440] pt-[14px] max-[760px]:flex-col-reverse max-[760px]:items-stretch">
                <button
                  type="button"
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-[9px] border border-[#34404d] bg-[#0b1016] px-4 text-[11px] font-medium text-[#d3dee7] transition-colors hover:border-[#526579] hover:bg-[#171e27] focus-visible:outline-2 focus-visible:outline-[#baff29] disabled:opacity-50 max-[760px]:w-full"
                  onClick={closeForm}
                  disabled={saving}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="inline-flex min-h-10 items-center justify-center gap-2 rounded-[9px] border border-[#baff29] bg-[#baff29] px-4 text-[11px] font-semibold text-[#002a54] transition-colors hover:bg-[#caff55] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#baff29] disabled:cursor-not-allowed disabled:opacity-50 max-[760px]:w-full"
                  disabled={saving}
                >
                  {saving ? (
                    <LoaderCircle size={16} className="animate-spin motion-reduce:animate-none" />
                  ) : (
                    <Check size={16} />
                  )}
                  <span>
                    {saving
                      ? "Menyimpan..."
                      : formMode === "create"
                        ? "Simpan kategori"
                        : "Simpan perubahan"}
                  </span>
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {categoryToArchive && (
        <div
          data-category-backdrop
          className="fixed inset-0 z-[1300] grid place-items-center overflow-y-auto bg-[#05080c]/75 p-5 backdrop-blur-[4px] max-[760px]:p-[14px]"
        >
          <section
            data-category-modal
            className="w-full max-w-[440px] rounded-[16px] border border-[#34404d] bg-[#111820] p-6 text-[#fffffa] shadow-[0_24px_70px_rgb(0_0_0_/_55%)] max-[760px]:p-[17px]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="categories-archive-title"
          >
            <span className="grid size-11 place-items-center rounded-xl border border-[#704248] bg-[#28161b] text-[#ff9da5]">
              <Archive size={22} />
            </span>
            <h3 id="categories-archive-title" className="mt-3 mb-2 text-base font-semibold text-[#fffffa]">Arsipkan kategori?</h3>
            <p className="m-0 text-[11px] leading-relaxed text-[#a6b6c3]">
              Kategori <strong>{categoryToArchive.name}</strong> akan
              dinonaktifkan dan tidak ditampilkan dalam daftar kategori aktif.
              Tindakan ini bukan penghapusan permanen.
            </p>
            {pageError && (
              <div
                className="mt-3 flex items-center gap-2.5 rounded-[9px] border border-[#693c43] bg-[#28161b] px-3 py-2.5 text-[11px] leading-relaxed text-[#ff9da5]"
                role="alert"
              >
                <CircleAlert size={17} />
                <span>{pageError}</span>
              </div>
            )}
            <div className="mt-[19px] flex flex-wrap items-center justify-end gap-[9px] border-t border-[#293440] pt-[14px] max-[760px]:flex-col-reverse max-[760px]:items-stretch">
              <button
                type="button"
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-[9px] border border-[#34404d] bg-[#0b1016] px-4 text-[11px] font-medium text-[#d3dee7] transition-colors hover:border-[#526579] hover:bg-[#171e27] focus-visible:outline-2 focus-visible:outline-[#baff29] disabled:opacity-50 max-[760px]:w-full"
                onClick={() => setCategoryToArchive(null)}
                disabled={archiving}
              >
                Batal
              </button>
              <button
                type="button"
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-[9px] border border-[#8d4a53] bg-[#6b3038] px-4 text-[11px] font-semibold text-[#fff1f2] transition-colors hover:bg-[#7c3841] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#baff29] disabled:cursor-not-allowed disabled:opacity-50 max-[760px]:w-full"
                onClick={() => void handleArchive()}
                disabled={archiving}
              >
                {archiving && (
                  <LoaderCircle size={16} className="animate-spin motion-reduce:animate-none" />
                )}
                <span>{archiving ? "Mengarsipkan..." : "Ya, arsipkan"}</span>
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
