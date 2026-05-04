import type { ReactNode } from "react";
import { DotBackground } from "../ui/DotBackground";

interface PageShellProps {
  tabBar: ReactNode;
  children: ReactNode;
}

export default function PageShell({ tabBar, children }: PageShellProps) {
  return (
    <DotBackground>
      <div className="relative min-h-screen dark:bg-neutral-950 flex flex-col transition-colors duration-200">
        <div className="h-14 flex-shrink-0" />
        <div className="min-h-screen flex flex-col transition-colors duration-200 mx-auto w-full max-w-[624px]">
          <div className="mt-10 w-full px-6">{tabBar}</div>
          <div className="w-full px-6 pt-10 pb-16">{children}</div>
        </div>
      </div>
    </DotBackground>
  );
}
