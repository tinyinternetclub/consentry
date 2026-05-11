import { ShieldCheck as LucideShieldCheck } from "lucide-react";

interface ShieldCheckProps {
  /**
   * Tailwind bg-* class for the card background — swap to retheme.
   * Default uses the Grove sage palette.
   */
  bgClass?: string;
  /** Tailwind text-* class for the watermark and grid lines */
  inkClass?: string;
  className?: string;
}


export default function ShieldCheck({
  className = "",
}: ShieldCheckProps) {
  return (
    <div
      className={`relative overflow-hidden rounded-2xl aspect-[4/3] w-full ${className}`}
    >
      {/* Background image with dot pattern */}
      <img
        src="/bk-dots.png"
        alt=""
        className="absolute inset-0 w-full h-full object-cover"
      />

      {/* Centered shield icon */}
      <div className="absolute inset-0 flex items-center justify-center">
        <LucideShieldCheck
          className="w-1/3 h-auto text-neutral-800 dark:text-neutral-200"
          strokeWidth={.5}
        />
      </div>
    </div>
  );
}
