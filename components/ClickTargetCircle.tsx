import React from 'react';

interface ClickTargetCircleProps {
  active?: boolean;
  tone?: 'gold' | 'cyan' | 'emerald';
  hint?: string;
  children: React.ReactNode;
  className?: string;
}

export const ClickTargetCircle: React.FC<ClickTargetCircleProps> = ({
  active = true,
  tone = 'gold',
  hint,
  children,
  className = '',
}) => {
  if (!active) {
    return <div className={`relative inline-flex ${className}`}>{children}</div>;
  }

  const strokeColor =
    tone === 'cyan'
      ? '#22D3EE'
      : tone === 'emerald'
        ? '#34D399'
        : '#F5C451';

  const glowClass =
    tone === 'cyan'
      ? 'shadow-[0_0_16px_rgba(34,211,238,0.35)]'
      : tone === 'emerald'
        ? 'shadow-[0_0_16px_rgba(52,211,153,0.35)]'
        : 'shadow-[0_0_16px_rgba(245,196,81,0.38)]';

  return (
    <div
      className={`relative inline-flex items-center justify-center group ${className}`}
      title={hint || 'Click target highlighted by A.D.A.M. Nervous System'}
    >
      {/* Literal glowing circle drawn around the target click element */}
      <svg
        aria-hidden="true"
        viewBox="0 0 120 56"
        preserveAspectRatio="none"
        className={`pointer-events-none absolute -inset-2 w-[calc(100%+16px)] h-[calc(100%+16px)] overflow-visible z-20 rounded-full ${glowClass}`}
      >
        <ellipse
          cx="60"
          cy="28"
          rx="57"
          ry="25"
          fill="none"
          stroke={strokeColor}
          strokeWidth="2.1"
          strokeDasharray="10 5"
          strokeLinecap="round"
          className="animate-[spin_14s_linear_infinite]"
          style={{ transformOrigin: '60px 28px' }}
        />
        <ellipse
          cx="60"
          cy="28"
          rx="55"
          ry="23"
          fill="none"
          stroke={strokeColor}
          strokeOpacity="0.65"
          strokeWidth="1.2"
          className="animate-pulse"
        />
      </svg>
      <div className="relative z-10 inline-flex items-center">{children}</div>
    </div>
  );
};
