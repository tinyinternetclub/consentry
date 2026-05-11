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
  bgClass = "bg-[#C1D8C3] dark:bg-[#162118]",
  className = "",
}: ShieldCheckProps) {
  return (
    <div
      className={`relative overflow-hidden rounded-2xl aspect-[4/3] w-full ${bgClass} ${className}`}
    >
      {/* Dot pattern overlay */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `radial-gradient(circle, rgba(255,255,255,0.9) 2px, transparent 2px)`,
          backgroundSize: "20px 20px",
        }}
      />
      <div
        className="absolute inset-0 hidden dark:block"
        style={{
          backgroundImage: `radial-gradient(circle, rgba(139, 163, 141, 0.4) 2px, transparent 2px)`,
          backgroundSize: "20px 20px",
        }}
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
