import { useEffect, useRef, useState } from "react";
import { formatIN } from "@/lib/demo-feed";

export function OdometerNumber({
  value,
  prefix = "",
  className = "",
}: {
  value: number;
  prefix?: string;
  className?: string;
}) {
  const text = prefix + formatIN(value);
  const prevText = useRef(text);
  const [changedIdx, setChangedIdx] = useState<number[]>([]);

  useEffect(() => {
    const before = prevText.current;
    if (before === text) return;
    const idx: number[] = [];
    for (let i = 0; i < text.length; i++) {
      if (before[i] !== text[i]) idx.push(i);
    }
    prevText.current = text;
    setChangedIdx(idx);
    const t = setTimeout(() => setChangedIdx([]), 520);
    return () => clearTimeout(t);
  }, [text]);

  return (
    <span className={`inline-flex tabular-nums ${className}`}>
      {text.split("").map((c, i) => (
        <span
          key={i}
          className={changedIdx.includes(i) ? "animate-digit-pop text-accent-lime" : undefined}
        >
          {c}
        </span>
      ))}
    </span>
  );
}
