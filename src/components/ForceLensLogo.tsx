import React from 'react';

interface ForceLensLogoProps {
  className?: string;
}

export const ForceLensLogo: React.FC<ForceLensLogoProps> = ({ className = 'w-8 h-8' }) => {
  return (
    <svg
      viewBox="0 0 100 100"
      className={`${className} shrink-0 drop-shadow-xs`}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="fl_bg" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#312E81" />
        </linearGradient>
        <linearGradient id="fl_bolt" x1="45" y1="28" x2="45" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="100%" stopColor="#F59E0B" />
        </linearGradient>
      </defs>

      <rect x="4" y="4" width="92" height="92" rx="22" fill="url(#fl_bg)" stroke="rgba(255,255,255,0.28)" strokeWidth="2" />
      <line x1="64" y1="64" x2="79" y2="79" stroke="#E0F2FE" strokeWidth="9" strokeLinecap="round" />
      <circle cx="45" cy="45" r="27" fill="#0F172A" fillOpacity="0.65" stroke="#F0F9FF" strokeWidth="7" />
      <path d="M26 39 A 21 21 0 0 1 43 24" stroke="#38BDF8" strokeWidth="3.2" strokeLinecap="round" />
      <polygon
        points="48.2,28.5 34.5,46.5 44.2,46.5 40.5,61.5 55.5,43.5 45.8,43.5"
        fill="url(#fl_bolt)"
      />
    </svg>
  );
};
