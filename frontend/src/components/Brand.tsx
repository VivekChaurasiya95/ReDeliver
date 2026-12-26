import Link from "next/link";
import { cx } from "@/lib/format";

export function Brand({
  href = "/",
  inverse = false,
  subtitle,
  compact = false,
}: {
  href?: string;
  inverse?: boolean;
  subtitle?: string;
  compact?: boolean;
}) {
  return (
    <Link href={href} className="focus-ring inline-flex items-center gap-2.5 rounded-lg">
      <img
        src="/logo.svg"
        alt=""
        className={cx("rounded-md object-cover", compact ? "h-8 w-8" : "h-9 w-9")}
      />
      <span>
        <span
          className={cx(
            "block font-display font-bold tracking-[-0.02em]",
            compact ? "text-[15px]" : "text-base",
            inverse ? "text-white" : "text-ink"
          )}
        >
          ReDeliver
        </span>
        {subtitle && (
          <span className={cx("block text-[11px]", inverse ? "text-white/60" : "text-ink-muted")}>
            {subtitle}
          </span>
        )}
      </span>
    </Link>
  );
}
