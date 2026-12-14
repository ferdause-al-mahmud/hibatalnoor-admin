import { cn } from "@/lib/cn";

/** +5 in green, −2 in red, 0 in grey. */
export function StockChange({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("font-semibold tabular-nums", value > 0 ? "text-good" : value < 0 ? "text-bad" : "text-muted", className)}>
      {value > 0 ? `+${value}` : value < 0 ? `−${Math.abs(value)}` : "0"}
    </span>
  );
}
