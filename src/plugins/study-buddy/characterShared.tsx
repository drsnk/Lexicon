import React from 'react';
import type { OwlMode } from './OwlCharacter2D';
import type { BuddyFinish } from './storage';

export interface BuddyPalette {
  body: string;
  belly: string;
  wing: string;
  faceDisc: string;
  accent: string;
  cap: string;
  brass: string;
  beak: string;
  feet: string;
  book: string;
  cup: string;
  outline: string;
  cheek: string;
  spark: string;
  water: string;
}

export const FINISH_PALETTES: Record<BuddyFinish, BuddyPalette> = {
  porcelain: {
    body: '#dfcfb9',
    belly: '#f8f2e7',
    wing: '#9d6f4c',
    faceDisc: '#fcf7ee',
    accent: '#9a3412',
    cap: '#2d2621',
    brass: '#d4a33d',
    beak: '#d88c28',
    feet: '#c4762c',
    book: '#943c1f',
    cup: '#faf4ea',
    outline: '#2b221b',
    cheek: '#e39684',
    spark: '#d49a2a',
    water: '#2b7cc4',
  },
  sage: {
    body: '#a3b6a0',
    belly: '#f1f4ed',
    wing: '#5f7660',
    faceDisc: '#f6f8f3',
    accent: '#2b5e40',
    cap: '#253127',
    brass: '#cfa244',
    beak: '#d48d2a',
    feet: '#bd7c32',
    book: '#386248',
    cup: '#f5f7f2',
    outline: '#1e2820',
    cheek: '#dca092',
    spark: '#c99b31',
    water: '#2a7da8',
  },
  cobalt: {
    body: '#c8d4e6',
    belly: '#f4f7fc',
    wing: '#3d5885',
    faceDisc: '#f8fafd',
    accent: '#0047cc',
    cap: '#1b2434',
    brass: '#d6a846',
    beak: '#d98f2b',
    feet: '#c37b31',
    book: '#1d4c9c',
    cup: '#f7f9fc',
    outline: '#151d2b',
    cheek: '#e09a9b',
    spark: '#d49a2a',
    water: '#0066dd',
  },
};

export function getBuddyAnimClasses(mode: OwlMode) {
  const body =
    mode === 'celebrate'
      ? 'buddy-anim-celebrate'
      : mode === 'happy'
      ? 'buddy-anim-happy'
      : mode === 'break'
      ? 'buddy-anim-breathe'
      : mode === 'sleepy'
      ? 'buddy-anim-sleepy'
      : mode === 'posture'
      ? 'buddy-anim-stretch'
      : mode === 'encourage'
      ? 'buddy-anim-nod'
      : mode === 'thinking'
      ? 'buddy-anim-tilt'
      : mode === 'tip'
      ? 'buddy-anim-perk'
      : mode === 'paused'
      ? ''
      : 'buddy-anim-idle';

  const leftWing =
    mode === 'celebrate'
      ? 'buddy-wing-l-cheer'
      : mode === 'happy'
      ? 'buddy-wing-l-flap'
      : mode === 'posture'
      ? 'buddy-wing-l-stretch'
      : mode === 'break'
      ? 'buddy-wing-l-rest'
      : '';

  const rightWing =
    mode === 'celebrate'
      ? 'buddy-wing-r-cheer'
      : mode === 'happy'
      ? 'buddy-wing-r-flap'
      : mode === 'tip'
      ? 'buddy-wing-r-raise'
      : mode === 'encourage'
      ? 'buddy-wing-r-pat'
      : mode === 'posture'
      ? 'buddy-wing-r-stretch'
      : mode === 'break'
      ? 'buddy-wing-r-rest'
      : '';

  const tail =
    mode === 'celebrate' || mode === 'happy'
      ? 'buddy-anim-tail-fast'
      : mode === 'paused' || mode === 'sleepy'
      ? ''
      : 'buddy-anim-tail';

  return { body, leftWing, rightWing, tail };
}

interface BuddyEyesProps {
  mode: OwlMode;
  lx: number;
  rx: number;
  cy: number;
  r: number;
  lidFill: string;
  blinkFill: string;
  outline: string;
  lookX: number;
  lookY: number;
  showGlasses?: boolean;
  brass?: string;
}

export const BuddyEyes: React.FC<BuddyEyesProps> = ({
  mode,
  lx,
  rx,
  cy,
  r,
  lidFill,
  blinkFill,
  outline,
  lookX,
  lookY,
  showGlasses = false,
  brass = '#d4a33d',
}) => {
  const px = Math.max(-1, Math.min(1, lookX)) * (r * 0.36);
  const py = Math.max(-1, Math.min(1, lookY)) * (r * 0.28);
  const pr = r * 0.56;
  const isSmile = mode === 'happy' || mode === 'celebrate';
  const isClosed = mode === 'paused';
  const isHalf = mode === 'break' || mode === 'sleepy';
  const isScan = mode === 'eye';
  const midX = (lx + rx) / 2;

  return (
    <g>
      {isSmile ? (
        <>
          <path
            d={`M${lx - r * 0.78} ${cy + 1} Q${lx} ${cy - r * 0.85} ${lx + r * 0.78} ${cy + 1}`}
            fill="none"
            stroke={outline}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d={`M${rx - r * 0.78} ${cy + 1} Q${rx} ${cy - r * 0.85} ${rx + r * 0.78} ${cy + 1}`}
            fill="none"
            stroke={outline}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </>
      ) : isClosed ? (
        <>
          <path
            d={`M${lx - r * 0.78} ${cy + 1} Q${lx} ${cy + r * 0.55} ${lx + r * 0.78} ${cy + 1}`}
            fill="none"
            stroke={outline}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <path
            d={`M${rx - r * 0.78} ${cy + 1} Q${rx} ${cy + r * 0.55} ${rx + r * 0.78} ${cy + 1}`}
            fill="none"
            stroke={outline}
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </>
      ) : (
        <>
          <circle cx={lx} cy={cy} r={r} fill="#ffffff" stroke={outline} strokeWidth="1.5" />
          <circle cx={rx} cy={cy} r={r} fill="#ffffff" stroke={outline} strokeWidth="1.5" />

          <g className={isScan ? 'buddy-anim-eyescan' : ''}>
            <circle cx={lx + (isScan ? 0 : px)} cy={cy + (isScan ? 0 : py)} r={pr} fill="#171411" />
            <circle
              cx={lx + (isScan ? 0 : px) + pr * 0.36}
              cy={cy + (isScan ? 0 : py) - pr * 0.36}
              r={Math.max(1.2, pr * 0.34)}
              fill="#ffffff"
            />
            <circle cx={rx + (isScan ? 0 : px)} cy={cy + (isScan ? 0 : py)} r={pr} fill="#171411" />
            <circle
              cx={rx + (isScan ? 0 : px) + pr * 0.36}
              cy={cy + (isScan ? 0 : py) - pr * 0.36}
              r={Math.max(1.2, pr * 0.34)}
              fill="#ffffff"
            />
          </g>

          {isHalf && (
            <>
              <path
                d={`M${lx - r} ${cy} A${r} ${r} 0 0 1 ${lx + r} ${cy} L${lx + r} ${cy + 1.4} L${lx - r} ${cy + 1.4} Z`}
                fill={lidFill}
                stroke={outline}
                strokeWidth="1.5"
                className={mode === 'sleepy' ? 'buddy-anim-droop' : ''}
              />
              <path
                d={`M${rx - r} ${cy} A${r} ${r} 0 0 1 ${rx + r} ${cy} L${rx + r} ${cy + 1.4} L${rx - r} ${cy + 1.4} Z`}
                fill={lidFill}
                stroke={outline}
                strokeWidth="1.5"
                className={mode === 'sleepy' ? 'buddy-anim-droop' : ''}
              />
            </>
          )}

          {!isHalf && !isScan && (
            <g className="buddy-anim-blink" style={{ transformOrigin: `${midX}px ${cy - r}px` }}>
              <rect x={lx - r - 1} y={cy - r - 1} width={r * 2 + 2} height={r * 2 + 2} rx={r} fill={blinkFill} />
              <rect x={rx - r - 1} y={cy - r - 1} width={r * 2 + 2} height={r * 2 + 2} rx={r} fill={blinkFill} />
              <path
                d={`M${lx - r * 0.85} ${cy} Q${lx} ${cy + r * 0.5} ${lx + r * 0.85} ${cy} M${rx - r * 0.85} ${cy} Q${rx} ${cy + r * 0.5} ${rx + r * 0.85} ${cy}`}
                fill="none"
                stroke={outline}
                strokeWidth="2.3"
                strokeLinecap="round"
              />
            </g>
          )}

          {mode === 'thinking' && (
            <path
              d={`M${rx - r} ${cy - r - 4} Q${rx} ${cy - r - 8} ${rx + r} ${cy - r - 4}`}
              fill="none"
              stroke={outline}
              strokeWidth="2.1"
              strokeLinecap="round"
            />
          )}
        </>
      )}

      {showGlasses && (
        <g fill="none" stroke={brass} strokeWidth="2.3" strokeLinecap="round">
          <circle cx={lx} cy={cy} r={r + 2.8} />
          <circle cx={rx} cy={cy} r={r + 2.8} />
          <path d={`M${lx + r + 2.8} ${cy - 0.5} Q${midX} ${cy - 3.5} ${rx - r - 2.8} ${cy - 0.5}`} />
        </g>
      )}
    </g>
  );
};

export const BuddyProps: React.FC<{ mode: OwlMode; p: BuddyPalette }> = ({ mode, p }) => {
  const showTeacup = mode === 'break';
  const showBook = !showTeacup && mode !== 'hydration';

  return (
    <>
      {showBook && (
        <g transform="translate(12, 98) rotate(-8)">
          <path
            d="M2 12 L17 9 L31 13 L16 17 Z"
            fill={p.book}
            stroke={p.outline}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M4 11 L16 7 L16 15 L4 11 Z"
            fill="#faf5eb"
            stroke={p.outline}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <path
            d="M29 12 L16 7 L16 15 L29 12 Z"
            fill="#f3ecdd"
            stroke={p.outline}
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
        </g>
      )}

      {showTeacup && (
        <g transform="translate(96, 91)">
          <path
            d="M9 -3 Q5 -10 10 -15 Q13 -19 9 -24"
            fill="none"
            stroke={p.outline}
            strokeWidth="1.8"
            strokeLinecap="round"
            opacity="0.48"
            className="buddy-anim-steam-1"
          />
          <path
            d="M17 -2 Q21 -9 16 -14 Q13 -18 17 -23"
            fill="none"
            stroke={p.outline}
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.38"
            className="buddy-anim-steam-2"
          />
          <path
            d="M22 6 C29 5, 29 17, 21 17"
            fill="none"
            stroke={p.cup}
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <path
            d="M22 6 C29 5, 29 17, 21 17"
            fill="none"
            stroke={p.outline}
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          <path
            d="M3 2 L23 2 L20 20 C19 23, 7 23, 6 20 Z"
            fill={p.cup}
            stroke={p.outline}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <ellipse cx="13" cy="2" rx="10" ry="3" fill="#7c4d29" stroke={p.outline} strokeWidth="1.6" />
        </g>
      )}
    </>
  );
};

export const BuddyIndicators: React.FC<{ mode: OwlMode; p: BuddyPalette }> = ({ mode, p }) => (
  <>
    {mode === 'sleepy' && (
      <g fill={p.accent} fontFamily="IBM Plex Mono, monospace" fontWeight="700">
        <text x="104" y="34" fontSize="13" className="buddy-anim-zzz-1">
          z
        </text>
        <text x="114" y="22" fontSize="16" className="buddy-anim-zzz-2">
          Z
        </text>
      </g>
    )}

    {mode === 'celebrate' && (
      <g className="buddy-anim-spark" style={{ transformOrigin: '70px 18px' }}>
        <path
          d="M22 22 L25 14 L28 22 L36 25 L28 28 L25 36 L22 28 L14 25 Z"
          fill={p.spark}
          stroke={p.outline}
          strokeWidth="1.4"
        />
        <path
          d="M114 20 L116 14 L118 20 L124 22 L118 24 L116 30 L114 24 L108 22 Z"
          fill={p.accent}
          stroke={p.outline}
          strokeWidth="1.2"
        />
        <circle cx="42" cy="10" r="3" fill={p.accent} />
        <circle cx="99" cy="9" r="3" fill={p.spark} />
      </g>
    )}

    {mode === 'happy' && (
      <g className="buddy-anim-spark" style={{ transformOrigin: '108px 26px' }}>
        <path
          d="M109 22 L111 16 L113 22 L119 24 L113 26 L111 32 L109 26 L103 24 Z"
          fill={p.spark}
          stroke={p.outline}
          strokeWidth="1.3"
        />
      </g>
    )}

    {mode === 'tip' && (
      <g transform="translate(103, 5)">
        <g className="buddy-anim-bulb" style={{ transformOrigin: '11px 16px' }}>
          <path
            d="M11 2 C5 2, 1 6.5, 1 11.5 C1 15, 3.2 17.5, 6 19.5 L6 23 L16 23 L16 19.5 C18.8 17.5, 21 15, 21 11.5 C21 6.5, 17 2, 11 2 Z"
            fill="#f7d265"
            stroke={p.outline}
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <line x1="7" y1="26" x2="15" y2="26" stroke={p.outline} strokeWidth="2" strokeLinecap="round" />
          <path
            d="M11 -3 L11 -6 M23 8 L26 6 M-1 8 L-4 6"
            stroke={p.spark}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
      </g>
    )}

    {mode === 'thinking' && (
      <g
        className="buddy-anim-float-gentle"
        fill={p.accent}
        fontFamily="IBM Plex Mono, monospace"
        fontWeight="700"
      >
        <circle cx="101" cy="36" r="2.2" />
        <circle cx="108" cy="29" r="3" />
        <text x="111" y="22" fontSize="18" stroke={p.outline} strokeWidth="0.6">
          ?
        </text>
      </g>
    )}

    {mode === 'encourage' && (
      <g transform="translate(102, 14)">
        <g className="buddy-anim-float-gentle">
          <path
            d="M10 18 C3 13, 0 9, 0 5.5 C0 2.5, 2.5 0, 5.5 0 C7.5 0, 9 1.2, 10 2.8 C11 1.2, 12.5 0, 14.5 0 C17.5 0, 20 2.5, 20 5.5 C20 9, 17 13, 10 18 Z"
            fill={p.cheek}
            stroke={p.outline}
            strokeWidth="1.6"
          />
        </g>
      </g>
    )}

    {mode === 'hydration' && (
      <g transform="translate(106, 20)">
        <g className="buddy-anim-drop">
          <path
            d="M9 0 C9 0, 18 11, 18 17 C18 22, 14 25, 9 25 C4 25, 0 22, 0 17 C0 11, 9 0, 9 0 Z"
            fill={p.water}
            stroke={p.outline}
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M5.5 16 C5.5 19, 7.5 21, 9.5 21"
            fill="none"
            stroke="#ffffff"
            strokeWidth="1.8"
            strokeLinecap="round"
            opacity="0.75"
          />
        </g>
      </g>
    )}

    {mode === 'eye' && (
      <g transform="translate(99, 10)">
        <g className="buddy-anim-float-gentle">
          <path
            d="M1 10 Q13 -1 25 10 Q13 21 1 10 Z"
            fill="#faf6ee"
            stroke={p.outline}
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <circle cx="13" cy="10" r="4" fill={p.accent} className="buddy-anim-eyescan-sm" />
        </g>
      </g>
    )}

    {mode === 'posture' && (
      <g transform="translate(105, 8)">
        <g className="buddy-anim-arrow-up">
          <path
            d="M8 24 L8 3 M2 9 L8 2 L14 9"
            fill="none"
            stroke={p.accent}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </g>
    )}

    {mode === 'paused' && (
      <g transform="translate(104, 18)">
        <rect
          x="0"
          y="0"
          width="5.5"
          height="16"
          rx="1.5"
          fill={p.brass}
          stroke={p.outline}
          strokeWidth="1.5"
        />
        <rect
          x="9"
          y="0"
          width="5.5"
          height="16"
          rx="1.5"
          fill={p.brass}
          stroke={p.outline}
          strokeWidth="1.5"
        />
      </g>
    )}
  </>
);
