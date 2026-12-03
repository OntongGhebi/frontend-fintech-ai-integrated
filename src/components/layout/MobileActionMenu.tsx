import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { useGSAP } from "@gsap/react";
import { ArrowLeftRight, Menu, Plus, Sparkles, X } from "lucide-react";
import { Link } from "react-router-dom";
import gsap from "gsap";

gsap.registerPlugin(useGSAP);

interface MobileActionMenuProps {
  triggerRef: RefObject<HTMLButtonElement | null>;
  showTransactionActions: boolean;
  onOpenAssistant: () => void;
}

const actionButtonClassName =
  "group absolute grid size-11 place-items-center rounded-full border border-[#293440] bg-[#11161d] text-[#baff29] shadow-[0_8px_24px_rgb(0_0_0_/_36%)] transition-colors hover:border-[#baff29] hover:bg-[#baff29] hover:text-[#002a54] focus-visible:border-[#baff29] focus-visible:bg-[#baff29] focus-visible:text-[#002a54] focus-visible:outline-2 focus-visible:outline-[rgb(186_255_41_/_55%)] focus-visible:outline-offset-2";

export function MobileActionMenu({
  triggerRef,
  showTransactionActions,
  onOpenAssistant,
}: MobileActionMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isRendered, setIsRendered] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const backdropRef = useRef<HTMLButtonElement | null>(null);

  const closeMenu = useCallback(() => {
    setIsOpen(false);

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setIsRendered(false);
    }
  }, []);

  useGSAP(
    () => {
      const menu = menuRef.current;
      const backdrop = backdropRef.current;
      if (!menu || !backdrop || !isRendered) return;

      const actions = menu.querySelectorAll<HTMLElement>(
        "[data-mobile-action]",
      );

      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        gsap.set(backdrop, {
          autoAlpha: isOpen ? 1 : 0,
          backdropFilter: isOpen ? "blur(2px)" : "blur(0px)",
        });
        if (!isOpen) setIsRendered(false);
        return;
      }

      if (isOpen) {
        gsap.fromTo(
          backdrop,
          { autoAlpha: 0, backdropFilter: "blur(0px)" },
          {
            autoAlpha: 1,
            backdropFilter: "blur(2px)",
            duration: 0.22,
            ease: "power2.out",
          },
        );
        gsap.fromTo(
          actions,
          { autoAlpha: 0, scale: 0.65, x: 18, y: 12 },
          {
            autoAlpha: 1,
            scale: 1,
            x: 0,
            y: 0,
            duration: 0.22,
            stagger: 0.035,
            ease: "back.out(1.5)",
            clearProps: "opacity,visibility,transform",
          },
        );
        return;
      }

      gsap.to(backdrop, {
        autoAlpha: 0,
        backdropFilter: "blur(0px)",
        duration: 0.16,
        ease: "power2.in",
      });
      gsap.to(actions, {
        autoAlpha: 0,
        scale: 0.65,
        x: 18,
        y: 12,
        duration: 0.16,
        stagger: { each: 0.02, from: "end" },
        ease: "power2.in",
        onComplete: () => setIsRendered(false),
      });
    },
    { dependencies: [isOpen, isRendered], revertOnUpdate: true },
  );

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closeMenu();
        triggerRef.current?.focus();
        return;
      }

      if (event.key !== "Tab") return;

      const actions = menuRef.current?.querySelectorAll<HTMLElement>(
        "a[href], button:not([disabled])",
      );
      if (!actions?.length) return;

      const firstAction = actions[0];
      const lastAction = actions[actions.length - 1];

      if (event.shiftKey && document.activeElement === firstAction) {
        event.preventDefault();
        lastAction.focus();
      } else if (!event.shiftKey && document.activeElement === lastAction) {
        event.preventDefault();
        firstAction.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [closeMenu, isOpen, triggerRef]);

  useEffect(() => {
    if (!isOpen) return;

    menuRef.current
      ?.querySelector<HTMLElement>("a[href], button:not([disabled])")
      ?.focus();
  }, [isOpen]);

  const openMenu = () => {
    setIsRendered(true);
    setIsOpen(true);
  };

  const closeMenuAndRestoreFocus = () => {
    closeMenu();
    triggerRef.current?.focus();
  };

  const handleOpenAssistant = () => {
    closeMenu();
    onOpenAssistant();
  };

  const triggerLabel = isOpen ? "Tutup menu aksi" : "Buka menu aksi";

  return (
    <div className="fixed right-4 bottom-[17px] z-[1201] hidden size-[240px] max-[600px]:block">
      {isRendered && (
        <button
          ref={backdropRef}
          type="button"
          className="fixed inset-0 z-[1200] cursor-default border-0 bg-[rgb(19_28_48_/_36%)] p-0 backdrop-blur-[2px]"
          aria-label="Tutup menu aksi"
          onClick={closeMenuAndRestoreFocus}
        />
      )}

      {isRendered && (
        <div
          id="mobile-action-menu"
          ref={menuRef}
          className="pointer-events-none absolute inset-0 z-[1201]"
          role="dialog"
          aria-modal="true"
          aria-label="Aksi cepat"
          aria-hidden={!isOpen}
          inert={!isOpen}
        >
          {showTransactionActions && (
            <>
              <Link
                data-mobile-action
                to="/transactions/transfer"
                className={`${actionButtonClassName} left-[90px] top-[190px] pointer-events-auto`}
                aria-label="Transfer dana"
                title="Transfer dana"
                tabIndex={isOpen ? 0 : -1}
                onClick={closeMenu}
              >
                <ArrowLeftRight
                  size={18}
                  className="!text-[#baff29] group-hover:!text-[#002a54] group-focus-visible:!text-[#002a54]"
                  aria-hidden="true"
                />
              </Link>

              <Link
                data-mobile-action
                to="/transactions/new"
                className={`${actionButtonClassName} left-[120px] top-[120px] pointer-events-auto`}
                aria-label="Tambah transaksi"
                title="Tambah transaksi"
                tabIndex={isOpen ? 0 : -1}
                onClick={closeMenu}
              >
                <Plus
                  size={21}
                  className="!text-[#baff29] group-hover:!text-[#002a54] group-focus-visible:!text-[#002a54]"
                  aria-hidden="true"
                />
              </Link>
            </>
          )}

          <button
            data-mobile-action
            type="button"
            className={`${actionButtonClassName} left-[190px] top-[90px] pointer-events-auto`}
            aria-label="Buka AI Assistant"
            title="AI Assistant"
            tabIndex={isOpen ? 0 : -1}
            onClick={handleOpenAssistant}
          >
            <Sparkles size={19} aria-hidden="true" />
          </button>
        </div>
      )}

      <button
        ref={triggerRef}
        type="button"
        className={[
          "absolute right-0 bottom-0 inline-flex size-14 items-center justify-center",
          "z-[1202]",
          "rounded-full border border-[rgb(186_255_41_/_55%)] bg-[#baff29] text-[#002a54]",
          "shadow-[0_12px_34px_rgb(0_0_0_/_32%)] transition-[transform,box-shadow,background]",
          "duration-[180ms] ease-[ease] hover:-translate-y-[3px] hover:bg-[#d0ff68]",
          "focus-visible:outline-[3px] focus-visible:outline-[rgb(186_255_41_/_60%)] focus-visible:outline-offset-[3px]",
          "motion-reduce:transform-none motion-reduce:transition-none",
          isOpen ? "rotate-90" : "",
        ].join(" ")}
        aria-label={triggerLabel}
        aria-expanded={isOpen}
        aria-controls={isRendered ? "mobile-action-menu" : undefined}
        title={triggerLabel}
        onClick={() => (isOpen ? closeMenu() : openMenu())}
      >
        {isOpen ? (
          <X size={21} aria-hidden="true" />
        ) : (
          <Menu size={21} aria-hidden="true" />
        )}
      </button>
    </div>
  );
}
