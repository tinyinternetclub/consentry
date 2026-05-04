import { Typography } from "./Typography";

interface SectionHeaderProps {
  title: string;
  description: string;
  ruled?: boolean;
}

export default function SectionHeader({ title, description, ruled = true }: SectionHeaderProps) {
  return (
    <>
      <div className="mb-12 grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6 items-start">
        <Typography variant="h2" weight="light" className="text-2xl pb-0 break-keep">{title}</Typography>
        <div className="md:col-span-2 md:border-l border-neutral-200 dark:border-neutral-800 md:pl-6">
          <Typography variant="muted" className="leading-relaxed">{description}</Typography>
        </div>
      </div>
      {ruled && <div className="h-px bg-neutral-200 dark:bg-neutral-800 mb-4" />}
    </>
  );
}
