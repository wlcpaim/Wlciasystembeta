"use client";

interface LogoProps {
  size?: number;
  className?: string;
  animated?: boolean;
}

export function Logo({ size = 64, className = "", animated = false }: LogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${animated ? "animate-logo-float" : ""} ${className}`}
      aria-label="WlcBot Logo"
    >
      {/* Outer ring */}
      <circle
        cx="60"
        cy="60"
        r="52"
        stroke="url(#grad1)"
        strokeWidth="3"
        fill="none"
        opacity="0.9"
      />
      {/* Inner glow circle */}
      <circle cx="60" cy="60" r="38" fill="url(#grad2)" opacity="0.15" />
      {/* Stylized W + bot node */}
      <path
        d="M32 42 L42 78 L52 52 L62 78 L72 42"
        stroke="url(#grad1)"
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      {/* AI node */}
      <circle cx="84" cy="60" r="10" fill="#10a37f" />
      <circle cx="84" cy="60" r="4.5" fill="#0a0a0a" />
      {/* Connection line */}
      <path
        d="M72 60 H74"
        stroke="#10a37f"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <defs>
        <linearGradient id="grad1" x1="20" y1="20" x2="100" y2="100">
          <stop stopColor="#10a37f" />
          <stop offset="1" stopColor="#0d8a6a" />
        </linearGradient>
        <radialGradient id="grad2" cx="50%" cy="50%" r="50%">
          <stop stopColor="#10a37f" stopOpacity="0.6" />
          <stop offset="1" stopColor="#10a37f" stopOpacity="0" />
        </radialGradient>
      </defs>
    </svg>
  );
}
