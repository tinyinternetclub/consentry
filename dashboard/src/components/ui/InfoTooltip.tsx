import { Info } from 'lucide-react';
import { ReactNode, useState } from 'react';
import { useSmartPosition } from '../../hooks/useSmartPosition';

type Position = 'top' | 'bottom' | 'left' | 'right';

interface Props {
  text: string;
  preferredPosition?: Position;
  children?: ReactNode;
}

export default function InfoTooltip({ text, preferredPosition = 'top', children }: Props) {
  const [isVisible, setIsVisible] = useState(false);
  const { position, triggerRef, tooltipStyle } = useSmartPosition({
    preferredPosition,
    gap: 8,
    enabled: isVisible,
  });

  const getArrowClasses = () => {
    const baseClasses = 'absolute border-4 border-transparent';
    switch (position) {
      case 'top':
        return `${baseClasses} top-full border-t-neutral-900 dark:border-t-neutral-100 left-1/2 -translate-x-1/2`;
      case 'bottom':
        return `${baseClasses} bottom-full border-b-neutral-900 dark:border-b-neutral-100 left-1/2 -translate-x-1/2`;
      case 'left':
        return `${baseClasses} left-full border-l-neutral-900 dark:border-l-neutral-100 top-1/2 -translate-y-1/2`;
      case 'right':
        return `${baseClasses} right-full border-r-neutral-900 dark:border-r-neutral-100 top-1/2 -translate-y-1/2`;
      default:
        return '';
    }
  };

  return (
    <span
      ref={triggerRef as React.RefObject<HTMLSpanElement>}
      className="relative group inline-flex items-center"
      tabIndex={0}
      aria-label={text}
      onMouseEnter={() => setIsVisible(true)}
      onMouseLeave={() => setIsVisible(false)}
      onFocus={() => setIsVisible(true)}
      onBlur={() => setIsVisible(false)}
    >
      {children || (
        <Info className="w-3 h-3 text-neutral-400 dark:text-neutral-600 cursor-help" />
      )}
      <span
        role="tooltip"
        style={tooltipStyle}
        className={`pointer-events-none absolute w-52 rounded-lg
          bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900
          text-[11px] leading-relaxed px-2.5 py-2 shadow-lg z-50
          transition-opacity duration-150
          ${isVisible ? 'opacity-100' : 'opacity-0'}`}
      >
        {text}
        <span className={getArrowClasses()} />
      </span>
    </span>
  );
}
