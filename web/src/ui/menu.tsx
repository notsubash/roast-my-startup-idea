"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { cn } from "@/lib/utils";

type MenuContextValue = {
  close: () => void;
  open: boolean;
};

const MenuContext = createContext<MenuContextValue | null>(null);

export function useMenuClose(): (() => void) | undefined {
  return useContext(MenuContext)?.close;
}

/**
 * Floating action menu with outside-click + Escape dismiss.
 * Use for Add… / More / Advanced; keep content `<details>` for inline disclosure.
 */
export function Menu({
  label,
  trigger,
  children,
  align = "left",
  placement = "bottom",
  className,
  triggerClassName,
  panelClassName,
}: {
  label: string;
  trigger: ReactNode;
  children: ReactNode;
  align?: "left" | "right" | "center";
  placement?: "bottom" | "top";
  className?: string;
  triggerClassName?: string;
  panelClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: PointerEvent) => {
      const root = rootRef.current;
      if (!root) return;
      if (event.target instanceof Node && !root.contains(event.target)) {
        setOpen(false);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
      }
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <MenuContext.Provider value={{ close, open }}>
      <div ref={rootRef} className={cn("relative", className)}>
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={menuId}
          aria-label={label}
          className={triggerClassName}
          onClick={() => setOpen((value) => !value)}
        >
          {trigger}
        </button>
        {open ? (
          <div
            id={menuId}
            role="menu"
            aria-label={label}
            className={cn(
              "absolute z-20 min-w-44 rounded-ui border border-rule-soft bg-card py-1 shadow-soft",
              placement === "bottom" ? "mt-1 top-full" : "mb-2 bottom-full",
              align === "right" && "right-0",
              align === "left" && "left-0",
              align === "center" && "left-1/2 -translate-x-1/2",
              panelClassName,
            )}
          >
            {children}
          </div>
        ) : null}
      </div>
    </MenuContext.Provider>
  );
}
