interface SectionHeaderProps {
  title: string;
  description: string;
}

export default function SectionHeader({ title, description }: SectionHeaderProps) {
  return (
    <>
      <div className="mb-4 grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6 items-start">
        <h2 className="text-xl font-light text-neutral-900 dark:text-neutral-100">{title}</h2>
        <div className="md:col-span-2 md:border-l border-neutral-200 dark:border-neutral-800 md:pl-6">
          <p className="text-[15px] text-neutral-600 dark:text-neutral-400 leading-relaxed">{description}</p>
        </div>
      </div>
      <div className="h-px bg-neutral-200 dark:bg-neutral-800 mb-4" />
    </>
  );
}
