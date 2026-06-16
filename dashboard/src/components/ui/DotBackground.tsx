import { cn } from "../../lib/utils";

export function DotBackground({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen overflow-hidden bg-neutral-50 dark:bg-neutral-950">
      <div
        className={cn(
          "pointer-events-none absolute inset-0 opacity-70",
          "[background-size:20px_20px]",
          "[background-image:radial-gradient(#c9c1b966_1px,transparent_1px)]",
          "dark:[background-image:radial-gradient(#404040_1px,transparent_1px)]",
        )}
      />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_transparent_0,_transparent_28%,_rgb(248_248_248_/_0.72)_100%)] dark:bg-[radial-gradient(circle_at_top,_transparent_0,_transparent_28%,_rgb(30_30_30_/_0.82)_100%)]" />
      <div className="relative z-[70]">
        {children}
      </div>
    </div>
  );
}
