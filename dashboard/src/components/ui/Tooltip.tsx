import { cloneElement, isValidElement, useRef, useState, type ReactElement, type ReactNode } from 'react';
import {
  FloatingArrow,
  FloatingPortal,
  arrow,
  autoUpdate,
  flip,
  offset,
  shift,
  useDismiss,
  useFloating,
  useFocus,
  useHover,
  useInteractions,
  useRole,
} from '@floating-ui/react';
import { cn } from '../../lib/utils';

interface TooltipProps {
  content: ReactNode;
  children: ReactElement;
  className?: string;
}

export default function Tooltip({ content, children, className }: TooltipProps) {
  const [open, setOpen] = useState(false);
  const arrowRef = useRef<SVGSVGElement | null>(null);

  const { refs, floatingStyles, context } = useFloating({
    open,
    onOpenChange: setOpen,
    placement: 'top',
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(10),
      flip({
        fallbackAxisSideDirection: 'start',
        padding: 12,
      }),
      shift({
        padding: 12,
      }),
      arrow({
        element: arrowRef,
      }),
    ],
  });

  const hover = useHover(context, { move: false });
  const focus = useFocus(context);
  const dismiss = useDismiss(context);
  const role = useRole(context, { role: 'tooltip' });

  const { getReferenceProps, getFloatingProps } = useInteractions([
    hover,
    focus,
    dismiss,
    role,
  ]);

  const childProps = getReferenceProps({
    ref: refs.setReference,
    ...children.props,
  });

  return (
    <>
      {isValidElement(children) ? cloneElement(children, childProps) : children}

      {open && (
        <FloatingPortal>
          <div
            ref={refs.setFloating}
            style={floatingStyles}
            className={cn(
              'z-[400] w-max max-w-[calc(100vw-24px)] rounded-lg overflow-hidden',
              'bg-neutral-900 px-2.5 py-2 text-[11px] leading-relaxed text-white border border-white/10',
              'dark:border dark:border-neutral-200/20 dark:bg-neutral-950 dark:text-neutral-100',
              className,
            )}
            {...getFloatingProps()}
          >
            {content}
            <FloatingArrow
              ref={arrowRef}
              context={context}
              width={10}
              height={6}
              className="fill-neutral-900 dark:fill-neutral-950"
            />
          </div>
        </FloatingPortal>
      )}
    </>
  );
}
