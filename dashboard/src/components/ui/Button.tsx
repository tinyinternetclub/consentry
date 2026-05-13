import type { ReactNode, ElementType } from 'react';
import { cn } from '../../lib/utils';

interface ButtonProps {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
  size?: 'default' | 'sm';
  fullWidth?: boolean;
  icon?: ElementType;
  iconPosition?: 'left' | 'right';
  disabled?: boolean;
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
  children: ReactNode;
  className?: string;
  style?: React.CSSProperties;
}

const variantStyles: Record<string, string> = {
  primary:
    'bg-neutral-900 dark:bg-neutral-100 text-white dark:text-neutral-900 hover:bg-neutral-700 dark:hover:bg-neutral-300 active:bg-neutral-800 disabled:opacity-50 disabled:cursor-not-allowed',
  secondary:
    'border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800 disabled:opacity-50 disabled:cursor-not-allowed',
  outline:
    'border border-neutral-200 dark:border-neutral-700 bg-transparent text-neutral-600 dark:text-neutral-400 hover:bg-neutral-50 dark:hover:bg-neutral-800 hover:text-neutral-900 dark:hover:text-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed',
  danger:
    'border border-neutral-200 dark:border-neutral-700 bg-transparent text-neutral-600 dark:text-neutral-400 hover:bg-red-50 hover:text-red-700 hover:border-red-200 dark:hover:bg-red-900/20 dark:hover:text-red-400 disabled:opacity-50 disabled:cursor-not-allowed',
  ghost:
    'bg-transparent text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100 disabled:opacity-50 disabled:cursor-not-allowed',
};

export default function Button({
  variant = 'primary',
  size = 'default',
  fullWidth,
  icon: Icon,
  iconPosition = 'right',
  disabled,
  onClick,
  children,
  className,
  style,
}: ButtonProps) {
  const IconComponent = Icon;

  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={style}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-[4px] text-[14px] font-normal transition-colors',
        size === 'default' && 'px-4 py-2',
        size === 'sm' && 'px-3 py-1.5 text-[13px]',
        fullWidth && 'w-full',
        variantStyles[variant],
        className,
      )}
    >
      {IconComponent && iconPosition === 'left' && (
        <IconComponent className="w-4 h-4" strokeWidth={1.5} />
      )}
      {children}
      {IconComponent && iconPosition === 'right' && (
        <IconComponent className="w-4 h-4" strokeWidth={1.5} />
      )}
    </button>
  );
}

export type { ButtonProps };
