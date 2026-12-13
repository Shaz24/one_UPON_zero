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
        'inline-flex items-center justify-center rounded-full overflow-hidden bg-[#0A0608] border border-[#EF4444]/40 shrink-0',
        sizeClass,
        className
      )}
    >
      <img
        src="/images/logo.jpg"
        alt="oneUPONzero logo"
        className="w-full h-full object-cover scale-110"
      />
    </span>
  );
}
