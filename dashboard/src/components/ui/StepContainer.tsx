import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';

interface StepContainerProps {
  children: ReactNode;
  className?: string;
}

export default function StepContainer({ children, className }: StepContainerProps) {
  return (
    <div className={cn("space-y-6 py-10 md:py-14 font-normal", className)}>
      {children}
    </div>
  );
}