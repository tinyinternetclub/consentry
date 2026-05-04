import { Typography } from "./Typography";

interface SectionHeaderProps {
  title: string;
  description: string;
  ruled?: boolean;
}

export default function SectionHeader({ title, description, ruled = true }: SectionHeaderProps) {
  return (
    <>
      <div className="mb-12 grid grid-cols-1 md:grid-cols-[1fr_1px_2fr] gap-4 md:gap-0 items-stretch">
        <Typography variant="h2" weight="light" className="text-2xl pb-0 break-normal md:pr-6">{title}</Typography>
        <div className="hidden md:block bg-neutral-200 dark:bg-neutral-800" />
        <div className="md:pl-6">
          <Typography variant="muted" className="leading-relaxed">{description}</Typography>
        </div>
      </div>
      {ruled && <div className="h-px bg-neutral-200 dark:bg-neutral-800 mb-4" />}
    </>
  );
}
