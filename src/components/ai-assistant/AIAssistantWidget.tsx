import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import type { FormEvent, KeyboardEvent as ReactKeyboardEvent } from "react";
import { useGSAP } from "@gsap/react";
import {
  AlertCircle,
  Bot,
  Check,
  ChevronDown,
  LoaderCircle,
  MessageCircle,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import gsap from "gsap";

import { ApiRequestError, apiClient } from "../../lib/api-client";

gsap.registerPlugin(useGSAP);

export interface AIAssistantWidgetHandle {
  open: () => void;
}

interface AIAssistantWidgetProps {
  onMobileCloseFocus?: () => void;
}

interface AIConversationSummary {
  id: string;
  title?: string | null;
  createdAt: string;
  updatedAt: string;
}

interface AIMessage {
  id: string;
  role: "USER" | "ASSISTANT" | "SYSTEM" | string;
  content: string;
  model?: string | null;
  createdAt: string;
}

interface AIConversationDetail extends AIConversationSummary {
  messages: AIMessage[];
}

interface AIChatResponse {
  conversationId: string;
  message: AIMessage;
  provider: string;
  model: string;
}

const QUICK_PROMPTS = [
  {
    title: "Financial Well-being",
    description: "Pahami kondisi arus kas dan kesehatan anggaran.",
    prompt:
      "Jelaskan kondisi financial well-being saya bulan ini, termasuk arus kas, tingkat pengeluaran, dan kesehatan anggaran.",
  },
  {
    title: "Insight Keuangan",
    description: "Temukan hal penting yang perlu saya perhatikan.",
    prompt:
      "Apa insight keuangan paling penting dari kondisi keuangan saya saat ini, dan tindakan apa yang sebaiknya saya prioritaskan?",
  },
  {
    title: "Rekomendasi Anggaran",
    description: "Pahami usulan alokasi anggaran bulan depan.",
    prompt:
      "Apa rekomendasi anggaran untuk bulan depan? Jelaskan alasan, perubahan alokasi, dan manfaat setiap rekomendasi.",
  },
  {
    title: "Status & Evaluasi",
    description: "Tinjau tindak lanjut dan hasil rekomendasi.",
    prompt:
      "Bagaimana status rekomendasi anggaran saya, dan bagaimana hasil evaluasi rekomendasi yang sudah diterapkan?",
  },
];

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiRequestError) {
    if (error.status === 401) {
      return "Sesi Anda berakhir. Silakan login kembali.";
    }

    if (error.status === 403) {
      return "Anda tidak memiliki izin untuk mengakses percakapan ini.";
    }

    if (error.status === 404) {
      return "Percakapan tidak ditemukan. Silakan pilih percakapan lain.";
    }

    if (error.status === 429) {
      return "Permintaan terlalu banyak. Tunggu sebentar lalu coba kembali.";
    }

    if (error.status === 503) {
      return "Layanan AI sedang tidak tersedia. Silakan coba beberapa saat lagi.";
    }

    if (error.status >= 500) {
      return "Terjadi kendala pada layanan. Silakan coba kembali.";
    }

    return error.message || "Permintaan tidak dapat diproses.";
  }

  if (error instanceof TypeError) {
    return "Tidak dapat terhubung ke backend. Periksa koneksi Anda.";
  }

  return "Terjadi kesalahan yang tidak terduga. Silakan coba kembali.";
}

function getConversationTitle(conversation: AIConversationSummary): string {
  return conversation.title?.trim() || "Percakapan baru";
}

function formatMessageTime(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

export const AIAssistantWidget = forwardRef<
  AIAssistantWidgetHandle,
  AIAssistantWidgetProps
>(function AIAssistantWidget({ onMobileCloseFocus }, ref) {
  const [isOpen, setIsOpen] = useState(false);
  const [isPanelRendered, setIsPanelRendered] = useState(false);
  const [hasLoadedConversations, setHasLoadedConversations] = useState(false);

  const [conversations, setConversations] = useState<AIConversationSummary[]>(
    [],
  );

  const [activeConversationId, setActiveConversationId] = useState<
    string | null
  >(null);

  const [messages, setMessages] = useState<AIMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [lastProvider, setLastProvider] = useState("");
  const [lastModel, setLastModel] = useState("");
  const [isConversationMenuOpen, setIsConversationMenuOpen] = useState(false);

  const [isLoadingConversations, setIsLoadingConversations] = useState(false);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isCreatingConversation, setIsCreatingConversation] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isDeletingConversation, setIsDeletingConversation] = useState(false);

  const panelRef = useRef<HTMLElement | null>(null);
  const launcherButtonRef = useRef<HTMLButtonElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const messageListRef = useRef<HTMLDivElement | null>(null);
  const conversationPickerRef = useRef<HTMLDivElement | null>(null);
  const conversationPickerButtonRef = useRef<HTMLButtonElement | null>(null);
  const conversationOptionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const requestSequenceRef = useRef(0);

  const activeConversation =
    conversations.find(
      (conversation) => conversation.id === activeConversationId,
    ) ?? null;

  const openAssistant = useCallback(() => {
    setIsPanelRendered(true);
    setIsOpen(true);
  }, []);

  useImperativeHandle(ref, () => ({ open: openAssistant }), [openAssistant]);

  const closeAssistant = useCallback(() => {
    setIsConversationMenuOpen(false);
    setIsOpen(false);
    if (window.matchMedia("(max-width: 600px)").matches) {
      onMobileCloseFocus?.();
    } else {
      launcherButtonRef.current?.focus();
    }

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setIsPanelRendered(false);
    }
  }, [onMobileCloseFocus]);

  useGSAP(
    () => {
      const panel = panelRef.current;
      if (!panel || !isPanelRendered) return;

      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        return;
      }

      if (!isOpen) {
        gsap.to(panel, {
          autoAlpha: 0,
          y: 14,
          scale: 0.97,
          duration: 0.18,
          ease: "power2.in",
          onComplete: () => setIsPanelRendered(false),
        });
        return;
      }

      gsap.fromTo(
        panel,
        { autoAlpha: 0, y: 18, scale: 0.96, transformOrigin: "right bottom" },
        {
          autoAlpha: 1,
          y: 0,
          scale: 1,
          duration: 0.28,
          ease: "power3.out",
          clearProps: "opacity,visibility,transform",
        },
      );

      const contentSections = panel.querySelectorAll(
        "[data-ai-entrance]",
      );
      if (contentSections.length) {
        gsap.fromTo(
          contentSections,
          { autoAlpha: 0, y: 8 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.22,
            delay: 0.06,
            stagger: 0.035,
            ease: "power2.out",
            clearProps: "opacity,visibility,transform",
          },
        );
      }

      const promptButtons = panel.querySelectorAll("[data-ai-prompt]");
      if (promptButtons.length) {
        gsap.fromTo(
          promptButtons,
          { autoAlpha: 0, y: 7 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.2,
            delay: 0.14,
            stagger: 0.035,
            ease: "power2.out",
            clearProps: "opacity,visibility,transform",
          },
        );
      }
    },
    { dependencies: [isOpen, isPanelRendered], revertOnUpdate: true },
  );

  useGSAP(
    () => {
      if (
        !isOpen ||
        !messages.length ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        return;
      }

      const messageElements =
        messageListRef.current?.querySelectorAll("[data-ai-message]");
      const latestMessage = messageElements?.[messageElements.length - 1];

      if (latestMessage) {
        gsap.fromTo(
          latestMessage,
          { autoAlpha: 0, y: 9 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.22,
            ease: "power2.out",
            clearProps: "opacity,visibility,transform",
          },
        );
      }
    },
    {
      dependencies: [isOpen, activeConversationId, messages.length],
      scope: panelRef,
      revertOnUpdate: true,
    },
  );

  const loadConversations = useCallback(async () => {
    setIsLoadingConversations(true);
    setError("");

    try {
      const result =
        await apiClient.get<AIConversationSummary[]>("ai/conversations");

      const list = Array.isArray(result) ? result : [];

      setConversations(list);
      setHasLoadedConversations(true);

      setActiveConversationId((current) => {
        if (current && list.some((item) => item.id === current)) {
          return current;
        }

        return list[0]?.id ?? null;
      });
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setIsLoadingConversations(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen || hasLoadedConversations) {
      return;
    }

    void loadConversations();
  }, [isOpen, hasLoadedConversations, loadConversations]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (isConversationMenuOpen) {
          setIsConversationMenuOpen(false);
          conversationPickerButtonRef.current?.focus();
          return;
        }

        closeAssistant();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [closeAssistant, isConversationMenuOpen, isOpen]);

  useEffect(() => {
    if (!isConversationMenuOpen) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !conversationPickerRef.current?.contains(event.target)
      ) {
        setIsConversationMenuOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);

    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [isConversationMenuOpen]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 100);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [isOpen, activeConversationId]);

  useEffect(() => {
    if (!isOpen || !activeConversationId) {
      if (!activeConversationId) {
        setMessages([]);
      }

      return;
    }

    const sequence = ++requestSequenceRef.current;
    let cancelled = false;

    async function fetchMessages() {
      setIsLoadingMessages(true);
      setError("");

      try {
        const result = await apiClient.get<AIConversationDetail>(
          `ai/conversations/${activeConversationId}`,
        );

        if (cancelled || sequence !== requestSequenceRef.current) {
          return;
        }

        setMessages(Array.isArray(result.messages) ? result.messages : []);
      } catch (loadError) {
        if (cancelled || sequence !== requestSequenceRef.current) {
          return;
        }

        setMessages([]);
        setError(getErrorMessage(loadError));
      } finally {
        if (!cancelled && sequence === requestSequenceRef.current) {
          setIsLoadingMessages(false);
        }
      }
    }

    void fetchMessages();

    return () => {
      cancelled = true;
    };
  }, [isOpen, activeConversationId]);

  useEffect(() => {
    const messageList = messageListRef.current;

    if (!messageList) {
      return;
    }

    messageList.scrollTo({
      top: messageList.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, isSending, isLoadingMessages]);

  async function createConversation(): Promise<string | null> {
    if (isCreatingConversation) {
      return null;
    }

    setIsCreatingConversation(true);
    setError("");

    try {
      const created = await apiClient.post<AIConversationSummary>(
        "ai/conversations",
        { title: "Percakapan baru" },
      );

      setConversations((current) => [
        created,
        ...current.filter((item) => item.id !== created.id),
      ]);

      setMessages([]);
      setActiveConversationId(created.id);

      return created.id;
    } catch (createError) {
      setError(getErrorMessage(createError));
      return null;
    } finally {
      setIsCreatingConversation(false);
    }
  }

  async function handleNewConversation() {
    if (isSending || isCreatingConversation) {
      return;
    }

    await createConversation();
    inputRef.current?.focus();
  }

  async function handleSendMessage(
    event?: FormEvent<HTMLFormElement>,
    prompt?: string,
  ) {
    event?.preventDefault();

    const content = (prompt ?? draft).trim();

    if (!content || isSending || isCreatingConversation) {
      return;
    }

    setError("");
    setDraft("");
    setIsSending(true);

    let conversationId = activeConversationId;

    try {
      if (!conversationId) {
        conversationId = await createConversation();

        if (!conversationId) {
          setDraft(content);
          return;
        }
      }

      const optimisticMessage: AIMessage = {
        id: `optimistic-${Date.now()}`,
        role: "USER",
        content,
        createdAt: new Date().toISOString(),
      };

      setMessages((current) => [...current, optimisticMessage]);

      const result = await apiClient.post<AIChatResponse>(
        `ai/conversations/${conversationId}/messages`,
        { content },
      );

      setActiveConversationId(result.conversationId || conversationId);

      setMessages((current) => [
        ...current.filter((message) => message.id !== optimisticMessage.id),
        result.message,
      ]);

      setLastProvider(result.provider || "");
      setLastModel(result.model || "");

      setConversations((current) => {
        const existing = current.find((item) => item.id === conversationId);

        if (!existing) {
          return current;
        }

        return [
          {
            ...existing,
            updatedAt: new Date().toISOString(),
          },
          ...current.filter((item) => item.id !== conversationId),
        ];
      });
    } catch (sendError) {
      setMessages((current) =>
        current.filter((message) => !message.id.startsWith("optimistic-")),
      );

      setDraft(content);
      setError(getErrorMessage(sendError));
    } finally {
      setIsSending(false);
      inputRef.current?.focus();
    }
  }

  async function handleDeleteConversation() {
    if (!activeConversationId || isDeletingConversation || isSending) {
      return;
    }

    const confirmed = window.confirm(
      "Hapus percakapan ini beserta seluruh pesannya? Tindakan ini tidak dapat dibatalkan.",
    );

    if (!confirmed) {
      return;
    }

    setIsDeletingConversation(true);
    setError("");

    try {
      await apiClient.delete<{ message: string }>(
        `ai/conversations/${activeConversationId}`,
      );

      const remaining = conversations.filter(
        (item) => item.id !== activeConversationId,
      );

      setConversations(remaining);
      setMessages([]);
      setActiveConversationId(remaining[0]?.id ?? null);
    } catch (deleteError) {
      setError(getErrorMessage(deleteError));
    } finally {
      setIsDeletingConversation(false);
    }
  }

  function handlePromptClick(prompt: string) {
    setDraft(prompt);
    inputRef.current?.focus();
  }

  function focusConversationOption(index: number) {
    const optionCount = conversations.length + 1;
    const boundedIndex = Math.max(0, Math.min(index, optionCount - 1));

    conversationOptionRefs.current[boundedIndex]?.focus();
  }

  function handleConversationPickerKeyDown(
    event: ReactKeyboardEvent<HTMLButtonElement>,
  ) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") {
      return;
    }

    event.preventDefault();
    setIsConversationMenuOpen(true);

    const selectedIndex = conversations.findIndex(
      (conversation) => conversation.id === activeConversationId,
    );
    const firstIndex = selectedIndex >= 0 ? selectedIndex + 1 : 0;
    const targetIndex =
      event.key === "ArrowDown"
        ? firstIndex
        : selectedIndex >= 0
          ? selectedIndex + 1
          : conversations.length;

    window.requestAnimationFrame(() => focusConversationOption(targetIndex));
  }

  function handleConversationOptionKeyDown(
    event: ReactKeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      focusConversationOption(index + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      focusConversationOption(index - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusConversationOption(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusConversationOption(conversations.length);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setIsConversationMenuOpen(false);
      conversationPickerButtonRef.current?.focus();
    } else if (event.key === "Tab") {
      setIsConversationMenuOpen(false);
    }
  }

  function selectConversation(conversationId: string | null) {
    setIsConversationMenuOpen(false);
    setActiveConversationId(conversationId);

    if (conversationId === activeConversationId) {
      conversationPickerButtonRef.current?.focus();
    }
  }

  return (
    <>
      <button
        type="button"
        ref={launcherButtonRef}
        className={[
          "fixed right-[26px] bottom-[25px] z-[1200] inline-flex h-[62px] min-w-[62px]",
          "items-center justify-center gap-[10px] rounded-full border border-[rgb(186_255_41_/_55%)]",
          "bg-[#baff29] px-[19px] text-[#002a54] cursor-pointer",
          "shadow-[0_12px_34px_rgb(0_0_0_/_32%)]",
          "transition-[transform,box-shadow,background] duration-[180ms] ease-[ease]",
          "hover:-translate-y-[3px] hover:bg-[#d0ff68] hover:shadow-[0_16px_38px_rgb(0_0_0_/_40%)]",
          "focus-visible:outline-[3px] focus-visible:outline-[rgb(186_255_41_/_60%)]",
          "focus-visible:outline-offset-[3px]",
          "max-[600px]:right-4 max-[600px]:bottom-[17px]",
          "max-[600px]:h-14 max-[600px]:min-w-14 max-[600px]:px-4",
          "max-[600px]:hidden",
          "motion-reduce:transform-none motion-reduce:transition-none",
          isOpen
            ? "h-12 min-w-12 p-0 max-[600px]:!h-[46px] max-[600px]:!min-w-[46px] max-[600px]:!p-0"
            : "",
        ].join(" ")}
        aria-label={isOpen ? "Tutup AI Assistant" : "Buka AI Assistant"}
        aria-expanded={isOpen}
        aria-controls="ai-assistant-widget-panel"
        title="Tanya AI Assistant"
        onClick={() => {
          if (isOpen) {
            closeAssistant();
          } else {
            setIsPanelRendered(true);
            setIsOpen(true);
          }
        }}
      >
        {isOpen ? (
          <X size={23} aria-hidden="true" />
        ) : (
          <Sparkles size={24} aria-hidden="true" />
        )}
      </button>

      {isPanelRendered && (
        <section
          id="ai-assistant-widget-panel"
          ref={panelRef}
          className={[
            "fixed right-[26px] bottom-[99px] z-[1199] flex h-[min(650px,calc(100dvh-125px))]",
            "min-h-[360px] w-[min(430px,calc(100vw-32px))] flex-col overflow-hidden",
            "rounded-[20px] border border-[#293440] bg-[#11161d] text-[#fffffa]",
            "shadow-[0_24px_80px_rgb(0_0_0_/_48%),0_4px_16px_rgb(0_0_0_/_28%)]",
            "[color-scheme:dark] [&_*]:box-border",
            "max-[600px]:right-2 max-[600px]:bottom-[76px]",
            "max-[600px]:h-[min(700px,calc(100dvh-91px))] max-[600px]:min-h-[320px]",
            "max-[600px]:w-[calc(100vw-16px)] max-[600px]:rounded-[17px]",
            isOpen ? "" : "pointer-events-none",
          ].join(" ")}
          role="dialog"
          aria-modal="false"
          aria-hidden={!isOpen}
          aria-labelledby="ai-widget-title"
        >
          <header
            data-ai-entrance
            className="flex shrink-0 items-center justify-between gap-3 bg-[linear-gradient(120deg,#080a0e,#11161d)] px-[18px] py-[17px] text-[#fffffa] max-[600px]:p-[14px]"
          >
            <div className="flex min-w-0 items-center gap-[11px]">
              <span className="grid size-[39px] shrink-0 place-items-center rounded-[13px] border border-[rgb(186_255_41_/_28%)] bg-[rgb(186_255_41_/_10%)] text-[#baff29]">
                <Sparkles size={19} aria-hidden="true" />
              </span>

              <div>
                <h2
                  id="ai-widget-title"
                  className="m-0 text-[15px] font-bold tracking-[-0.2px]"
                >
                  AI Assistant
                </h2>
                <p className="mt-1 mb-0 text-[11px] text-[#b0c1d0]">
                  Asisten financial well-being pribadi Anda
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-[5px]">
              <button
                type="button"
                className="grid size-[34px] place-items-center rounded-[10px] border border-[#293440] bg-[#171e27] text-[#fffffa] transition-colors hover:bg-[#1d2732] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-[3px] focus-visible:outline-[rgb(186_255_41_/_55%)] focus-visible:outline-offset-[3px]"
                title="Percakapan baru"
                aria-label="Buat percakapan baru"
                onClick={() => void handleNewConversation()}
                disabled={isCreatingConversation || isSending}
              >
                {isCreatingConversation ? (
                  <LoaderCircle
                    className="animate-spin motion-reduce:animate-none"
                    size={17}
                  />
                ) : (
                  <Plus size={18} />
                )}
              </button>

              <button
                type="button"
                className="grid size-[34px] place-items-center rounded-[10px] border border-[#293440] bg-[#171e27] text-[#fffffa] transition-colors hover:bg-[#1d2732] focus-visible:outline-[3px] focus-visible:outline-[rgb(186_255_41_/_55%)] focus-visible:outline-offset-[3px]"
                title="Tutup"
                aria-label="Tutup AI Assistant"
                onClick={closeAssistant}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          </header>

          <div
            data-ai-entrance
            className="relative z-[4] flex shrink-0 items-center gap-2 border-b border-[#293440] bg-[#0d1219] px-[13px] py-[10px] text-[#9bb2c4]"
          >
            <MessageCircle size={15} aria-hidden="true" />

            <div
              className="relative min-w-0 flex-[1_1_auto]"
              ref={conversationPickerRef}
            >
              <label
                className="sr-only"
                htmlFor="ai-widget-conversation"
              >
                Pilih riwayat percakapan
              </label>

              <button
                id="ai-widget-conversation"
                ref={conversationPickerButtonRef}
                type="button"
                className={[
                  "flex min-h-[34px] w-full min-w-0 items-center justify-between gap-2",
                  "rounded-[9px] border border-[#293440] bg-[#171e27]",
                  "px-[10px] py-[7px] font-[inherit] text-left text-[11px]",
                  "font-semibold text-[#fffffa] cursor-pointer",
                  "transition-[border-color,background] duration-[140ms]",
                  "hover:border-[#526579] hover:bg-[#1d2732]",
                  "focus-visible:outline-[3px] focus-visible:outline-[rgb(186_255_41_/_55%)]",
                  "focus-visible:outline-offset-[3px]",
                  "disabled:cursor-not-allowed disabled:opacity-60",
                  "motion-reduce:transition-none",
                  isConversationMenuOpen
                    ? "border-[#526579] bg-[#1d2732]"
                    : "",
                ].join(" ")}
                aria-haspopup="listbox"
                aria-expanded={isConversationMenuOpen}
                aria-controls={
                  isConversationMenuOpen
                    ? "ai-widget-conversation-options"
                    : undefined
                }
                aria-label={`Percakapan aktif: ${
                  activeConversation
                    ? getConversationTitle(activeConversation)
                    : isLoadingConversations
                      ? "Memuat percakapan"
                      : conversations.length
                        ? "Pilih percakapan"
                        : "Belum ada percakapan"
                }`}
                disabled={isLoadingConversations || isSending}
                onClick={() =>
                  setIsConversationMenuOpen((isOpen) => !isOpen)
                }
                onKeyDown={handleConversationPickerKeyDown}
              >
                <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap">
                  {activeConversation
                    ? getConversationTitle(activeConversation)
                    : isLoadingConversations
                      ? "Memuat percakapan..."
                      : conversations.length
                        ? "Pilih percakapan"
                        : "Belum ada percakapan"}
                </span>
                <ChevronDown
                  className={[
                    "shrink-0 text-[#91a9bc] transition-transform duration-[140ms]",
                    isConversationMenuOpen ? "rotate-180" : "",
                    "motion-reduce:transition-none",
                  ].join(" ")}
                  size={15}
                  aria-hidden="true"
                />
              </button>

              {isConversationMenuOpen && (
                <div
                  id="ai-widget-conversation-options"
                  className={[
                    "absolute top-[calc(100%+6px)] right-0 left-0 z-[5]",
                    "flex max-h-[260px] flex-col gap-[3px]",
                    "overflow-y-auto rounded-[11px] border border-[#293440]",
                    "bg-[#11161d] p-[5px]",
                    "shadow-[0_18px_42px_rgb(0_0_0_/_48%),0_4px_12px_rgb(0_0_0_/_24%)]",
                    "[scrollbar-color:#526579_#11161d] [scrollbar-width:thin]",
                  ].join(" ")}
                  role="listbox"
                  aria-label="Riwayat percakapan"
                >
                  <button
                    ref={(element) => {
                      conversationOptionRefs.current[0] = element;
                    }}
                    type="button"
                    className={[
                      "flex min-h-9 min-w-0 items-center justify-between gap-[10px]",
                      "rounded-[7px] border border-transparent bg-transparent",
                      "px-[9px] py-2 text-left font-[inherit] text-[11px]",
                      "text-[#b0c1d0] cursor-pointer",
                      "transition-[border-color,background,color] duration-[120ms]",
                      "hover:border-[rgb(186_255_41_/_20%)]",
                      "hover:bg-[rgb(186_255_41_/_8%)] hover:text-[#fffffa]",
                      "focus-visible:outline-2 focus-visible:outline-[#baff29]",
                      "focus-visible:outline-offset-[-2px]",
                      "motion-reduce:transition-none",
                      !activeConversationId
                        ? "border-[rgb(186_255_41_/_20%)] bg-[rgb(186_255_41_/_8%)] text-[#baff29]"
                        : "",
                    ].join(" ")}
                    role="option"
                    aria-selected={!activeConversationId}
                    onClick={() => selectConversation(null)}
                    onKeyDown={(event) =>
                      handleConversationOptionKeyDown(event, 0)
                    }
                  >
                    <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap">
                      {isLoadingConversations
                        ? "Memuat percakapan..."
                        : conversations.length
                          ? "Pilih percakapan"
                          : "Belum ada percakapan"}
                    </span>
                    {!activeConversationId && (
                      <Check size={15} className="shrink-0" aria-hidden="true" />
                    )}
                  </button>

                  {conversations.map((conversation, index) => {
                    const isSelected =
                      conversation.id === activeConversationId;

                    return (
                      <button
                        key={conversation.id}
                        ref={(element) => {
                          conversationOptionRefs.current[index + 1] = element;
                        }}
                        type="button"
                        className={[
                          "flex min-h-9 min-w-0 items-center justify-between gap-[10px]",
                          "rounded-[7px] border border-transparent bg-transparent",
                          "px-[9px] py-2 text-left font-[inherit] text-[11px]",
                          "text-[#b0c1d0] cursor-pointer",
                          "transition-[border-color,background,color] duration-[120ms]",
                          "hover:border-[rgb(186_255_41_/_20%)]",
                          "hover:bg-[rgb(186_255_41_/_8%)] hover:text-[#fffffa]",
                          "focus-visible:outline-2 focus-visible:outline-[#baff29]",
                          "focus-visible:outline-offset-[-2px]",
                          "motion-reduce:transition-none",
                          isSelected
                            ? "border-[rgb(186_255_41_/_20%)] bg-[rgb(186_255_41_/_8%)] text-[#baff29]"
                            : "",
                        ].join(" ")}
                        role="option"
                        aria-selected={isSelected}
                        onClick={() =>
                          selectConversation(conversation.id)
                        }
                        onKeyDown={(event) =>
                          handleConversationOptionKeyDown(event, index + 1)
                        }
                      >
                        <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap">
                          {getConversationTitle(conversation)}
                        </span>
                        {isSelected && (
                          <Check
                            size={15}
                            className="shrink-0"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {activeConversation && (
              <button
                type="button"
                className="grid size-[30px] shrink-0 place-items-center rounded-[9px] border border-[rgb(229_72_77_/_30%)] bg-[#171e27] text-[#ff9292] hover:bg-[rgb(229_72_77_/_10%)] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-[3px] focus-visible:outline-[rgb(186_255_41_/_55%)] focus-visible:outline-offset-[3px]"
                aria-label="Hapus percakapan aktif"
                title="Hapus percakapan"
                onClick={() => void handleDeleteConversation()}
                disabled={isDeletingConversation || isSending}
              >
                {isDeletingConversation ? (
                  <LoaderCircle
                    className="animate-spin motion-reduce:animate-none"
                    size={15}
                  />
                ) : (
                  <Trash2 size={15} />
                )}
              </button>
            )}
          </div>

          {error && (
            <div
              className="mx-3 mt-[10px] flex shrink-0 items-start gap-2 rounded-[10px] border border-[rgb(229_72_77_/_28%)] bg-[rgb(229_72_77_/_8%)] p-[10px] text-[11px] leading-[1.55] text-[#ff9292]"
              role="alert"
            >
              <AlertCircle size={16} className="mt-px shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1">{error}</span>
              <button
                type="button"
                className="grid size-[22px] shrink-0 place-items-center rounded-md border-0 bg-transparent text-inherit hover:bg-[rgb(229_72_77_/_14%)] focus-visible:outline-[3px] focus-visible:outline-[rgb(186_255_41_/_55%)] focus-visible:outline-offset-[3px]"
                aria-label="Tutup pesan error"
                onClick={() => setError("")}
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          )}

          <div
            data-ai-entrance
            className="flex min-h-0 flex-1 flex-col gap-[14px] overflow-y-auto overscroll-contain px-[14px] py-[17px] [scroll-behavior:smooth] [scrollbar-color:#526579_#11161d] [scrollbar-width:thin] max-[600px]:px-[11px] max-[600px]:py-[14px]"
            ref={messageListRef}
            aria-live="polite"
            aria-label="Percakapan dengan AI"
          >
            {isLoadingMessages || isLoadingConversations ? (
              <div className="flex flex-1 items-center justify-center gap-[9px] text-xs text-[#9bb2c4]">
                <LoaderCircle
                  className="animate-spin motion-reduce:animate-none"
                  size={22}
                />
                <span>Menyiapkan percakapan...</span>
              </div>
            ) : messages.filter((message) => message.role !== "SYSTEM")
                .length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center px-0 pt-[9px] pb-4 text-center [@media(max-height:650px)_and_(min-width:601px)]:justify-start">
                <span className="grid size-14 place-items-center rounded-[18px] border border-[rgb(186_255_41_/_24%)] bg-[#171e27] text-[#baff29]">
                  <Bot size={27} aria-hidden="true" />
                </span>

                <h3 className="mt-[15px] mb-[7px] text-[15px] font-bold text-[#fffffa]">
                  Apa yang ingin Anda pahami?
                </h3>

                <p className="m-0 max-w-[320px] text-[11px] leading-[1.7] text-[#9bb2c4] max-[600px]:max-w-[290px]">
                  Saya dapat membantu membaca kondisi keuangan, menjelaskan
                  insight, membahas rekomendasi anggaran, dan mengevaluasi hasil
                  penerapannya berdasarkan konteks akun Anda.
                </p>

                <div className="mt-4 flex w-full items-center justify-between gap-2 text-left">
                  <span className="text-[10px] font-extrabold text-[#d3dee7]">
                    Coba mulai dari sini
                  </span>
                  <small className="text-[9px] text-[#91a9bc]">
                    Pilih topik untuk mengisi pesan
                  </small>
                </div>

                <div className="mt-2 grid w-full gap-[7px]">
                  {QUICK_PROMPTS.map((item) => (
                    <button
                      data-ai-prompt
                      type="button"
                      key={item.title}
                      className="flex items-center gap-[10px] rounded-[11px] border border-[#293440] bg-[#0d1219] px-[11px] py-[9px] text-left text-[#d3dee7] transition-[border-color,background,transform] hover:-translate-y-px hover:border-[rgb(186_255_41_/_42%)] hover:bg-[#171e27] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-[3px] focus-visible:outline-[rgb(186_255_41_/_55%)] focus-visible:outline-offset-[3px] motion-reduce:transition-none"
                      onClick={() => handlePromptClick(item.prompt)}
                      disabled={isSending}
                    >
                      <span className="grid size-[29px] shrink-0 place-items-center rounded-[9px] bg-[#171e27] text-[#baff29]">
                        <Sparkles size={14} aria-hidden="true" />
                      </span>
                      <span className="flex min-w-0 flex-col gap-[3px]">
                        <strong className="text-[10px] font-extrabold text-[#fffffa]">
                          {item.title}
                        </strong>
                        <small className="text-[9px] leading-[1.4] text-[#9bb2c4]">
                          {item.description}
                        </small>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages
                .filter((message) => message.role !== "SYSTEM")
                .map((message) => (
                  <article
                    data-ai-message
                    className={`flex max-w-[95%] items-start gap-[7px] max-[600px]:max-w-full ${
                      message.role === "USER" ? "self-end" : "self-start"
                    }`}
                    key={message.id}
                  >
                    {message.role !== "USER" && (
                      <span className="grid size-[27px] shrink-0 place-items-center rounded-[9px] bg-[#171e27] text-[#baff29]">
                        <Sparkles size={13} aria-hidden="true" />
                      </span>
                    )}

                    <div
                      className={`min-w-0 border border-[#293440] bg-[#0d1219] p-[10px_11px] ${
                        message.role === "USER"
                          ? "rounded-[12px_4px_12px_12px] border-[rgb(186_255_41_/_24%)] bg-[rgb(186_255_41_/_10%)]"
                          : "rounded-[4px_12px_12px]"
                      }`}
                    >
                      <div className="mb-[5px] flex flex-wrap items-center gap-2">
                        <strong className="text-[10px] text-[#d3dee7]">
                          {message.role === "USER" ? "Anda" : "AI Assistant"}
                        </strong>
                        <time className="text-[9px] text-[#91a9bc]">
                          {formatMessageTime(message.createdAt)}
                        </time>
                      </div>

                      <p className="m-0 whitespace-pre-wrap [overflow-wrap:anywhere] text-xs leading-[1.7] text-[#fffffa]">
                        {message.content}
                      </p>
                    </div>
                  </article>
                ))
            )}

            {isSending && (
              <div
                className="flex items-center gap-2 px-[2px] pb-1 text-[11px] text-[#9bb2c4]"
                role="status"
              >
                <LoaderCircle
                  className="animate-spin motion-reduce:animate-none"
                  size={15}
                />
                AI sedang menyiapkan jawaban...
              </div>
            )}
          </div>

          {lastProvider && (
            <div
              className="shrink-0 px-[14px] pt-[5px] text-right text-[9px] text-[#9bb2c4]"
              title={`Model: ${lastModel}`}
            >
              Provider: {lastProvider}
            </div>
          )}

          <form
            data-ai-entrance
            className="mx-3 mt-[10px] shrink-0 rounded-[13px] border border-[#293440] bg-[#0d1219] p-[10px_11px_8px] transition-[border-color,box-shadow] focus-within:border-[#baff29] focus-within:shadow-[0_0_0_3px_rgb(186_255_41_/_10%)]"
            onSubmit={(event) => void handleSendMessage(event)}
          >
            <label
              className="sr-only"
              htmlFor="ai-widget-message-input"
            >
              Pesan untuk AI Assistant
            </label>

            <textarea
              id="ai-widget-message-input"
              ref={inputRef}
              className="block min-h-[43px] max-h-[120px] w-full resize-none border-0 bg-transparent text-xs leading-[1.6] text-[#fffffa] outline-none placeholder:text-[#91a9bc] disabled:cursor-not-allowed disabled:opacity-60"
              style={{ outline: "none", resize: "none" }}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Tanyakan tentang kondisi keuangan, insight, atau rekomendasi Anda..."
              rows={2}
              maxLength={8000}
              disabled={isSending || isCreatingConversation}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
            />

            <div className="flex items-center justify-between gap-[10px] border-t border-[#293440] pt-[7px]">
              <span className="text-[9px] leading-[1.4] text-[#91a9bc]">
                Enter untuk kirim · Shift + Enter untuk baris baru
              </span>

              <button
                type="submit"
                className="grid size-[34px] shrink-0 place-items-center rounded-[10px] border-0 bg-[#baff29] text-[#002a54] transition-colors hover:bg-[#d0ff68] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-[3px] focus-visible:outline-[rgb(186_255_41_/_55%)] focus-visible:outline-offset-[3px]"
                aria-label="Kirim pesan"
                disabled={!draft.trim() || isSending || isCreatingConversation}
              >
                {isSending ? (
                  <LoaderCircle
                    className="animate-spin motion-reduce:animate-none"
                    size={17}
                  />
                ) : (
                  <Send size={17} aria-hidden="true" />
                )}
              </button>
            </div>
          </form>

          <footer
            data-ai-entrance
            className="flex shrink-0 items-start gap-[7px] bg-[#080a0e] px-[14px] pt-[11px] pb-[13px] text-[9px] leading-[1.55] text-[#9bb2c4]"
          >
            <ShieldCheck
              className="mt-px shrink-0 text-[#baff29]"
              size={14}
              aria-hidden="true"
            />
            <span className="min-w-0">
              Konteks keuangan berasal dari akun yang sedang login. Periksa
              kembali saran AI sebelum mengambil keputusan keuangan.
            </span>
          </footer>
        </section>
      )}
    </>
  );
});
