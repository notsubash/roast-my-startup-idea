import { cn } from "@/lib/utils";

type GavelLogoProps = {
  className?: string;
  size?: number;
  /** Show the product name next to the mark (preferred in nav / chrome). */
  showName?: boolean;
  /** Prefer white mark on dark surfaces. */
  inverted?: boolean;
};

/** Inline mark keeps brand crisp at small sizes without the old raster SVG. */
function GavelMark({ size, inverted }: { size: number; inverted?: boolean }) {
  const ground = inverted ? "#ffffff" : "#0a0a0b";
  const ink = inverted ? "#0a0a0b" : "#f4f4f5";
  const accent = "#0c4a6e";

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 32 32"
      width={size}
      height={size}
      className="shrink-0"
      aria-hidden
    >
      <rect x="4" y="4" width="24" height="24" rx="4" fill={ground} />
      <path d="M10 20.5h12" stroke={ink} strokeWidth="2" strokeLinecap="round" />
      <path d="M16 9.5v8" stroke={ink} strokeWidth="2" strokeLinecap="round" />
      <path d="M11.5 11.5h9" stroke={accent} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function GavelLogo({
  className,
  size = 32,
  showName = false,
  inverted = false,
}: GavelLogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <GavelMark size={size} inverted={inverted} />
      {showName ? (
        <span
          className={cn(
            "font-sans text-base font-semibold tracking-tight",
            inverted ? "text-on-ink" : "text-ink",
          )}
        >
          Gavel
        </span>
      ) : (
        <span className="sr-only">Gavel</span>
      )}
    </span>
  );
}
