import { useId } from 'react';
import { cn } from '@/lib/utils';

/**
 * The GisBuilder mark: widget tiles with a map pin in one of them, for apps
 * assembled from blocks around a map. `public/favicon.svg` is the same drawing.
 */
export function BrandMark({ className }: { className?: string }) {
  const gradient = useId();
  return (
    <svg viewBox="0 0 32 32" className={cn('size-7 shrink-0', className)} aria-hidden="true">
      <defs>
        <linearGradient id={gradient} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3374f5" />
          <stop offset="1" stopColor="#1844b5" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill={`url(#${gradient})`} />
      <g fill="#fff" opacity="0.6">
        <rect x="6.5" y="6.5" width="8.5" height="8.5" rx="2" />
        <rect x="6.5" y="17" width="8.5" height="8.5" rx="2" />
        <rect x="17" y="17" width="8.5" height="8.5" rx="2" />
      </g>
      <path d="M21.25 16.2c-2.9-2.9-4.6-5-4.6-6.9a4.6 4.6 0 0 1 9.2 0c0 1.9-1.7 4-4.6 6.9Z" fill="#fff" />
      <circle cx="21.25" cy="9.4" r="1.7" fill="#2257d6" />
    </svg>
  );
}
