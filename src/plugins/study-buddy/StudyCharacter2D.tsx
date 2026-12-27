import React from 'react';
import { ExtraCharacter2D } from './ExtraCharacters2D';
import { MoreAnimals2D } from './MoreAnimals2D';
import { OwlCharacter2D, type OwlMode } from './OwlCharacter2D';
import type { BuddyCharacter, BuddyFinish } from './storage';

export type { OwlMode as BuddyMode };

interface StudyCharacter2DProps {
  character: BuddyCharacter;
  mode: OwlMode;
  finish: BuddyFinish;
  lookX: number;
  lookY: number;
  hopKey?: number;
  className?: string;
}

/**
 * Unified 2D companion dispatcher supporting all 12 illustrated birds and animals.
 */
export const StudyCharacter2D: React.FC<StudyCharacter2DProps> = ({
  character,
  mode,
  finish,
  lookX,
  lookY,
  hopKey = 0,
  className = 'w-[92px] h-[88px]',
}) => {
  if (character === 'owl') {
    return (
      <OwlCharacter2D
        mode={mode}
        finish={finish}
        lookX={lookX}
        lookY={lookY}
        hopKey={hopKey}
        className={className}
      />
    );
  }

  if (
    character === 'robin' ||
    character === 'duck' ||
    character === 'panda' ||
    character === 'bear' ||
    character === 'shiba' ||
    character === 'turtle'
  ) {
    return (
      <MoreAnimals2D
        character={character}
        mode={mode}
        finish={finish}
        lookX={lookX}
        lookY={lookY}
        hopKey={hopKey}
        className={className}
      />
    );
  }

  return (
    <ExtraCharacter2D
      character={character}
      mode={mode}
      finish={finish}
      lookX={lookX}
      lookY={lookY}
      hopKey={hopKey}
      className={className}
    />
  );
};
