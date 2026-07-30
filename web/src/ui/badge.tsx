import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-ui border px-2 py-0.5 font-sans text-xs font-semibold uppercase tracking-wide",
  {
    variants: {
      variant: {
        /* Ink text on tinted fill — small type needs ≥4.5:1 (semantic color alone on /10 fails AA). */
        default: "border-rule-soft bg-paper-2 text-ink",
        pass: "border-pass/40 bg-pass/10 text-ink",
        fail: "border-fail/40 bg-fail/10 text-ink",
        conditional: "border-conditional/40 bg-conditional/10 text-ink",
        heat: "border-cta/40 bg-cta/10 text-ink",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function Badge({
  className,
  variant,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
