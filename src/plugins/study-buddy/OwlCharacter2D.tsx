import React from 'react';
import type { BuddyFinish } from './storage';

export type OwlMode =
  | 'idle'
  | 'happy'
  | 'celebrate'
  | 'encourage'
  | 'thinking'
  | 'tip'
  | 'eye'
  | 'hydration'
  | 'posture'
  | 'break'
  | 'sleepy'
  | 'paused';

interface Palette {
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

const PALETTES: Record<BuddyFinish, Palette> = {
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

interface OwlCharacter2DProps {
  mode: OwlMode;
  finish: BuddyFinish;
  lookX: number; // -1..1
  lookY: number; // -1..1
  hopKey?: number;
  className?: string;
}

/**
 * Pure 2D illustrated Clippy-style scholar owl.
 * Transparent background — the owl silhouette itself is the container.
 * Every functional mode drives its own distinct pose, eye expression, prop, and indicator.
 */
export const OwlCharacter2D: React.FC<OwlCharacter2DProps> = ({
  mode,
  finish,
  lookX,
  lookY,
  hopKey = 0,
  className = 'w-[116px] h-[110px]',
}) => {
  const p = PALETTES[finish];
  const px = Math.max(-1, Math.min(1, lookX)) * 3.2;
  const py = Math.max(-1, Math.min(1, lookY)) * 2.4;

  const isSmileEyes = mode === 'happy' || mode === 'celebrate';
  const isClosedEyes = mode === 'paused';
  const isHalfEyes = mode === 'break' || mode === 'sleepy';
  const isEyeScan = mode === 'eye';
  const showTeacup = mode === 'break';
  const showBook = !showTeacup && mode !== 'hydration';

  const bodyAnimClass =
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

  const leftWingClass =
    mode === 'celebrate'
      ? 'buddy-wing-l-cheer'
      : mode === 'happy'
      ? 'buddy-wing-l-flap'
      : mode === 'posture'
      ? 'buddy-wing-l-stretch'
      : mode === 'break'
      ? 'buddy-wing-l-rest'
      : mode === 'sleepy' || mode === 'paused'
      ? ''
      : '';

  const rightWingClass =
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

  return (
    <svg
      key={hopKey > 0 && (mode === 'happy' || mode === 'celebrate') ? `hop-${hopKey}` : 'owl'}
      viewBox="0 0 140 132"
      className={`${className} overflow-visible select-none`}
      style={{ filter: 'drop-shadow(0 5px 8px rgba(15, 12, 8, 0.22))' }}
      aria-hidden="true"
    >
      {/* Subtle grounded shadow ellipse directly beneath owl feet */}
      <ellipse
        cx="70"
        cy="121"
        rx="32"
        ry="5.5"
        fill="rgba(20, 15, 10, 0.16)"
        className={mode === 'celebrate' || mode === 'happy' ? 'buddy-shadow-hop' : ''}
      />

      {/* Main animated character group */}
      <g className={bodyAnimClass} style={{ transformOrigin: '70px 118px' }}>
        {/* Tail feathers peeking behind */}
        <path
          d="M52 96 L44 114 L58 108 L70 116 L82 108 L96 114 L88 96 Z"
          fill={p.wing}
          stroke={p.outline}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />

        {/* Feet */}
        <g fill={p.feet} stroke={p.outline} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M51 114 C48 119, 51 121, 55 119 C57 121, 61 121, 61 117 L59 113 Z" />
          <path d="M79 113 L77 117 C77 121, 81 121, 83 119 C87 121, 90 119, 87 114 Z" />
        </g>

        {/* Plump pear-shaped owl body */}
        <path
          d="M70 30 C48 30, 34 45, 34 69 C34 95, 45 115, 70 115 C95 115, 106 95, 106 69 C106 45, 92 30, 70 30 Z"
          fill={p.body}
          stroke={p.outline}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />

        {/* Ear tufts */}
        <path
          d="M42 44 L31 24 L54 35 Z"
          fill={p.wing}
          stroke={p.outline}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M98 44 L109 24 L86 35 Z"
          fill={p.wing}
          stroke={p.outline}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />

        {/* Soft cream belly patch */}
        <path
          d="M70 66 C53 66, 46 78, 46 92 C46 105, 56 112, 70 112 C84 112, 94 105, 94 92 C94 78, 87 66, 70 66 Z"
          fill={p.belly}
          stroke={p.outline}
          strokeWidth="1.6"
        />

        {/* Gentle feather scallops */}
        <path
          d="M55 83 Q60 88 65 83 M65 83 Q70 88 75 83 M75 83 Q80 88 85 83 M60 95 Q65 100 70 95 M70 95 Q75 100 80 95"
          fill="none"
          stroke={p.wing}
          strokeWidth="1.7"
          strokeLinecap="round"
          opacity="0.58"
        />

        {/* Left wing */}
        <g className={leftWingClass} style={{ transformOrigin: '37px 66px' }}>
          <path
            d="M39 62 C25 65, 22 86, 30 100 C33 105, 40 101, 41 91 C42 82, 42 71, 39 62 Z"
            fill={p.wing}
            stroke={p.outline}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M31 85 Q35 90 38 87"
            fill="none"
            stroke={p.belly}
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.7"
          />
        </g>

        {/* Right wing */}
        <g className={rightWingClass} style={{ transformOrigin: '103px 66px' }}>
          <path
            d="M101 62 C115 65, 118 86, 110 100 C107 105, 100 101, 99 91 C98 82, 98 71, 101 62 Z"
            fill={p.wing}
            stroke={p.outline}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path
            d="M109 85 Q105 90 102 87"
            fill="none"
            stroke={p.belly}
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.7"
          />
        </g>

        {/* Facial disc */}
        <path
          d="M70 43 C61 36, 42 39, 42 54 C42 66, 54 72, 70 67 C86 72, 98 66, 98 54 C98 39, 79 36, 70 43 Z"
          fill={p.faceDisc}
          stroke={p.outline}
          strokeWidth="1.6"
        />

        {/* Rosy cheeks */}
        <ellipse
          cx="46"
          cy="61"
          rx="5"
          ry="3"
          fill={p.cheek}
          opacity={mode === 'happy' || mode === 'celebrate' || mode === 'encourage' ? 0.72 : 0.42}
        />
        <ellipse
          cx="94"
          cy="61"
          rx="5"
          ry="3"
          fill={p.cheek}
          opacity={mode === 'happy' || mode === 'celebrate' || mode === 'encourage' ? 0.72 : 0.42}
        />

        {/* Eyes & expressions */}
        <g>
          {isSmileEyes ? (
            <>
              <path
                d="M49 54 Q55.5 47 62 54"
                fill="none"
                stroke={p.outline}
                strokeWidth="3"
                strokeLinecap="round"
              />
              <path
                d="M78 54 Q84.5 47 91 54"
                fill="none"
                stroke={p.outline}
                strokeWidth="3"
                strokeLinecap="round"
              />
            </>
          ) : isClosedEyes ? (
            <>
              <path
                d="M49 54 Q55.5 58 62 54"
                fill="none"
                stroke={p.outline}
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              <path
                d="M78 54 Q84.5 58 91 54"
                fill="none"
                stroke={p.outline}
                strokeWidth="2.6"
                strokeLinecap="round"
              />
            </>
          ) : (
            <>
              {/* Eye sockets */}
              <circle cx="55.5" cy="53" r="8.2" fill="#ffffff" stroke={p.outline} strokeWidth="1.4" />
              <circle cx="84.5" cy="53" r="8.2" fill="#ffffff" stroke={p.outline} strokeWidth="1.4" />

              {/* Pupils (track pointer or gently scan left-right in eye-rest mode) */}
              <g className={isEyeScan ? 'buddy-anim-eyescan' : ''}>
                <circle
                  cx={55.5 + (isEyeScan ? 0 : px)}
                  cy={53 + (isEyeScan ? 0 : py)}
                  r="4.5"
                  fill="#171411"
                />
                <circle
                  cx={55.5 + (isEyeScan ? 0 : px) + 1.6}
                  cy={53 + (isEyeScan ? 0 : py) - 1.6}
                  r="1.6"
                  fill="#ffffff"
                />
                <circle
                  cx={84.5 + (isEyeScan ? 0 : px)}
                  cy={53 + (isEyeScan ? 0 : py)}
                  r="4.5"
                  fill="#171411"
                />
                <circle
                  cx={84.5 + (isEyeScan ? 0 : px) + 1.6}
                  cy={53 + (isEyeScan ? 0 : py) - 1.6}
                  r="1.6"
                  fill="#ffffff"
                />
              </g>

              {/* Half-lids for cozy break/sleepy modes */}
              {isHalfEyes && (
                <>
                  <path
                    d="M47.3 53 A8.2 8.2 0 0 1 63.7 53 L63.7 54.5 L47.3 54.5 Z"
                    fill={p.body}
                    stroke={p.outline}
                    strokeWidth="1.6"
                    className={mode === 'sleepy' ? 'buddy-anim-droop' : ''}
                  />
                  <path
                    d="M76.3 53 A8.2 8.2 0 0 1 92.7 53 L92.7 54.5 L76.3 54.5 Z"
                    fill={p.body}
                    stroke={p.outline}
                    strokeWidth="1.6"
                    className={mode === 'sleepy' ? 'buddy-anim-droop' : ''}
                  />
                </>
              )}

              {/* Natural periodic blink overlay when awake */}
              {!isHalfEyes && !isEyeScan && (
                <g className="buddy-anim-blink" style={{ transformOrigin: '70px 45px' }}>
                  <rect x="46" y="44" width="19" height="17" rx="8" fill={p.faceDisc} />
                  <rect x="75" y="44" width="19" height="17" rx="8" fill={p.faceDisc} />
                  <path
                    d="M48 53 Q55.5 57 63 53 M77 53 Q84.5 57 92 53"
                    fill="none"
                    stroke={p.outline}
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                </g>
              )}

              {/* Curious raised brow for thinking mode */}
              {mode === 'thinking' && (
                <path
                  d="M77 40 Q85 35 92 39"
                  fill="none"
                  stroke={p.outline}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              )}
            </>
          )}
        </g>

        {/* Cute round brushed-brass scholar spectacles */}
        <g fill="none" stroke={p.brass} strokeWidth="2.5" strokeLinecap="round">
          <circle cx="55.5" cy="53" r="11" />
          <circle cx="84.5" cy="53" r="11" />
          <path d="M66.5 52 Q70 49 73.5 52" />
          <path d="M44.5 51 L37 49" />
          <path d="M95.5 51 L103 49" />
        </g>

        {/* Beak */}
        <path
          d="M65.5 58 L74.5 58 L70 67 Z"
          fill={p.beak}
          stroke={p.outline}
          strokeWidth="1.9"
          strokeLinejoin="round"
        />

        {/* Tilted miniature mortarboard scholar cap */}
        <g transform="translate(72, 26) rotate(-7)">
          <path
            d="M-15 6 L15 6 L13 -1 L-13 -1 Z"
            fill={p.cap}
            stroke={p.outline}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <polygon
            points="0,-10 26,-1 0,7 -26,-1"
            fill={p.cap}
            stroke={p.outline}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="0" cy="-1.5" r="2.8" fill={p.brass} stroke={p.outline} strokeWidth="1.1" />
          {/* Swinging tassel */}
          <g className="buddy-anim-tassel" style={{ transformOrigin: '0px -1px' }}>
            <path d="M0 -1 Q18 -1 22 14" fill="none" stroke={p.accent} strokeWidth="2.3" strokeLinecap="round" />
            <path d="M19 14 L25 14 L24 22 L20 22 Z" fill={p.brass} stroke={p.outline} strokeWidth="1.2" />
          </g>
        </g>

        {/* Prop: Tiny open study book resting at bottom-left */}
        {showBook && (
          <g transform="translate(13, 98) rotate(-8)">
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

        {/* Prop: Cozy steaming teacup in break mode */}
        {showTeacup && (
          <g transform="translate(96, 91)">
            {/* Rising steam curls */}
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
            {/* Handle */}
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
            {/* Cup body */}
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
      </g>

      {/* Expressive floating mode indicators (no boxes, crisp vector glyphs) */}
      {mode === 'sleepy' && (
        <g fill={p.accent} fontFamily="IBM Plex Mono, monospace" fontWeight="700">
          <text x="104" y="34" fontSize="13" className="buddy-anim-zzz-1">z</text>
          <text x="114" y="22" fontSize="16" className="buddy-anim-zzz-2">Z</text>
        </g>
      )}

      {mode === 'celebrate' && (
        <g className="buddy-anim-spark" style={{ transformOrigin: '70px 18px' }}>
          <path d="M22 22 L25 14 L28 22 L36 25 L28 28 L25 36 L22 28 L14 25 Z" fill={p.spark} stroke={p.outline} strokeWidth="1.4" />
          <path d="M114 20 L116 14 L118 20 L124 22 L118 24 L116 30 L114 24 L108 22 Z" fill={p.accent} stroke={p.outline} strokeWidth="1.2" />
          <circle cx="42" cy="10" r="3" fill={p.accent} />
          <circle cx="99" cy="9" r="3" fill={p.spark} />
        </g>
      )}

      {mode === 'happy' && (
        <g className="buddy-anim-spark" style={{ transformOrigin: '108px 26px' }}>
          <path d="M109 22 L111 16 L113 22 L119 24 L113 26 L111 32 L109 26 L103 24 Z" fill={p.spark} stroke={p.outline} strokeWidth="1.3" />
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
            <path d="M11 -3 L11 -6 M23 8 L26 6 M-1 8 L-4 6" stroke={p.spark} strokeWidth="2" strokeLinecap="round" />
          </g>
        </g>
      )}

      {mode === 'thinking' && (
        <g className="buddy-anim-float-gentle" fill={p.accent} fontFamily="IBM Plex Mono, monospace" fontWeight="700">
          <circle cx="101" cy="36" r="2.2" />
          <circle cx="108" cy="29" r="3" />
          <text x="111" y="22" fontSize="18" stroke={p.outline} strokeWidth="0.6">?</text>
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
            <path d="M5.5 16 C5.5 19, 7.5 21, 9.5 21" fill="none" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" opacity="0.75" />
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
          <rect x="0" y="0" width="5.5" height="16" rx="1.5" fill={p.brass} stroke={p.outline} strokeWidth="1.5" />
          <rect x="9" y="0" width="5.5" height="16" rx="1.5" fill={p.brass} stroke={p.outline} strokeWidth="1.5" />
        </g>
      )}
    </svg>
  );
};
