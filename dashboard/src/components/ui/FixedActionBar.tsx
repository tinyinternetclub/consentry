import type { ReactNode } from "react";

interface FixedActionBarProps {
  title: string;
  description: ReactNode;
  actions: ReactNode;
  error?: ReactNode;
  maxWidthClassName?: string;
  zIndexClassName?: string;
}

export default function FixedActionBar({
  title,
  description,
  actions,
  error,
  maxWidthClassName = "max-w-[1120px]",
  zIndexClassName = "z-30",
}: FixedActionBarProps) {
  return (
    <>
      <div className="h-28" aria-hidden="true" />
      <div className={`fixed inset-x-0 bottom-0 ${zIndexClassName}`}>
        <div className={`mx-auto w-full ${maxWidthClassName} px-6 pb-6`}>
          <div className="rounded-[4px] border border-neutral-200 bg-white/95 backdrop-blur dark:border-neutral-800 dark:bg-neutral-950/95">
            <div className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
              <div className="space-y-1">
                <p className="text-[13px] font-medium text-neutral-900 dark:text-neutral-100">
                  {title}
                </p>
                <p className="text-[12px] text-neutral-500 dark:text-neutral-500">
                  {description}
                </p>
                {error && <p className="text-[12px] text-red-500">{error}</p>}
              </div>
              <div className="flex w-full items-center justify-end gap-2 sm:w-auto sm:shrink-0">
                {actions}
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
