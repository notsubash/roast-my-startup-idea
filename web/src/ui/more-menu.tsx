"use client";

import Link from "next/link";
import { MoreHorizontal } from "lucide-react";
import type { ReactNode } from "react";

import { secondaryCtaClass } from "@/lib/cta-classes";
import { cn } from "@/lib/utils";
import { Menu, useMenuClose } from "@/ui/menu";

/**
 * Shared ⋯ overflow menu. Outside click, Escape, and item select dismiss.
 */
export function MoreMenu({
  label = "More",
  iconOnly = false,
  align = "left",
  children,
  className,
}: {
  label?: string;
  iconOnly?: boolean;
  align?: "left" | "right";
  children: ReactNode;
  className?: string;
}) {
  return (
    <Menu
      label={label}
      align={align}
      className={className}
      triggerClassName={cn(
        secondaryCtaClass,
        "list-none gap-2",
      )}
      trigger={
        <>
          <MoreHorizontal className="size-4" aria-hidden />
          {iconOnly ? <span className="sr-only">{label}</span> : label}
        </>
      }
    >
      {children}
    </Menu>
  );
}

const itemClass =
  "flex w-full min-h-11 items-center gap-2 px-4 py-2 font-sans text-sm text-ink hover:bg-paper-2 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-cta disabled:pointer-events-none disabled:opacity-50";

export function MoreMenuItem({
  children,
  href,
  onClick,
  disabled = false,
  className,
}: {
  children: ReactNode;
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
  className?: string;
}) {
  const close = useMenuClose();

  const handleActivate = () => {
    if (disabled) return;
    onClick?.();
    close?.();
  };

  if (href) {
    return (
      <Link
        href={href}
        role="menuitem"
        aria-disabled={disabled || undefined}
        tabIndex={disabled ? -1 : undefined}
        className={cn(itemClass, disabled && "pointer-events-none opacity-50", className)}
        onClick={(event) => {
          if (disabled) {
            event.preventDefault();
            return;
          }
          close?.();
        }}
      >
        {children}
      </Link>
    );
  }
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      aria-busy={disabled || undefined}
      className={cn(itemClass, "text-left", className)}
      onClick={handleActivate}
    >
      {children}
    </button>
  );
}
