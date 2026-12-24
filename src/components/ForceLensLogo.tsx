import React from 'react';

interface ForceLensLogoProps {
  className?: string;
}

export const ForceLensLogo: React.FC<ForceLensLogoProps> = ({ className = 'w-8 h-8' }) => {
  return (
    <svg
      viewBox="0 0 100 100"
      className={`${className} shrink-0`}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="fl_bg_light" x1="0" y1="0" x2="100" y2="100" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#E0F2FE" />
        </linearGradient>
      </defs>

      <rect
        x="4"
        y="4"
        width="92"
        height="92"
        rx="22"
        fill="url(#fl_bg_light)"
        stroke="#BAE6FD"
        strokeWidth="3"
      />
      <path
        d="M27 65h46a14 14 0 0 0 2.6-27.7 18.5 18.5 0 0 0-34.5-4.6A13.5 13.5 0 0 0 27 65Z"
        fill="#00A1E0"
        fillOpacity="0.22"
      />
      <line x1="59" y1="59" x2="74" y2="74" stroke="#0176D3" strokeWidth="8" strokeLinecap="round" />
      <circle cx="47" cy="47" r="17" fill="#FFFFFF" fillOpacity="0.92" stroke="#0176D3" strokeWidth="7" />
      <path d="M39 42 A 10 10 0 0 1 46 37" stroke="#38BDF8" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
};
