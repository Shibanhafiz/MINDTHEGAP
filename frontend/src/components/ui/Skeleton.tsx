import type { PropsWithChildren } from 'react';

interface SkeletonProps extends PropsWithChildren {
  className?: string;
  height?: number | string;
  width?: number | string;
}

export const Skeleton = ({
  className,
  height,
  width,
  children,
}: SkeletonProps) => (
  <div
    aria-hidden="true"
    className={`mtg-skeleton ${className ?? ''}`}
    style={{
      height: typeof height === 'number' ? `${height}px` : height,
      width: typeof width === 'number' ? `${width}px` : width,
    }}
  >
    {children}
  </div>
);

Skeleton.displayName = 'Skeleton';

export const SkeletonText = ({ lines = 3, className }: { lines?: number; className?: string }) => (
  <div className={className ?? ''}>
    {[...Array(lines)].map((_, i) => (
      <Skeleton
        key={i}
        className="mb-2.5"
        height={16}
        width={i === lines - 1 ? '60%' : '100%'}
      />
    ))}
  </div>
);

SkeletonText.displayName = 'SkeletonText';
