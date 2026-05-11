import { useState, useEffect, useRef, useCallback } from 'react';

type Position = 'top' | 'bottom' | 'left' | 'right';

interface UseSmartPositionOptions {
  preferredPosition?: Position;
  gap?: number;
  enabled?: boolean;
}

interface UseSmartPositionReturn {
  position: Position;
  triggerRef: React.RefObject<HTMLElement>;
  tooltipStyle: React.CSSProperties;
}

/**
 * Hook that intelligently positions a tooltip based on available viewport space.
 * Falls back to alternative positions when the preferred position would overflow.
 */
export function useSmartPosition({
  preferredPosition = 'top',
  gap = 8,
  enabled = true,
}: UseSmartPositionOptions = {}): UseSmartPositionReturn {
  const [position, setPosition] = useState<Position>(preferredPosition);
  const [tooltipStyle, setTooltipStyle] = useState<React.CSSProperties>({});
  const triggerRef = useRef<HTMLElement>(null);

  const calculatePosition = useCallback(() => {
    if (!enabled || !triggerRef.current) return;

    const trigger = triggerRef.current;
    const rect = trigger.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;
    
    // Assume tooltip dimensions (these can be adjusted or measured dynamically)
    const tooltipWidth = 208; // w-52 = 13rem = 208px
    const tooltipHeight = 60; // Approximate height with padding

    const positions: Position[] = ['top', 'bottom', 'left', 'right'];
    const scores: Record<Position, number> = {
      top: 0,
      bottom: 0,
      left: 0,
      right: 0,
    };

    // Score each position based on available space
    // Top
    if (rect.top >= tooltipHeight + gap) {
      scores.top = rect.top - tooltipHeight - gap;
    }
    
    // Bottom
    if (viewportHeight - rect.bottom >= tooltipHeight + gap) {
      scores.bottom = viewportHeight - rect.bottom - tooltipHeight - gap;
    }
    
    // Left
    if (rect.left >= tooltipWidth + gap) {
      scores.left = rect.left - tooltipWidth - gap;
    }
    
    // Right
    if (viewportWidth - rect.right >= tooltipWidth + gap) {
      scores.right = viewportWidth - rect.right - tooltipWidth - gap;
    }

    // Prefer the preferred position if it has space, otherwise pick the one with most space
    let bestPosition = preferredPosition;
    
    if (scores[preferredPosition] <= 0) {
      // Preferred position doesn't fit, find alternative
      const validPositions = positions.filter(p => scores[p] > 0);
      if (validPositions.length > 0) {
        bestPosition = validPositions.reduce((best, current) => 
          scores[current] > scores[best] ? current : best
        );
      } else {
        // No position has enough space, default to bottom as safest
        bestPosition = 'bottom';
      }
    }

    setPosition(bestPosition);

    // Calculate tooltip style based on position
    const style: React.CSSProperties = {};
    
    switch (bestPosition) {
      case 'top':
        style.bottom = '100%';
        style.marginBottom = `${gap}px`;
        style.left = '50%';
        style.transform = 'translateX(-50%)';
        break;
      case 'bottom':
        style.top = '100%';
        style.marginTop = `${gap}px`;
        style.left = '50%';
        style.transform = 'translateX(-50%)';
        break;
      case 'left':
        style.right = '100%';
        style.marginRight = `${gap}px`;
        style.top = '50%';
        style.transform = 'translateY(-50%)';
        break;
      case 'right':
        style.left = '100%';
        style.marginLeft = `${gap}px`;
        style.top = '50%';
        style.transform = 'translateY(-50%)';
        break;
    }

    setTooltipStyle(style);
  }, [enabled, preferredPosition, gap]);

  useEffect(() => {
    calculatePosition();

    // Recalculate on resize and scroll
    window.addEventListener('resize', calculatePosition);
    window.addEventListener('scroll', calculatePosition, true);

    return () => {
      window.removeEventListener('resize', calculatePosition);
      window.removeEventListener('scroll', calculatePosition, true);
    };
  }, [calculatePosition]);

  return { position, triggerRef, tooltipStyle };
}
