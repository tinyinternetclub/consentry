import Divider from "./Divider";
import { Typography } from "./Typography";

interface SectionHeaderProps {
  title: string;
  description?: string;
  ruled?: boolean;
}

export default function SectionHeader({
  title,
  description,
  ruled = true,
}: SectionHeaderProps) {
  return (
    <>
      <div className="mb-4 md:mb-10 grid grid-cols-1 items-start gap-4 md:grid-cols-[1fr_1px_2fr] md:gap-0 md:items-center">
        <Typography
          variant="h2"
          weight="normal"
          className="break-normal pb-0 text-[22px] min-[400px]:text-1xl md:pr-6"
        >
          {title}
        </Typography>
        <div className="hidden self-stretch md:block bg-neutral-200 dark:bg-neutral-800" />
        {description !== undefined && (
          <div className="md:pl-6">
            <Typography variant="muted" className="leading-relaxed">
              {description}
            </Typography>
          </div>
        )}
      </div>
      {ruled && <Divider className="mb-4" />}
    </>
  );
}
