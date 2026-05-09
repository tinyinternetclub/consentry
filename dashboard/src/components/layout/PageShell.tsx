import type { ReactNode } from "react";
import { DotBackground } from "../ui/DotBackground";

interface PageShellProps {
  tabBar: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}

export default function PageShell({ tabBar, children, footer }: PageShellProps) {
  return (
    <DotBackground>
      <div className="relative h-screen dark:bg-neutral-950 flex flex-col transition-colors duration-200">
        <div className="h-14 flex-shrink-0" />
        <div className="flex-1 flex flex-col min-h-0 transition-colors duration-200 mx-auto w-full max-w-[624px]">
          <div className="mt-8 w-full px-6 flex-shrink-0">{tabBar}</div>
          <div className="flex-1 overflow-y-auto w-full px-6 pt-8">
            {children}
          </div>
          {footer && (
            <div className="flex-shrink-0 w-full">
              {footer}
            </div>
          )}
        </div>
      </div>
    </DotBackground>
  );
}
