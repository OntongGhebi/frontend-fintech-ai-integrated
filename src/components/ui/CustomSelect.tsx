import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Check, ChevronDown } from "lucide-react";

export interface CustomSelectOption {
  value: string;
  label: string;
  description?: string;
}

interface CustomSelectProps {
  id: string;
  label: string;
  value: string;
  options: CustomSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  className?: string;
}

export function CustomSelect({
  id,
  label,
  value,
  options,
  onChange,
  placeholder = "Pilih opsi",
  disabled = false,
  required = false,
  className = "",
}: CustomSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listboxRef = useRef<HTMLDivElement>(null);
  const selectedIndex = options.findIndex((option) => option.value === value);
  const selectedOption = options[selectedIndex];
  const listboxId = `${id}-options`;
  const labelId = `${id}-label`;
  const valueId = `${id}-value`;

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

  function openAt(index: number) {
    if (disabled || options.length === 0) return;
    setActiveIndex(Math.max(0, Math.min(index, options.length - 1)));
    setIsOpen(true);
  }

  function selectOption(index: number) {
    const option = options[index];
    if (!option) return;

    onChange(option.value);
    setIsOpen(false);
    triggerRef.current?.focus();
  }

  function handleTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      openAt(selectedIndex >= 0 ? selectedIndex : 0);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      openAt(selectedIndex >= 0 ? selectedIndex : options.length - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      openAt(0);
    } else if (event.key === "End") {
      event.preventDefault();
      openAt(options.length - 1);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (isOpen) {
        setIsOpen(false);
      } else {
        openAt(selectedIndex >= 0 ? selectedIndex : 0);
      }
    }
  }

  function handleListboxKeyDown(event: KeyboardEvent<HTMLDivElement>) {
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
    <div
      className={`relative grid min-w-0 gap-[7px] ${className}`}
      ref={rootRef}
    >
      <label
        className="text-[11px] font-medium text-[#d2dfeb]"
        id={labelId}
        htmlFor={id}
      >
        {label}
        {required && (
          <span className="ml-1 text-[#baff29]" aria-hidden="true">
            *
          </span>
        )}
      </label>
      <button
        id={id}
        type="button"
        ref={triggerRef}
        className={`flex h-[41px] w-full min-w-0 items-center justify-between gap-3 rounded-[9px] border bg-[#111820] px-[11px] text-left text-[11px] text-[#dbe2e7] transition-[border-color,background-color,box-shadow] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#baff29] disabled:cursor-not-allowed disabled:opacity-50 ${
          isOpen
            ? "border-[#baff29]/70 bg-[#171e27] ring-2 ring-[#baff29]/10"
            : "border-[#34404d] hover:border-[#66829b]"
        }`}
        aria-labelledby={`${labelId} ${valueId}`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        aria-required={required}
        disabled={disabled}
        onClick={() => {
          if (isOpen) {
            setIsOpen(false);
          } else {
            openAt(selectedIndex >= 0 ? selectedIndex : 0);
          }
        }}
        onKeyDown={handleTriggerKeyDown}
      >
        <span id={valueId} className="min-w-0 truncate">
          {selectedOption?.label ?? placeholder}
        </span>
        <ChevronDown
          className={`shrink-0 text-[#91a0ad] transition-transform duration-150 ${
            isOpen ? "rotate-180 text-[#baff29]" : ""
          }`}
          size={15}
          aria-hidden="true"
        />
      </button>

      {isOpen && (
        <div
          id={listboxId}
          ref={listboxRef}
          className="absolute top-[calc(100%+8px)] left-0 z-[80] max-h-60 w-full overflow-y-auto rounded-xl border border-[#34404d] bg-[#111820] p-1.5 text-[#f5f7f3] shadow-[0_20px_55px_rgba(0,0,0,0.5)] outline-none"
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
                className={`flex min-h-9 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 transition-colors ${
                  isActive ? "bg-[#1d2732]" : "hover:bg-[#1d2732]"
                }`}
                role="option"
                aria-selected={isSelected}
                onPointerEnter={() => setActiveIndex(index)}
                onClick={() => selectOption(index)}
              >
                <span className="grid min-w-0 gap-[3px]">
                  <span
                    className={`truncate text-[11px] font-medium ${
                      isSelected ? "text-[#baff29]" : "text-[#f5f7f3]"
                    }`}
                  >
                    {option.label}
                  </span>
                  {option.description && (
                    <span className="truncate text-[9px] text-[#91a0ad]">
                      {option.description}
                    </span>
                  )}
                </span>
                {isSelected && (
                  <Check
                    className="shrink-0 text-[#baff29]"
                    size={14}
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
