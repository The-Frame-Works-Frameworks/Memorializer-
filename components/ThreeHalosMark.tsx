import React from 'react';

interface ThreeHalosMarkProps {
  className?: string;
  expanded?: boolean;
  animated?: boolean;
  tone?: 'warm' | 'cool' | 'neutral';
}

/**
 * Unifying visual motif: 3 Stacked Halos (Ovals).
 * Serves as the expanding 3-oval menu trigger, floating button emblem,
 * and thematic echo of the 3 breathing halos emanating from the Rift.
 */
export const ThreeHalosMark: React.FC<ThreeHalosMarkProps> = ({
  className = 'w-5 h-5',
  expanded = false,
  animated = false,
  tone = 'warm',
}) => {
  const strokeTop =
    tone === 'cool' ? '#38BDF8' : tone === 'neutral' ? '#CBD5E1' : '#FDE68A';
  const strokeMid =
    tone === 'cool' ? '#7DD3FC' : tone === 'neutral' ? '#94A3B8' : '#F59E0B';
  const strokeBot =
    tone === 'cool' ? '#BAE6FD' : tone === 'neutral' ? '#64748B' : '#FB923C';

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <ellipse
        cx="12"
        cy={expanded ? '5.5' : '6.5'}
        rx={expanded ? '8.5' : '7.5'}
        ry={expanded ? '2.2' : '2.1'}
        stroke={strokeTop}
        strokeWidth="1.5"
        className={`transition-all duration-200 ${
          animated ? 'animate-pulse' : ''
        }`}
      />
      <ellipse
        cx="12"
        cy="12"
        rx={expanded ? '9.5' : '8.5'}
        ry={expanded ? '2.4' : '2.2'}
        stroke={strokeMid}
        strokeWidth="1.5"
        className="transition-all duration-200"
      />
      <ellipse
        cx="12"
        cy={expanded ? '18.5' : '17.5'}
        rx={expanded ? '8.5' : '7.5'}
        ry={expanded ? '2.2' : '2.1'}
        stroke={strokeBot}
        strokeWidth="1.5"
        className="transition-all duration-200"
      />
    </svg>
  );
};
