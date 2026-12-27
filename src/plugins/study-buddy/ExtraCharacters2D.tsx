import React from 'react';
import {
  BuddyEyes,
  BuddyIndicators,
  BuddyProps,
  FINISH_PALETTES,
  getBuddyAnimClasses,
  type BuddyPalette,
} from './characterShared';
import type { OwlMode } from './OwlCharacter2D';
import type { BuddyCharacter, BuddyFinish } from './storage';

interface ExtraCharProps {
  character: Exclude<BuddyCharacter, 'owl'>;
  mode: OwlMode;
  finish: BuddyFinish;
  lookX: number;
  lookY: number;
  hopKey?: number;
  className?: string;
}

function buildSpeciesPalettes(base: BuddyPalette) {
  return {
    cat: {
      coat: base.wing,
      light: base.belly,
      earInner: base.cheek,
      nose: '#c97272',
    },
    fox: {
      coat:
        base.accent === '#9a3412'
          ? '#c96a2b'
          : base.accent === '#2b5e40'
          ? '#7c8f73'
          : '#4a6fa5',
      darkTip: '#2e2520',
      light: '#fbf6ec',
    },
    penguin: {
      coat: '#262d38',
      belly: '#f8fafc',
      beak: base.beak,
    },
    bunny: {
      coat: base.body,
      light: base.belly,
      earInner: base.cheek,
      nose: '#cf7d7f',
    },
    frog: {
      coat:
        base.accent === '#0047cc'
          ? '#5899a3'
          : base.accent === '#2b5e40'
          ? '#6c9d6e'
          : '#7ba66e',
      belly: '#eef3df',
      dark: '#486b42',
    },
  };
}

export const ExtraCharacter2D: React.FC<ExtraCharProps> = ({
  character,
  mode,
  finish,
  lookX,
  lookY,
  hopKey = 0,
  className = 'w-[116px] h-[110px]',
}) => {
  const p = FINISH_PALETTES[finish];
  const anim = getBuddyAnimClasses(mode);
  const cheekOpacity = mode === 'happy' || mode === 'celebrate' || mode === 'encourage' ? 0.72 : 0.42;

  const species = buildSpeciesPalettes(p);
  const renderSpecies = () => {
    if (character === 'cat') {
      const c = species.cat;
      return (
        <>
          {/* Curled swaying tail */}
          <g className={anim.tail} style={{ transformOrigin: '92px 104px' }}>
            <path
              d="M90 104 C114 102, 118 76, 108 66 C105 63, 101 66, 104 71 C110 80, 105 94, 88 97"
              fill={c.coat}
              stroke={p.outline}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>

          {/* Back paws */}
          <ellipse cx="53" cy="113" rx="10" ry="6" fill={c.light} stroke={p.outline} strokeWidth="2" />
          <ellipse cx="87" cy="113" rx="10" ry="6" fill={c.light} stroke={p.outline} strokeWidth="2" />

          {/* Round sitting body */}
          <path
            d="M70 46 C46 46, 36 66, 36 90 C36 108, 48 115, 70 115 C92 115, 104 108, 104 90 C104 66, 94 46, 70 46 Z"
            fill={p.body}
            stroke={p.outline}
            strokeWidth="2.4"
          />

          {/* Chest bib */}
          <ellipse cx="70" cy="92" rx="18" ry="18" fill={c.light} stroke={p.outline} strokeWidth="1.5" />

          {/* Left & right paws/arms */}
          <g className={anim.leftWing} style={{ transformOrigin: '42px 76px' }}>
            <path
              d="M42 74 C31 79, 29 94, 37 101 C42 104, 48 97, 45 86 Z"
              fill={p.body}
              stroke={p.outline}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
          </g>
          <g className={anim.rightWing} style={{ transformOrigin: '98px 76px' }}>
            <path
              d="M98 74 C109 79, 111 94, 103 101 C98 104, 92 97, 95 86 Z"
              fill={p.body}
              stroke={p.outline}
              strokeWidth="2.1"
              strokeLinejoin="round"
            />
          </g>

          {/* Collar + brass bell */}
          <path
            d="M48 70 Q70 79 92 70"
            fill="none"
            stroke={p.accent}
            strokeWidth="6"
            strokeLinecap="round"
          />
          <path
            d="M48 70 Q70 79 92 70"
            fill="none"
            stroke={p.outline}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <circle cx="70" cy="77" r="4.8" fill={p.brass} stroke={p.outline} strokeWidth="1.6" />
          <circle cx="70" cy="78" r="1.1" fill={p.outline} />

          {/* Ears */}
          <g className={mode === 'idle' || mode === 'tip' ? 'buddy-anim-ear' : ''} style={{ transformOrigin: '45px 38px' }}>
            <path d="M40 42 L34 18 L57 32 Z" fill={p.body} stroke={p.outline} strokeWidth="2.3" strokeLinejoin="round" />
            <path d="M42 36 L39 24 L52 32 Z" fill={c.earInner} opacity="0.82" />
          </g>
          <path d="M100 42 L106 18 L83 32 Z" fill={p.body} stroke={p.outline} strokeWidth="2.3" strokeLinejoin="round" />
          <path d="M98 36 L101 24 L88 32 Z" fill={c.earInner} opacity="0.82" />

          {/* Head */}
          <ellipse cx="70" cy="51" rx="33" ry="26" fill={p.body} stroke={p.outline} strokeWidth="2.4" />
          {/* Cute forehead stripes */}
          <path d="M64 28 L66 36 M70 26 L70 35 M76 28 L74 36" stroke={c.coat} strokeWidth="2.4" strokeLinecap="round" opacity="0.7" />

          {/* Cheeks */}
          <ellipse cx="47" cy="58" rx="5" ry="3" fill={p.cheek} opacity={cheekOpacity} />
          <ellipse cx="93" cy="58" rx="5" ry="3" fill={p.cheek} opacity={cheekOpacity} />

          <BuddyEyes
            mode={mode}
            lx={57}
            rx={83}
            cy={50}
            r={7.5}
            lidFill={p.body}
            blinkFill={p.body}
            outline={p.outline}
            lookX={lookX}
            lookY={lookY}
          />

          {/* Tiny nose, smile, and whiskers */}
          <path d="M67 56 L73 56 L70 60 Z" fill={c.nose} stroke={p.outline} strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M64 62 Q67 65 70 60 Q73 65 76 62" fill="none" stroke={p.outline} strokeWidth="1.8" strokeLinecap="round" />
          <path
            d="M45 55 L34 53 M45 59 L35 61 M95 55 L106 53 M95 59 L105 61"
            stroke={p.outline}
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity="0.75"
          />
        </>
      );
    }

    if (character === 'fox') {
      const c = species.fox;
      return (
        <>
          {/* Fluffy white-tipped tail */}
          <g className={anim.tail} style={{ transformOrigin: '92px 104px' }}>
            <path
              d="M88 104 C112 104, 122 86, 114 70 C106 72, 100 80, 96 90 C94 96, 90 100, 88 104 Z"
              fill={c.coat}
              stroke={p.outline}
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
            <path
              d="M114 70 C110 71, 106 74, 103 78 L113 84 C116 79, 116 74, 114 70 Z"
              fill={c.light}
              stroke={p.outline}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </g>

          {/* Dark paws */}
          <ellipse cx="53" cy="113" rx="9.5" ry="5.5" fill={c.darkTip} stroke={p.outline} strokeWidth="2" />
          <ellipse cx="87" cy="113" rx="9.5" ry="5.5" fill={c.darkTip} stroke={p.outline} strokeWidth="2" />

          {/* Body */}
          <path
            d="M70 50 C48 50, 38 68, 38 92 C38 109, 50 115, 70 115 C90 115, 102 109, 102 92 C102 68, 92 50, 70 50 Z"
            fill={c.coat}
            stroke={p.outline}
            strokeWidth="2.4"
          />
          <ellipse cx="70" cy="94" rx="17" ry="18" fill={c.light} stroke={p.outline} strokeWidth="1.4" />

          {/* Arms */}
          <g className={anim.leftWing} style={{ transformOrigin: '43px 76px' }}>
            <path d="M43 74 C31 79, 29 94, 37 101 C42 103, 47 96, 45 86 Z" fill={c.darkTip} stroke={p.outline} strokeWidth="2" />
          </g>
          <g className={anim.rightWing} style={{ transformOrigin: '97px 76px' }}>
            <path d="M97 74 C109 79, 111 94, 103 101 C98 103, 93 96, 95 86 Z" fill={c.darkTip} stroke={p.outline} strokeWidth="2" />
          </g>

          {/* Cozy scarf */}
          <path d="M46 72 Q70 81 94 72 L91 79 Q70 88 49 79 Z" fill={p.brass} stroke={p.outline} strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M81 78 L86 95 L93 93 L88 76 Z" fill={p.brass} stroke={p.outline} strokeWidth="1.7" strokeLinejoin="round" />

          {/* Tall dark-tipped fox ears */}
          <path d="M43 40 L31 15 L58 30 Z" fill={c.coat} stroke={p.outline} strokeWidth="2.3" strokeLinejoin="round" />
          <path d="M35 24 L31 15 L44 21 Z" fill={c.darkTip} />
          <path d="M97 40 L109 15 L82 30 Z" fill={c.coat} stroke={p.outline} strokeWidth="2.3" strokeLinejoin="round" />
          <path d="M105 24 L109 15 L96 21 Z" fill={c.darkTip} />

          {/* Fox head + white cheek ruffs */}
          <path
            d="M70 26 C49 26, 36 39, 34 52 C40 66, 54 74, 70 74 C86 74, 100 66, 106 52 C104 39, 91 26, 70 26 Z"
            fill={c.coat}
            stroke={p.outline}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M35 52 C44 48, 56 50, 70 60 C84 50, 96 48, 105 52 C100 66, 86 74, 70 74 C54 74, 40 66, 35 52 Z"
            fill={c.light}
            stroke={p.outline}
            strokeWidth="1.5"
            strokeLinejoin="round"
          />

          <ellipse cx="47" cy="60" rx="4.5" ry="2.6" fill={p.cheek} opacity={cheekOpacity} />
          <ellipse cx="93" cy="60" rx="4.5" ry="2.6" fill={p.cheek} opacity={cheekOpacity} />

          <BuddyEyes
            mode={mode}
            lx={56}
            rx={84}
            cy={49}
            r={7}
            lidFill={c.coat}
            blinkFill={c.coat}
            outline={p.outline}
            lookX={lookX}
            lookY={lookY}
          />

          {/* Cute fox nose */}
          <ellipse cx="70" cy="60" rx="4.6" ry="3.3" fill={c.darkTip} />
          <path d="M64 65 Q70 69 76 65" fill="none" stroke={p.outline} strokeWidth="1.8" strokeLinecap="round" />
        </>
      );
    }

    if (character === 'penguin') {
      const c = species.penguin;
      return (
        <>
          {/* Bright webbed feet */}
          <ellipse cx="53" cy="115" rx="12" ry="5" fill={c.beak} stroke={p.outline} strokeWidth="2" />
          <ellipse cx="87" cy="115" rx="12" ry="5" fill={c.beak} stroke={p.outline} strokeWidth="2" />

          {/* Plump oval penguin body */}
          <path
            d="M70 25 C46 25, 36 47, 36 74 C36 102, 48 115, 70 115 C92 115, 104 102, 104 74 C104 47, 94 25, 70 25 Z"
            fill={c.coat}
            stroke={p.outline}
            strokeWidth="2.4"
          />

          {/* White belly & heart-shaped face patch */}
          <path
            d="M70 43 C62 34, 46 39, 46 53 C46 61, 49 67, 47 75 C44 92, 51 111, 70 111 C89 111, 96 92, 93 75 C91 67, 94 61, 94 53 C94 39, 78 34, 70 43 Z"
            fill={c.belly}
            stroke={p.outline}
            strokeWidth="1.4"
          />

          {/* Flipper wings */}
          <g className={anim.leftWing} style={{ transformOrigin: '38px 66px' }}>
            <path
              d="M40 62 C23 68, 19 88, 28 99 C34 103, 41 94, 41 80 Z"
              fill={c.coat}
              stroke={p.outline}
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
          </g>
          <g className={anim.rightWing} style={{ transformOrigin: '102px 66px' }}>
            <path
              d="M100 62 C117 68, 121 88, 112 99 C106 103, 99 94, 99 80 Z"
              fill={c.coat}
              stroke={p.outline}
              strokeWidth="2.2"
              strokeLinejoin="round"
            />
          </g>

          {/* Cozy accent scarf */}
          <path d="M44 68 Q70 76 96 68 L94 76 Q70 84 46 76 Z" fill={p.accent} stroke={p.outline} strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M51 74 L48 93 L56 94 L58 75 Z" fill={p.accent} stroke={p.outline} strokeWidth="1.7" strokeLinejoin="round" />

          {/* Tiny tuft on head */}
          <path d="M67 26 Q64 16 70 18 Q76 15 74 26" fill={c.coat} stroke={p.outline} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />

          <ellipse cx="48" cy="58" rx="4.8" ry="2.8" fill={p.cheek} opacity={cheekOpacity} />
          <ellipse cx="92" cy="58" rx="4.8" ry="2.8" fill={p.cheek} opacity={cheekOpacity} />

          <BuddyEyes
            mode={mode}
            lx={57}
            rx={83}
            cy={50}
            r={7}
            lidFill={c.coat}
            blinkFill={c.belly}
            outline={p.outline}
            lookX={lookX}
            lookY={lookY}
          />

          {/* Cheerful rounded beak */}
          <path
            d="M62 56 Q70 52 78 56 Q70 66 62 56 Z"
            fill={c.beak}
            stroke={p.outline}
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
        </>
      );
    }

    if (character === 'bunny') {
      const c = species.bunny;
      return (
        <>
          {/* Fluffy pom-pom tail */}
          <circle cx="101" cy="100" r="10" fill={c.light} stroke={p.outline} strokeWidth="2" />

          {/* Big cute bunny feet */}
          <ellipse cx="52" cy="113" rx="12" ry="6" fill={c.light} stroke={p.outline} strokeWidth="2" />
          <ellipse cx="88" cy="113" rx="12" ry="6" fill={c.light} stroke={p.outline} strokeWidth="2" />

          {/* Tall expressive ears */}
          <g className={mode === 'sleepy' ? '' : 'buddy-anim-ear'} style={{ transformOrigin: '54px 36px' }}>
            <path
              d="M54 38 C45 20, 44 6, 53 6 C61 6, 63 22, 61 36 Z"
              fill={c.coat}
              stroke={p.outline}
              strokeWidth="2.3"
              strokeLinejoin="round"
            />
            <path d="M54 32 C49 21, 49 12, 53 12 C57 12, 58 22, 57 31 Z" fill={c.earInner} opacity="0.78" />
          </g>
          <path
            d="M84 38 C91 20, 96 9, 88 7 C80 5, 76 22, 77 36 Z"
            fill={c.coat}
            stroke={p.outline}
            strokeWidth="2.3"
            strokeLinejoin="round"
          />
          <path d="M82 32 C86 21, 88 13, 85 13 C82 13, 80 22, 79 31 Z" fill={c.earInner} opacity="0.78" />

          {/* Body */}
          <path
            d="M70 50 C48 50, 38 68, 38 92 C38 109, 50 115, 70 115 C90 115, 102 109, 102 92 C102 68, 92 50, 70 50 Z"
            fill={c.coat}
            stroke={p.outline}
            strokeWidth="2.4"
          />
          <ellipse cx="70" cy="93" rx="18" ry="18" fill={c.light} stroke={p.outline} strokeWidth="1.4" />

          {/* Little arms */}
          <g className={anim.leftWing} style={{ transformOrigin: '43px 78px' }}>
            <path d="M43 75 C31 80, 29 94, 37 101 C42 103, 47 96, 45 86 Z" fill={c.coat} stroke={p.outline} strokeWidth="2.1" />
          </g>
          <g className={anim.rightWing} style={{ transformOrigin: '97px 78px' }}>
            <path d="M97 75 C109 80, 111 94, 103 101 C98 103, 93 96, 95 86 Z" fill={c.coat} stroke={p.outline} strokeWidth="2.1" />
          </g>

          {/* Cute scholar bow tie */}
          <g transform="translate(70, 76)">
            <path d="M-11 -5 L0 0 L-11 5 Z M11 -5 L0 0 L11 5 Z" fill={p.accent} stroke={p.outline} strokeWidth="1.5" strokeLinejoin="round" />
            <circle cx="0" cy="0" r="2.8" fill={p.brass} stroke={p.outline} strokeWidth="1.2" />
          </g>

          {/* Head */}
          <ellipse cx="70" cy="54" rx="31" ry="24" fill={c.coat} stroke={p.outline} strokeWidth="2.4" />

          <ellipse cx="47" cy="60" rx="5.2" ry="3.2" fill={p.cheek} opacity={cheekOpacity} />
          <ellipse cx="93" cy="60" rx="5.2" ry="3.2" fill={p.cheek} opacity={cheekOpacity} />

          <BuddyEyes
            mode={mode}
            lx={57}
            rx={83}
            cy={53}
            r={7.1}
            lidFill={c.coat}
            blinkFill={c.coat}
            outline={p.outline}
            lookX={lookX}
            lookY={lookY}
            showGlasses
            brass={p.brass}
          />

          {/* Pink nose & bunny mouth */}
          <ellipse cx="70" cy="61" rx="3.8" ry="2.6" fill={c.nose} stroke={p.outline} strokeWidth="1.2" />
          <path d="M64 65 Q67 68 70 64 Q73 68 76 65" fill="none" stroke={p.outline} strokeWidth="1.7" strokeLinecap="round" />
        </>
      );
    }

    // Frog!
    const c = species.frog;
    return (
      <>
        {/* Cute folded frog legs */}
        <path
          d="M42 96 C26 95, 25 113, 38 115 L52 115 C52 106, 49 98, 42 96 Z"
          fill={c.coat}
          stroke={p.outline}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M98 96 C114 95, 115 113, 102 115 L88 115 C88 106, 91 98, 98 96 Z"
          fill={c.coat}
          stroke={p.outline}
          strokeWidth="2.2"
          strokeLinejoin="round"
        />

        {/* Plump sitting frog body */}
        <path
          d="M70 46 C44 46, 33 65, 34 89 C35 107, 48 115, 70 115 C92 115, 105 107, 106 89 C107 65, 96 46, 70 46 Z"
          fill={c.coat}
          stroke={p.outline}
          strokeWidth="2.4"
        />
        <ellipse cx="70" cy="92" rx="22" ry="18" fill={c.belly} stroke={p.outline} strokeWidth="1.5" />

        {/* Little frog arms */}
        <g className={anim.leftWing} style={{ transformOrigin: '42px 79px' }}>
          <path d="M42 76 C31 80, 29 93, 36 100 C40 102, 46 95, 45 86 Z" fill={c.coat} stroke={p.outline} strokeWidth="2.1" />
        </g>
        <g className={anim.rightWing} style={{ transformOrigin: '98px 79px' }}>
          <path d="M98 76 C109 80, 111 93, 104 100 C100 102, 94 95, 95 86 Z" fill={c.coat} stroke={p.outline} strokeWidth="2.1" />
        </g>

        {/* Big adorable eye bumps on crown */}
        <circle cx="49" cy="40" r="14.5" fill={c.coat} stroke={p.outline} strokeWidth="2.4" />
        <circle cx="91" cy="40" r="14.5" fill={c.coat} stroke={p.outline} strokeWidth="2.4" />

        {/* Tiny scholar bow tie */}
        <g transform="translate(70, 77)">
          <path d="M-11 -5 L0 0 L-11 5 Z M11 -5 L0 0 L11 5 Z" fill={p.accent} stroke={p.outline} strokeWidth="1.5" strokeLinejoin="round" />
          <circle cx="0" cy="0" r="2.8" fill={p.brass} stroke={p.outline} strokeWidth="1.2" />
        </g>

        {/* Rosy cheeks */}
        <ellipse cx="45" cy="60" rx="5.5" ry="3.4" fill={p.cheek} opacity={cheekOpacity} />
        <ellipse cx="95" cy="60" rx="5.5" ry="3.4" fill={p.cheek} opacity={cheekOpacity} />

        {/* Nostrils + wide gentle frog smile */}
        <circle cx="65" cy="54" r="1.4" fill={c.dark} />
        <circle cx="75" cy="54" r="1.4" fill={c.dark} />
        <path
          d={mode === 'happy' || mode === 'celebrate' ? 'M53 60 Q70 74 87 60' : 'M54 61 Q70 69 86 61'}
          fill="none"
          stroke={p.outline}
          strokeWidth="2.2"
          strokeLinecap="round"
        />

        <BuddyEyes
          mode={mode}
          lx={49}
          rx={91}
          cy={40}
          r={8.4}
          lidFill={c.coat}
          blinkFill={c.coat}
          outline={p.outline}
          lookX={lookX}
          lookY={lookY}
        />
      </>
    );
  };

  return (
    <svg
      key={hopKey > 0 && (mode === 'happy' || mode === 'celebrate') ? `hop-${hopKey}` : character}
      viewBox="0 0 140 132"
      className={`${className} overflow-visible select-none`}
      style={{ filter: 'drop-shadow(0 5px 8px rgba(15, 12, 8, 0.22))' }}
      aria-hidden="true"
    >
      <ellipse
        cx="70"
        cy="121"
        rx="32"
        ry="5.5"
        fill="rgba(20, 15, 10, 0.16)"
        className={mode === 'celebrate' || mode === 'happy' ? 'buddy-shadow-hop' : ''}
      />
      <g className={anim.body} style={{ transformOrigin: '70px 118px' }}>
        {renderSpecies()}
        <BuddyProps mode={mode} p={p} />
      </g>
      <BuddyIndicators mode={mode} p={p} />
    </svg>
  );
};
