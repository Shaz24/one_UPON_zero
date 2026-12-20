import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext';
import { cn } from '../../lib/utils';
import SquishSwitch from './SquishSwitch';

export function ThemeToggle({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const { theme, toggleTheme } = useTheme();
  const isLight = theme === 'light';

  if (!compact) {
    return (
      <SquishSwitch
        checked={!isLight}
        onChange={toggleTheme}
        label={isLight ? 'Dark mode' : 'Dark mode'}
        ariaLabel={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
        width={52}
        height={28}
        radius={14}
        className={className}
      />
    );
  }

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
      title={isLight ? 'Switch to dark mode' : 'Switch to light mode'}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)] font-label text-[12px] font-medium transition-all duration-state-change active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary w-9 h-9 p-0',
        className
      )}
    >
      {isLight ? (
        <Moon className="w-4 h-4 text-[var(--accent)]" />
      ) : (
        <Sun className="w-4 h-4 text-[var(--accent)]" />
      )}
    </button>
  );
}
