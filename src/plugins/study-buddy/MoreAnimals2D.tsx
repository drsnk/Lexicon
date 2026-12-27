import React from 'react';
import {
  BuddyEyes,
  BuddyIndicators,
  BuddyProps,
  FINISH_PALETTES,
  getBuddyAnimClasses,
} from './characterShared';
import type { OwlMode } from './OwlCharacter2D';
import type { BuddyFinish } from './storage';

export type MoreAnimalId = 'robin' | 'duck' | 'panda' | 'bear' | 'shiba' | 'turtle';

interface MoreAnimalProps {
  character: MoreAnimalId;
  mode: OwlMode;
  finish: BuddyFinish;
  lookX: number;
  lookY: number;
  hopKey?: number;
  className?: string;
}

/**
 * Six additional transparent-silhouette 2D companions:
 * Robin, Duck (birds), Panda, Bear, Shiba, and Turtle (animals).
 * All reuse the shared blinking/cursor-tracking eyes, desk props, and 12 expressive mode indicators.
 */
export const MoreAnimals2D: React.FC<MoreAnimalProps> = ({
  character,
  mode,
  finish,
  lookX,
  lookY,
  hopKey = 0,
  className = 'w-[92px] h-[88px]',
}) => {
  const p = FINISH_PALETTES[finish];
  const anim = getBuddyAnimClasses(mode);
  const cheekOpacity = mode === 'happy' || mode === 'celebrate' || mode === 'encourage' ? 0.72 : 0.42;

  const renderSpecies = () => {
    if (character === 'robin') {
      const wing = p.wing;
      const chest = p.accent === '#9a3412' ? '#cf6239' : p.accent === '#2b5e40' ? '#c9724d' : '#c95c38';
      return (
        <>
          {/* Perky flicking tail */}
          <g className={anim.tail} style={{ transformOrigin: '92px 92px' }}>
            <path d="M90 88 L120 75 L122 86 L96 101 Z" fill={wing} stroke={p.outline} strokeWidth="2.1" strokeLinejoin="round" />
          </g>

          {/* Thin little robin legs */}
          <g stroke={p.outline} strokeWidth="2.2" strokeLinecap="round">
            <line x1="59" y1="108" x2="57" y2="117" />
            <line x1="52" y1="117" x2="62" y2="117" />
            <line x1="81" y1="108" x2="83" y2="117" />
            <line x1="78" y1="117" x2="88" y2="117" />
          </g>

          {/* Round cheerful body */}
          <path
            d="M70 34 C48 34, 34 52, 34 76 C34 99, 48 112, 70 112 C92 112, 106 99, 106 76 C106 52, 92 34, 70 34 Z"
            fill={wing}
            stroke={p.outline}
            strokeWidth="2.4"
          />

          {/* Warm terracotta robin breast */}
          <path
            d="M70 58 C51 58, 44 74, 46 91 C48 104, 58 110, 70 110 C82 110, 92 104, 94 91 C96 74, 89 58, 70 58 Z"
            fill={chest}
            stroke={p.outline}
            strokeWidth="1.5"
          />
          <ellipse cx="70" cy="96" rx="15" ry="11" fill={p.belly} opacity="0.88" />

          {/* Tiny head crest */}
          <path d="M62 35 Q68 20 75 28 Q80 22 79 36" fill={wing} stroke={p.outline} strokeWidth="2" strokeLinejoin="round" />

          {/* Wings */}
          <g className={anim.leftWing} style={{ transformOrigin: '38px 66px' }}>
            <path d="M40 62 C25 66, 22 86, 31 98 C36 102, 42 93, 41 80 Z" fill={wing} stroke={p.outline} strokeWidth="2.1" />
          </g>
          <g className={anim.rightWing} style={{ transformOrigin: '102px 66px' }}>
            <path d="M100 62 C115 66, 118 86, 109 98 C104 102, 98 93, 99 80 Z" fill={wing} stroke={p.outline} strokeWidth="2.1" />
          </g>

          {/* White eye ring cheek patch */}
          <ellipse cx="56" cy="54" rx="11" ry="10" fill={p.faceDisc} opacity="0.92" />
          <ellipse cx="84" cy="54" rx="11" ry="10" fill={p.faceDisc} opacity="0.92" />

          <ellipse cx="46" cy="64" rx="4.5" ry="2.6" fill={p.cheek} opacity={cheekOpacity} />
          <ellipse cx="94" cy="64" rx="4.5" ry="2.6" fill={p.cheek} opacity={cheekOpacity} />

          <BuddyEyes
            mode={mode}
            lx={56}
            rx={84}
            cy={53}
            r={6.8}
            lidFill={wing}
            blinkFill={p.faceDisc}
            outline={p.outline}
            lookX={lookX}
            lookY={lookY}
          />

          {/* Sharp cheerful beak */}
          <path d="M64 59 L76 59 L70 68 Z" fill={p.beak} stroke={p.outline} strokeWidth="1.9" strokeLinejoin="round" />
        </>
      );
    }

    if (character === 'duck') {
      const feather = finish === 'sage' ? '#dce8c8' : finish === 'cobalt' ? '#eef3fa' : '#f4dfa0';
      const wingFill = finish === 'sage' ? '#b8cfa0' : finish === 'cobalt' ? '#cbd8eb' : '#e5c66f';
      const bill = '#e08926';
      return (
        <>
          {/* Webbed duck feet */}
          <ellipse cx="54" cy="115" rx="12" ry="5" fill={bill} stroke={p.outline} strokeWidth="2" />
          <ellipse cx="86" cy="115" rx="12" ry="5" fill={bill} stroke={p.outline} strokeWidth="2" />

          {/* Plump pear body */}
          <path
            d="M70 46 C45 46, 33 66, 34 89 C35 107, 48 115, 70 115 C92 115, 105 107, 106 89 C107 66, 95 46, 70 46 Z"
            fill={feather}
            stroke={p.outline}
            strokeWidth="2.4"
          />

          {/* Cute duck wings */}
          <g className={anim.leftWing} style={{ transformOrigin: '38px 72px' }}>
            <path d="M39 69 C24 73, 21 92, 30 101 C36 105, 43 96, 42 84 Z" fill={wingFill} stroke={p.outline} strokeWidth="2.1" />
          </g>
          <g className={anim.rightWing} style={{ transformOrigin: '102px 72px' }}>
            <path d="M101 69 C116 73, 119 92, 110 101 C104 105, 97 96, 98 84 Z" fill={wingFill} stroke={p.outline} strokeWidth="2.1" />
          </g>

          {/* Cozy little neckerchief */}
          <path d="M47 71 Q70 79 93 71 L89 79 Q70 86 51 79 Z" fill={p.accent} stroke={p.outline} strokeWidth="1.7" />
          <circle cx="70" cy="78" r="3.4" fill={p.brass} stroke={p.outline} strokeWidth="1.2" />

          {/* Head + fluffy crown tuft */}
          <circle cx="70" cy="48" r="26" fill={feather} stroke={p.outline} strokeWidth="2.4" />
          <path d="M64 24 Q60 12 69 17 Q74 9 77 24" fill={feather} stroke={p.outline} strokeWidth="2" strokeLinejoin="round" />

          <ellipse cx="48" cy="54" rx="5" ry="3" fill={p.cheek} opacity={cheekOpacity} />
          <ellipse cx="92" cy="54" rx="5" ry="3" fill={p.cheek} opacity={cheekOpacity} />

          <BuddyEyes
            mode={mode}
            lx={57}
            rx={83}
            cy={46}
            r={6.8}
            lidFill={feather}
            blinkFill={feather}
            outline={p.outline}
            lookX={lookX}
            lookY={lookY}
          />

          {/* Adorable flat duck bill */}
          <path
            d="M59 54 Q70 49 81 54 Q83 62 70 64 Q57 62 59 54 Z"
            fill={bill}
            stroke={p.outline}
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path d="M61 57 Q70 60 79 57" fill="none" stroke={p.outline} strokeWidth="1.3" strokeLinecap="round" opacity="0.6" />
        </>
      );
    }

    if (character === 'panda') {
      const dark = '#252629';
      const fur = '#f7f5f0';
      return (
        <>
          {/* Cute dark paws */}
          <ellipse cx="52" cy="113" rx="11" ry="6" fill={dark} stroke={p.outline} strokeWidth="2" />
          <ellipse cx="88" cy="113" rx="11" ry="6" fill={dark} stroke={p.outline} strokeWidth="2" />

          {/* Round panda torso */}
          <path
            d="M70 50 C45 50, 34 68, 34 91 C34 108, 47 115, 70 115 C93 115, 106 108, 106 91 C106 68, 95 50, 70 50 Z"
            fill={fur}
            stroke={p.outline}
            strokeWidth="2.4"
          />
          {/* Dark shoulder band */}
          <path d="M38 69 Q70 84 102 69 Q100 58 70 54 Q40 58 38 69 Z" fill={dark} />

          {/* Arms */}
          <g className={anim.leftWing} style={{ transformOrigin: '40px 73px' }}>
            <path d="M40 70 C27 76, 25 93, 34 101 C40 104, 46 95, 44 84 Z" fill={dark} stroke={p.outline} strokeWidth="2.1" />
          </g>
          <g className={anim.rightWing} style={{ transformOrigin: '100px 73px' }}>
            <path d="M100 70 C113 76, 115 93, 106 101 C100 104, 94 95, 96 84 Z" fill={dark} stroke={p.outline} strokeWidth="2.1" />
          </g>

          {/* Little round ears */}
          <circle cx="44" cy="28" r="10.5" fill={dark} stroke={p.outline} strokeWidth="2.2" />
          <circle cx="96" cy="28" r="10.5" fill={dark} stroke={p.outline} strokeWidth="2.2" />

          {/* Chubby white head */}
          <ellipse cx="70" cy="49" rx="33" ry="26" fill={fur} stroke={p.outline} strokeWidth="2.4" />

          {/* Signature panda eye patches */}
          <ellipse cx="55" cy="50" rx="11" ry="9" transform="rotate(-14 55 50)" fill={dark} />
          <ellipse cx="85" cy="50" rx="11" ry="9" transform="rotate(14 85 50)" fill={dark} />

          <ellipse cx="44" cy="60" rx="4.8" ry="2.8" fill={p.cheek} opacity={cheekOpacity} />
          <ellipse cx="96" cy="60" rx="4.8" ry="2.8" fill={p.cheek} opacity={cheekOpacity} />

          <BuddyEyes
            mode={mode}
            lx={56}
            rx={84}
            cy={50}
            r={6.4}
            lidFill={dark}
            blinkFill={dark}
            outline={p.outline}
            lookX={lookX}
            lookY={lookY}
          />

          {/* Tiny collar tie */}
          <path d="M62 73 L70 76 L78 73 L74 79 L66 79 Z" fill={p.accent} stroke={p.outline} strokeWidth="1.3" strokeLinejoin="round" />

          {/* Nose & smile */}
          <ellipse cx="70" cy="58" rx="4.5" ry="3" fill={dark} />
          <path d="M64 64 Q67 67 70 62 Q73 67 76 64" fill="none" stroke={p.outline} strokeWidth="1.7" strokeLinecap="round" />
        </>
      );
    }

    if (character === 'bear') {
      const fur = finish === 'sage' ? '#8c8370' : finish === 'cobalt' ? '#7b8799' : '#9c6e49';
      const muzzle = p.belly;
      return (
        <>
          <ellipse cx="53" cy="113" rx="10.5" ry="6" fill={fur} stroke={p.outline} strokeWidth="2" />
          <ellipse cx="87" cy="113" rx="10.5" ry="6" fill={fur} stroke={p.outline} strokeWidth="2" />

          {/* Round bear body */}
          <path
            d="M70 48 C46 48, 35 66, 35 90 C35 108, 48 115, 70 115 C92 115, 105 108, 105 90 C105 66, 94 48, 70 48 Z"
            fill={fur}
            stroke={p.outline}
            strokeWidth="2.4"
          />
          <ellipse cx="70" cy="92" rx="19" ry="18" fill={muzzle} stroke={p.outline} strokeWidth="1.5" />

          {/* Arms */}
          <g className={anim.leftWing} style={{ transformOrigin: '41px 74px' }}>
            <path d="M41 72 C29 77, 27 93, 35 101 C41 104, 47 95, 45 84 Z" fill={fur} stroke={p.outline} strokeWidth="2.1" />
          </g>
          <g className={anim.rightWing} style={{ transformOrigin: '99px 74px' }}>
            <path d="M99 72 C111 77, 113 93, 105 101 C99 104, 93 95, 95 84 Z" fill={fur} stroke={p.outline} strokeWidth="2.1" />
          </g>

          {/* Tiny bow tie */}
          <g transform="translate(70, 76)">
            <path d="M-11 -5 L0 0 L-11 5 Z M11 -5 L0 0 L11 5 Z" fill={p.accent} stroke={p.outline} strokeWidth="1.5" strokeLinejoin="round" />
            <circle cx="0" cy="0" r="2.8" fill={p.brass} stroke={p.outline} strokeWidth="1.2" />
          </g>

          {/* Round bear ears */}
          <circle cx="44" cy="29" r="10.5" fill={fur} stroke={p.outline} strokeWidth="2.3" />
          <circle cx="44" cy="29" r="5" fill={muzzle} opacity="0.82" />
          <circle cx="96" cy="29" r="10.5" fill={fur} stroke={p.outline} strokeWidth="2.3" />
          <circle cx="96" cy="29" r="5" fill={muzzle} opacity="0.82" />

          {/* Head */}
          <ellipse cx="70" cy="49" rx="31" ry="25" fill={fur} stroke={p.outline} strokeWidth="2.4" />

          {/* Muzzle patch */}
          <ellipse cx="70" cy="58" rx="13" ry="10" fill={muzzle} stroke={p.outline} strokeWidth="1.5" />

          <ellipse cx="46" cy="56" rx="4.8" ry="2.8" fill={p.cheek} opacity={cheekOpacity} />
          <ellipse cx="94" cy="56" rx="4.8" ry="2.8" fill={p.cheek} opacity={cheekOpacity} />

          <BuddyEyes
            mode={mode}
            lx={56}
            rx={84}
            cy={46}
            r={6.6}
            lidFill={fur}
            blinkFill={fur}
            outline={p.outline}
            lookX={lookX}
            lookY={lookY}
          />

          <ellipse cx="70" cy="55" rx="4.5" ry="3.2" fill="#2c221b" />
          <path d="M64 61 Q67 65 70 59 Q73 65 76 61" fill="none" stroke={p.outline} strokeWidth="1.8" strokeLinecap="round" />
        </>
      );
    }

    if (character === 'shiba') {
      const coat = finish === 'sage' ? '#b8a074' : finish === 'cobalt' ? '#b88f5a' : '#d79a4c';
      const cream = '#fbf4e6';
      return (
        <>
          {/* Curled wagging Shiba tail */}
          <g className={anim.tail} style={{ transformOrigin: '92px 100px' }}>
            <path
              d="M92 100 C115 98, 120 78, 108 70 C98 65, 96 80, 103 82 C107 84, 105 93, 92 94"
              fill={coat}
              stroke={p.outline}
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>

          <ellipse cx="53" cy="113" rx="10" ry="5.5" fill={cream} stroke={p.outline} strokeWidth="2" />
          <ellipse cx="87" cy="113" rx="10" ry="5.5" fill={cream} stroke={p.outline} strokeWidth="2" />

          {/* Body */}
          <path
            d="M70 49 C47 49, 36 67, 36 91 C36 108, 48 115, 70 115 C92 115, 104 108, 104 91 C104 67, 93 49, 70 49 Z"
            fill={coat}
            stroke={p.outline}
            strokeWidth="2.4"
          />
          <ellipse cx="70" cy="94" rx="18" ry="18" fill={cream} stroke={p.outline} strokeWidth="1.4" />

          {/* Arms */}
          <g className={anim.leftWing} style={{ transformOrigin: '42px 76px' }}>
            <path d="M42 74 C30 79, 28 94, 36 101 C41 104, 47 96, 45 86 Z" fill={coat} stroke={p.outline} strokeWidth="2.1" />
          </g>
          <g className={anim.rightWing} style={{ transformOrigin: '98px 76px' }}>
            <path d="M98 74 C110 79, 112 94, 104 101 C99 104, 93 96, 95 86 Z" fill={coat} stroke={p.outline} strokeWidth="2.1" />
          </g>

          {/* Bandana collar */}
          <path d="M47 71 Q70 80 93 71 L87 82 L70 88 L53 82 Z" fill={p.accent} stroke={p.outline} strokeWidth="1.7" strokeLinejoin="round" />

          {/* Perky Shiba ears */}
          <g className={mode === 'idle' || mode === 'tip' ? 'buddy-anim-ear' : ''} style={{ transformOrigin: '45px 34px' }}>
            <path d="M40 39 L33 17 L57 29 Z" fill={coat} stroke={p.outline} strokeWidth="2.3" strokeLinejoin="round" />
            <path d="M42 33 L38 23 L51 29 Z" fill={cream} opacity="0.88" />
          </g>
          <path d="M100 39 L107 17 L83 29 Z" fill={coat} stroke={p.outline} strokeWidth="2.3" strokeLinejoin="round" />
          <path d="M98 33 L102 23 L89 29 Z" fill={cream} opacity="0.88" />

          {/* Fluffy cheeked head */}
          <ellipse cx="70" cy="49" rx="33" ry="26" fill={coat} stroke={p.outline} strokeWidth="2.4" />
          <path
            d="M40 54 C46 47, 56 49, 70 57 C84 49, 94 47, 100 54 C99 68, 86 75, 70 75 C54 75, 41 68, 40 54 Z"
            fill={cream}
          />
          {/* Signature cream eyebrow dots */}
          <ellipse cx="56" cy="37" rx="4" ry="2.6" fill={cream} />
          <ellipse cx="84" cy="37" rx="4" ry="2.6" fill={cream} />

          <ellipse cx="46" cy="59" rx="5" ry="2.8" fill={p.cheek} opacity={cheekOpacity} />
          <ellipse cx="94" cy="59" rx="5" ry="2.8" fill={p.cheek} opacity={cheekOpacity} />

          <BuddyEyes
            mode={mode}
            lx={56}
            rx={84}
            cy={49}
            r={6.9}
            lidFill={coat}
            blinkFill={cream}
            outline={p.outline}
            lookX={lookX}
            lookY={lookY}
          />

          <ellipse cx="70" cy="59" rx="4.5" ry="3.2" fill="#231c17" />
          <path d="M64 65 Q67 68 70 63 Q73 68 76 65" fill="none" stroke={p.outline} strokeWidth="1.8" strokeLinecap="round" />
        </>
      );
    }

    // Turtle!
    const skin = finish === 'cobalt' ? '#7ea39a' : '#85ab79';
    const shell = finish === 'cobalt' ? '#3d5885' : finish === 'sage' ? '#4a6b48' : '#785a3d';
    const shellTrim = p.brass;
    return (
      <>
        {/* Cute rounded dome shell behind body */}
        <path
          d="M28 96 C28 56, 48 40, 70 40 C92 40, 112 56, 112 96 Z"
          fill={shell}
          stroke={p.outline}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        {/* Decorative hexagonal shell pattern */}
        <path
          d="M52 54 L70 48 L88 54 L90 72 L70 80 L50 72 Z M50 72 L36 78 M90 72 L104 78"
          fill="none"
          stroke={shellTrim}
          strokeWidth="2"
          strokeLinejoin="round"
          opacity="0.72"
        />
        {/* Shell rim */}
        <path d="M26 96 Q70 105 114 96 L112 103 Q70 112 28 103 Z" fill={shellTrim} stroke={p.outline} strokeWidth="2" strokeLinejoin="round" />

        {/* Little legs */}
        <ellipse cx="48" cy="111" rx="10" ry="6" fill={skin} stroke={p.outline} strokeWidth="2" />
        <ellipse cx="92" cy="111" rx="10" ry="6" fill={skin} stroke={p.outline} strokeWidth="2" />

        {/* Front flippers */}
        <g className={anim.leftWing} style={{ transformOrigin: '42px 86px' }}>
          <path d="M44 84 C29 88, 25 100, 34 106 C41 109, 47 101, 45 92 Z" fill={skin} stroke={p.outline} strokeWidth="2.1" />
        </g>
        <g className={anim.rightWing} style={{ transformOrigin: '98px 86px' }}>
          <path d="M96 84 C111 88, 115 100, 106 106 C99 109, 93 101, 95 92 Z" fill={skin} stroke={p.outline} strokeWidth="2.1" />
        </g>

        {/* Cream belly peeking forward */}
        <ellipse cx="70" cy="96" rx="19" ry="12" fill={p.belly} stroke={p.outline} strokeWidth="1.5" />

        {/* Friendly wise turtle head */}
        <ellipse cx="70" cy="54" rx="28" ry="23" fill={skin} stroke={p.outline} strokeWidth="2.4" />

        <ellipse cx="48" cy="60" rx="4.8" ry="2.8" fill={p.cheek} opacity={cheekOpacity} />
        <ellipse cx="92" cy="60" rx="4.8" ry="2.8" fill={p.cheek} opacity={cheekOpacity} />

        <BuddyEyes
          mode={mode}
          lx={57}
          rx={83}
          cy={52}
          r={6.7}
          lidFill={skin}
          blinkFill={skin}
          outline={p.outline}
          lookX={lookX}
          lookY={lookY}
          showGlasses
          brass={p.brass}
        />

        <path d="M62 64 Q70 69 78 64" fill="none" stroke={p.outline} strokeWidth="2" strokeLinecap="round" />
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
