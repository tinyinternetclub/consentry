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
  bgClass = "bg-sage-100 dark:bg-[#162118]",
  className = "",
}: ShieldCheckProps) {
  return (
    <div
      className={`relative overflow-hidden rounded-2xl aspect-[4/3] w-full ${bgClass} ${className}`}
    >
      {/* Graph-paper grid */}
      <div
        className="absolute inset-0 opacity-75 dark:opacity-100"
        style={{
          backgroundImage: `
            linear-gradient(rgba(0,0,0,0.06) 1px, transparent 1px),
            linear-gradient(90deg, rgba(0,0,0,0.06) 1px, transparent 1px)
          `,
          backgroundSize: "28px 28px",
        }}
      />
      <div
        className="absolute inset-0 hidden dark:block"
        style={{
          backgroundImage: `
            linear-gradient(rgba(139, 163, 141, 0.12) 1px, transparent 1px),
            linear-gradient(90deg, rgba(139, 163, 141, 0.12) 1px, transparent 1px)
          `,
          backgroundSize: "28px 28px",
        }}
      />

      {/* Centered shield icon */}
      <div className="absolute inset-0 flex items-center justify-center">
        <LucideShieldCheck
          className="w-1/3 h-auto text-neutral-500 dark:text-neutral-200 "
          strokeWidth={.5}
        />
      </div>
    </div>
  );
}
