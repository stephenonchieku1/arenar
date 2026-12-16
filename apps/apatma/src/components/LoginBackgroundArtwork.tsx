'use client';

import React from 'react';

interface LoginBackgroundArtworkProps {
  fixed?: boolean;
  className?: string;
  muted?: boolean;
}

export function LoginBackgroundArtwork({ fixed = true, className = '', muted = false }: LoginBackgroundArtworkProps) {
  const orange = muted ? 'rgba(255, 255, 255, 0.07)' : '#ff5722';
  const cyan = muted ? 'rgba(255, 255, 255, 0.06)' : '#00d2ff';
  const green = muted ? 'rgba(255, 255, 255, 0.05)' : '#00e676';
  const pink = muted ? 'rgba(255, 255, 255, 0.05)' : '#f43f5e';

  return (
    <svg
      className={`${fixed ? 'fixed' : 'absolute'} inset-0 w-full h-full pointer-events-none z-0 print:hidden ${className}`}
      xmlns="http://www.w3.org/2000/svg"
      preserveAspectRatio="xMidYMid slice"
      viewBox="0 0 1440 900"
    >
      <defs>
        {!muted && (
          <filter id="neon-glow-shared" x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        )}
      </defs>

      {/* TOP CENTER ORANGE ARCH LOOP */}
      <path
        d="M620,0 C620,60 650,70 720,70 C790,70 820,60 820,0"
        fill="none"
        stroke={orange}
        strokeWidth="12"
        strokeLinecap="round"
      />

      {/* LEFT SIDE ABSTRACT CIRCUIT LOOPS */}
      {/* Cyan Large Outer Loop */}
      <path
        d="M-20,230 C120,230 240,200 240,80 C240,-40 120,-70 -20,-70"
        fill="none"
        stroke={cyan}
        strokeWidth="14"
        strokeLinecap="round"
      />
      <path
        d="M30,120 L30,460 C30,580 90,620 90,620"
        fill="none"
        stroke={green}
        strokeWidth="12"
        strokeLinecap="round"
      />
      <circle cx="130" cy="230" r="50" fill="none" stroke={green} strokeWidth="14" />
      <path
        d="M90,350 L90,600 C90,630 60,630 30,610 C0,590 0,530 0,530"
        fill="none"
        stroke={orange}
        strokeWidth="14"
        strokeLinecap="round"
      />
      <path
        d="M130,350 C180,350 280,380 280,480 C280,500 270,520 250,520 C230,520 220,500 220,480 C220,410 160,370 130,370"
        fill="none"
        stroke={green}
        strokeWidth="12"
        strokeLinecap="round"
      />

      {/* Bottom Left Teal and Green Hooks */}
      <path
        d="M-20,800 C40,800 100,770 100,700 C100,680 90,670 70,670 C50,670 40,680 40,700 L40,920"
        fill="none"
        stroke={cyan}
        strokeWidth="14"
        strokeLinecap="round"
      />
      <path
        d="M100,700 L100,920"
        fill="none"
        stroke={green}
        strokeWidth="12"
        strokeLinecap="round"
      />
      <path
        d="M150,900 C150,870 160,860 180,860 C200,860 210,870 210,900 L210,930"
        fill="none"
        stroke={cyan}
        strokeWidth="12"
        strokeLinecap="round"
      />

      {/* RIGHT SIDE ABSTRACT CIRCUIT LOOPS */}
      {/* Coral Orange Top Hook */}
      <path
        d="M1440,100 C1380,100 1340,120 1340,180 L1340,240"
        fill="none"
        stroke={orange}
        strokeWidth="14"
        strokeLinecap="round"
      />
      {/* Hot Pink Curve */}
      <path
        d="M1440,320 C1380,320 1220,350 1220,280 C1220,240 1250,230 1280,230 C1320,230 1360,250 1400,320"
        fill="none"
        stroke={pink}
        strokeWidth="12"
        strokeLinecap="round"
      />
      {/* Coral Loop into Mint Hook */}
      <path
        d="M1460,380 C1360,380 1240,430 1240,550 L1460,550"
        fill="none"
        stroke={orange}
        strokeWidth="14"
        strokeLinecap="round"
      />
      <path
        d="M1160,560 L1440,560 C1460,560 1480,590 1480,640 L1480,720"
        fill="none"
        stroke={green}
        strokeWidth="12"
        strokeLinecap="round"
      />
      <path
        d="M1440,640 C1360,640 1340,680 1340,750 C1340,790 1360,820 1400,820 L1460,820"
        fill="none"
        stroke={orange}
        strokeWidth="14"
        strokeLinecap="round"
      />
      <path
        d="M1340,750 L1340,930"
        fill="none"
        stroke={cyan}
        strokeWidth="12"
        strokeLinecap="round"
      />
      <path
        d="M1440,800 C1380,800 1350,820 1350,860 C1350,890 1370,910 1410,910 L1460,910"
        fill="none"
        stroke={green}
        strokeWidth="12"
        strokeLinecap="round"
      />
    </svg>
  );
}

export default LoginBackgroundArtwork;
