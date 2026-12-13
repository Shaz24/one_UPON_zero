import { cn } from '../../lib/utils';

export function BrandLogo({
  size = 'sm',
  className,
}: {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const sizeClass = {
    sm: 'w-7 h-7 sm:w-8 sm:h-8',
    md: 'w-8 h-8 sm:w-9 sm:h-9',
    lg: 'w-10 h-10 sm:w-12 sm:h-12',
  }[size];

  return (
    <span
      className={cn(
        'inline-flex items-center justify-center shrink-0 select-none',
        sizeClass,
        className
      )}
    >
      <img
        src="/images/logo.png"
        alt="oneUPONzero logo"
        draggable={false}
        className="w-full h-full object-contain drop-shadow-[0_1px_3px_rgba(18,10,13,0.3)] dark:drop-shadow-[0_0_8px_rgba(239,68,68,0.28)]"
      />
    </span>
  );
}
