import { useEffect, useRef, useState } from "react";
import { animate } from "animejs";

interface AnimatedNumberValueProps {
  value: number;
  format?: (value: number) => string;
  duration?: number;
  className?: string;
}

function formatNumber(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 2,
  }).format(value);
}

export function AnimatedNumberValue({
  value,
  format = formatNumber,
  duration = 800,
  className,
}: AnimatedNumberValueProps) {
  const isValidValue = Number.isFinite(value);
  const target = isValidValue ? value : 0;
  const [animatedValue, setAnimatedValue] = useState(0);
  const currentValue = useRef(0);
  const prefersReducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    if (prefersReducedMotion) {
      currentValue.current = target;
      return;
    }

    const counter = { value: currentValue.current };
    const animation = animate(counter, {
      value: target,
      duration,
      ease: "out(3)",
      onUpdate: () => {
        currentValue.current = counter.value;
        setAnimatedValue(counter.value);
      },
    });

    return () => {
      animation.cancel();
    };
  }, [duration, prefersReducedMotion, target]);

  return (
    <span className={className} aria-label={isValidValue ? format(target) : "—"}>
      {isValidValue
        ? format(prefersReducedMotion ? target : animatedValue)
        : "—"}
    </span>
  );
}
