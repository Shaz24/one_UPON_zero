import { useEffect, useState } from 'react';
import { useTheme } from '../../contexts/ThemeContext';
import FluxLines from './FluxLines';

/**
 * Single global ambient FluxLines backdrop mounted once at the app root.
 * Keeps a single WebGL2 context alive across route changes and runs with
 * subtle opacity and slow drift so it stays atmospheric behind every page.
 */
export function AmbientFluxBackground() {
  const { theme } = useTheme();
  const isLight = theme === 'light';
  const [isCompactViewport, setIsCompactViewport] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 639px)').matches : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsCompactViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0">
      <FluxLines
        colors={isLight ? ['#DC2626', '#E11D48', '#FB7185'] : ['#FB7185', '#EF4444', '#B91C1C']}
        lightMode={isLight}
        transparent={false}
        backgroundColor={isLight ? '#FFFFFF' : '#060507'}
        glow={isLight ? 1.55 : 1.35}
        rimWidth={isLight ? 0.22 : 0.18}
        lineWidth={isLight ? 1.1 : 0.85}
        shimmer={isLight ? 1.45 : 1.7}
        speed={0.22}
        scale={2.2}
        opacity={isLight ? 0.24 : 0.18}
        flowDirection="down"
        intro={false}
        clickSwirl={false}
        mouseInteraction={false}
        dpr={isCompactViewport ? 0.65 : 0.9}
      />
    </div>
  );
}

export default AmbientFluxBackground;
