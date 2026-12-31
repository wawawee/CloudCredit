import type { HTMLAttributes, MouseEvent, ReactNode } from 'react';

interface SpotlightCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  className?: string;
}

/**
 * Aceternity UI-inspired spotlight container.
 * Updates CSS custom properties directly on the DOM node on pointer move
 * for smooth 60fps hover illumination with zero React re-renders.
 */
export function SpotlightCard({ children, className = '', onMouseMove, ...rest }: SpotlightCardProps) {
  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
    onMouseMove?.(e);
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      className={`spotlight-surface specular-top bg-white dark:bg-[#0D121D]/90 border border-slate-200 dark:border-white/[0.08] rounded-xl backdrop-blur-sm ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
}
