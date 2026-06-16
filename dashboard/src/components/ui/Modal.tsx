import { useEffect, useState } from "react";
import { X } from "lucide-react";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  size?: "sm" | "md" | "lg";
}

const sizes = {
  sm: "max-w-md",
  md: "max-w-lg",
  lg: "max-w-2xl",
};

export default function Modal({
  open,
  onClose,
  title,
  children,
  size = "md",
}: ModalProps) {
  const [isRendered, setIsRendered] = useState(open);
  const [isOverlayVisible, setIsOverlayVisible] = useState(false);
  const [isPanelVisible, setIsPanelVisible] = useState(false);
  const exitDurationMs = 260;
  const panelEnterDelayMs = 140;

  useEffect(() => {
    if (!isRendered) return;
    if (open) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      setIsOverlayVisible(false);
      setIsPanelVisible(false);
      setIsRendered(true);
      let frame1 = 0;
      let frame2 = 0;
      let panelTimeout = 0;
      frame1 = requestAnimationFrame(() => {
        frame2 = requestAnimationFrame(() => {
          setIsOverlayVisible(true);
          panelTimeout = window.setTimeout(
            () => setIsPanelVisible(true),
            panelEnterDelayMs,
          );
        });
      });
      return () => {
        cancelAnimationFrame(frame1);
        cancelAnimationFrame(frame2);
        window.clearTimeout(panelTimeout);
      };
    }

    setIsPanelVisible(false);
    setIsOverlayVisible(false);
    const timeout = window.setTimeout(
      () => setIsRendered(false),
      exitDurationMs,
    );
    return () => window.clearTimeout(timeout);
  }, [open]);

  if (!isRendered) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button
        type="button"
        aria-label="Close modal"
        className={`fixed inset-0 bg-neutral-100/55 backdrop-blur-md transition-opacity duration-200 dark:bg-neutral-950/60 ${isOverlayVisible ? "opacity-100" : "opacity-0"}`}
        onClick={onClose}
      />
      <div
        className={`relative ${sizes[size]} w-full max-h-[85vh] flex flex-col rounded-[8px] border border-neutral-200/80 bg-white/92 shadow-[0_12px_30px_-24px_rgba(0,0,0,0.3)] backdrop-blur-xl transition-all duration-220 ease-out dark:border-neutral-800/80 dark:bg-neutral-900/92 dark:shadow-[0_18px_40px_-28px_rgba(0,0,0,0.55)] ${isPanelVisible ? "translate-y-0 scale-100 opacity-100" : "translate-y-3 scale-[0.985] opacity-0"}`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-200 dark:border-neutral-800">
          <h2 className="text-base font-semibold text-neutral-900 dark:text-neutral-100">
            {title}
          </h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-600 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors"
          >
            <X className="w-4 h-4" strokeWidth={1} />
          </button>
        </div>
        <div className="overflow-y-auto scrollbar-thin p-5">{children}</div>
      </div>
    </div>
  );
}
