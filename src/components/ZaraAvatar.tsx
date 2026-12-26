import React, { useRef, useState } from 'react';
import { AvatarState } from '../types';

interface ZaraAvatarProps {
  state: AvatarState;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'hero';
  audioLevel?: number;
  wakeActive?: boolean;
  onClick?: () => void;
}

const SIZE_CLASSES: Record<NonNullable<ZaraAvatarProps['size']>, { outer: string; inner: string; ringInset: string }> = {
  sm: { outer: 'h-11 w-11', inner: 'h-9 w-9', ringInset: 'inset-0' },
  md: { outer: 'h-20 w-20', inner: 'h-14 w-14', ringInset: 'inset-1' },
  lg: { outer: 'h-36 w-36', inner: 'h-24 w-24', ringInset: 'inset-1' },
  xl: { outer: 'h-56 w-56 sm:h-64 sm:w-64', inner: 'h-36 w-36 sm:h-44 sm:w-44', ringInset: 'inset-2' },
  hero: { outer: 'h-64 w-64 sm:h-80 sm:w-80 lg:h-[22rem] lg:w-[22rem]', inner: 'h-44 w-44 sm:h-52 sm:w-52 lg:h-56 lg:w-56', ringInset: 'inset-2' },
};

const AVATAR_SRC = '/src/assets/images/zara_avatar_1798310073499.jpg';

export const ZaraAvatar: React.FC<ZaraAvatarProps> = ({
  state,
  size = 'hero',
  audioLevel = 0,
  wakeActive = false,
  onClick,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cfg = SIZE_CLASSES[size];
  const isCompact = size === 'sm';
  const isLarge = size === 'xl' || size === 'hero';

  const reactiveScale =
    state === 'listening'
      ? 1 + Math.min(0.2, audioLevel * 0.28)
      : state === 'speaking'
        ? 1.07
        : state === 'thinking'
          ? 1.04
          : 1;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isLarge || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: -py * 16, y: px * 16 });
  };

  const resetTilt = () => setTilt({ x: 0, y: 0 });

  return (
    <div
      ref={containerRef}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onPointerMove={handlePointerMove}
      onPointerLeave={resetTilt}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      aria-label={`ZARA AI 3D avatar (${state})`}
      style={{ perspective: isLarge ? '950px' : '500px' }}
      className={`relative flex items-center justify-center shrink-0 select-none ${cfg.outer} ${
        onClick ? 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-full' : ''
      }`}
    >
      {/* Multi-ring volumetric neon glow aura */}
      {!isCompact && (
        <span
          aria-hidden="true"
          style={{ transform: `scale(${reactiveScale})` }}
          className={`absolute inset-2 rounded-full blur-3xl transition-transform duration-150 ${
            state === 'listening'
              ? 'bg-gradient-to-tr from-sky-500/65 via-blue-600/55 to-purple-600/55'
              : state === 'speaking'
                ? 'bg-gradient-to-tr from-violet-600/70 via-fuchsia-500/45 to-sky-400/60'
                : state === 'thinking'
                  ? 'bg-gradient-to-tr from-indigo-500/60 via-purple-600/55 to-blue-400/55'
                  : wakeActive
                    ? 'bg-gradient-to-tr from-violet-600/45 via-blue-600/35 to-sky-400/30 animate-zara-breathe'
                    : 'bg-gradient-to-tr from-violet-700/38 via-indigo-600/30 to-sky-500/28 animate-zara-breathe'
          }`}
        />
      )}

      {/* Expanding acoustic pulse ripples when active */}
      {!isCompact && (state === 'listening' || state === 'speaking') && (
        <>
          <span
            aria-hidden="true"
            className={`absolute inset-6 rounded-full border-2 ${
              state === 'listening' ? 'border-sky-400/70' : 'border-violet-400/70'
            } animate-zara-wave`}
          />
          <span
            aria-hidden="true"
            className={`absolute inset-6 rounded-full border ${
              state === 'listening' ? 'border-violet-400/55' : 'border-sky-400/55'
            } animate-zara-wave`}
            style={{ animationDelay: '0.65s' }}
          />
        </>
      )}

      {/* 3D Tilted Parallax Stage */}
      <div
        className={`relative flex h-full w-full items-center justify-center preserve-3d transition-transform duration-200 ease-out ${
          isLarge ? 'animate-zara-float' : ''
        }`}
        style={{
          transform: `rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)`,
        }}
      >
        {/* 3D Gyroscope Orbital Rings */}
        {!isCompact && (
          <>
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute ${cfg.ringInset} rounded-full border-[1.5px] ${
                state === 'listening'
                  ? 'border-sky-400/80 shadow-[0_0_18px_rgba(56,189,248,0.65)]'
                  : 'border-violet-400/65 shadow-[0_0_16px_rgba(139,92,246,0.5)]'
              } animate-zara-gyro-a`}
            />
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute ${cfg.ringInset} rounded-full border-[1.5px] ${
                state === 'speaking'
                  ? 'border-fuchsia-400/75 shadow-[0_0_18px_rgba(192,132,252,0.55)]'
                  : 'border-blue-400/65 shadow-[0_0_16px_rgba(59,130,246,0.5)]'
              } animate-zara-gyro-b`}
            />
            {isLarge && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-4 rounded-full border border-sky-300/45 shadow-[0_0_14px_rgba(56,189,248,0.35)] animate-zara-gyro-c"
              />
            )}
          </>
        )}

        {/* Precision SVG Energy Halo */}
        {!isCompact && (
          <svg
            aria-hidden="true"
            viewBox="0 0 120 120"
            className={`absolute inset-1 h-[calc(100%-8px)] w-[calc(100%-8px)] ${
              state === 'thinking'
                ? 'animate-zara-orbit-fast'
                : 'animate-zara-orbit'
            }`}
          >
            <defs>
              <linearGradient id="zaraHeroArc" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#A855F7" />
                <stop offset="50%" stopColor="#38BDF8" />
                <stop offset="100%" stopColor="#6366F1" stopOpacity="0.08" />
              </linearGradient>
            </defs>
            <circle
              cx="60"
              cy="60"
              r="55"
              fill="none"
              stroke="url(#zaraHeroArc)"
              strokeWidth={state !== 'idle' ? '2.2' : '1.4'}
              strokeDasharray={state === 'thinking' ? '72 44 38 30' : '135 55 32 45'}
              strokeLinecap="round"
            />
          </svg>
        )}

        {/* Spherical 3D Portrait Core */}
        <div
          style={{
            transform: isLarge ? 'translateZ(26px)' : undefined,
            boxShadow:
              state === 'listening'
                ? '0 0 42px rgba(56, 189, 248, 0.55), 0 0 80px rgba(124, 58, 237, 0.35), inset 0 0 24px rgba(56, 189, 248, 0.25)'
                : state === 'speaking'
                  ? '0 0 46px rgba(168, 85, 247, 0.6), 0 0 85px rgba(59, 130, 246, 0.38), inset 0 0 24px rgba(168, 85, 247, 0.25)'
                  : '0 0 34px rgba(124, 58, 237, 0.42), 0 0 64px rgba(37, 99, 235, 0.28), inset 0 0 20px rgba(139, 92, 246, 0.22)',
          }}
          className={`relative overflow-hidden rounded-full bg-[#070815] ring-2 ${
            state === 'listening'
              ? 'ring-sky-400/90'
              : state === 'speaking'
                ? 'ring-purple-400/90'
                : 'ring-violet-400/45'
          } ${cfg.inner}`}
        >
          {!imgFailed ? (
            <img
              src={AVATAR_SRC}
              alt="ZARA AI Futuristic Assistant"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover object-top scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-violet-700 via-indigo-800 to-sky-600 font-display text-4xl font-bold text-white">
              Z
            </div>
          )}

          {/* Subtle 3D glass sphere refraction highlight */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full"
            style={{
              background:
                'radial-gradient(circle at 28% 18%, rgba(255,255,255,0.28) 0%, rgba(167,139,250,0.06) 28%, transparent 56%), radial-gradient(circle at 75% 88%, rgba(56,189,248,0.28) 0%, transparent 45%)',
            }}
          />

          {/* Dynamic voice equalizer wave inside lower rim when speaking or listening */}
          {!isCompact && (state === 'speaking' || state === 'listening') && (
            <div className="absolute inset-x-0 bottom-0 flex h-12 items-end justify-center gap-1.5 bg-gradient-to-t from-[#03030A]/85 via-[#03030A]/35 to-transparent pb-3">
              {[0, 110, 220, 75, 185, 295, 140].map((delay, idx) => (
                <span
                  key={idx}
                  className={`w-1 rounded-full animate-zara-bar ${
                    state === 'listening'
                      ? 'h-5 bg-gradient-to-t from-blue-500 to-sky-300'
                      : 'h-6 bg-gradient-to-t from-violet-500 via-purple-400 to-sky-300'
                  }`}
                  style={{ animationDelay: `${delay}ms` }}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
