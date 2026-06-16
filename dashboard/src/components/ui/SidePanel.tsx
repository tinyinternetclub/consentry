import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";

interface SidePanelProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  hideClose?: boolean;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export default function SidePanel({
  open,
  onClose,
  title,
  hideClose,
  children,
  footer,
}: SidePanelProps) {
  const [isRendered, setIsRendered] = useState(open);
  const [isVisible, setIsVisible] = useState(false);
  const exitDurationMs = 280;

  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [open, onClose]);

  useEffect(() => {
    if (open) {
      setIsRendered(true);
      const frame = requestAnimationFrame(() => setIsVisible(true));
      return () => cancelAnimationFrame(frame);
    }

    setIsVisible(false);
    const timeout = window.setTimeout(
      () => setIsRendered(false),
      exitDurationMs,
    );
    return () => window.clearTimeout(timeout);
  }, [open]);

  if (typeof document === "undefined") return null;
  if (!isRendered) return null;

  return createPortal(
    <>
      <div
        className={`side-panel-root fixed inset-0 z-[300] bg-black/20 backdrop-blur-sm transition-opacity duration-300 ${isVisible ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"}`}
        onClick={onClose}
      />
      <div
        className="side-panel-root fixed inset-y-0 right-0 z-[310] w-[480px] max-w-[90vw] flex flex-col bg-neutral-50 border-l border-neutral-200 will-change-transform dark:bg-[#161616] dark:border-neutral-800"
        style={{
          animation: open
            ? "side-panel-enter 380ms cubic-bezier(0.16, 1, 0.3, 1) both"
            : "side-panel-exit 280ms cubic-bezier(0.55, 0.02, 0.78, 0.2) both",
        }}
      >
        <div className="flex items-start justify-between px-8 py-5 flex-shrink-0">
          {typeof title === "string" ? (
            <span className="font-mono text-xl text-neutral-900 dark:text-neutral-100 leading-snug break-all pr-4">
              {title}
            </span>
          ) : (
            title
          )}
          {!hideClose && (
            <button
              onClick={onClose}
              className="flex-shrink-0 w-7 h-7 flex items-center justify-center rounded-md text-neutral-400 hover:text-neutral-600 hover:bg-neutral-100 dark:hover:text-neutral-300 dark:hover:bg-neutral-800 transition-colors"
              aria-label="Close panel"
            >
              <X className="w-4 h-4" strokeWidth={1} />
            </button>
          )}
        </div>
        <div className="h-px bg-neutral-200 dark:bg-neutral-700/80 flex-shrink-0" />
        <div className="flex-1 overflow-y-auto scrollbar-thin px-8 py-5">
          {children}
        </div>
        {footer && (
          <>
            <div className="h-px bg-neutral-200 dark:bg-neutral-700/80 flex-shrink-0" />
            <div className="flex-shrink-0">{footer}</div>
          </>
        )}
      </div>
    </>,
    document.body,
  );
}
