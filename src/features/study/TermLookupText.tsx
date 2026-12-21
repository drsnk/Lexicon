import React, { useMemo } from 'react';
import { lookupMedicalTerm, type MedicalLookupResult } from '../../utils/medicalLookup';

interface TermLookupTextProps {
  text: string;
  className?: string;
  onLookupTerm: (result: MedicalLookupResult, rawWord: string) => void;
}

/**
 * Clickable medical text snippet for Flashcard Review:
 * tapping any word performs an instant zero-network lookup against the local dictionary.
 */
export const TermLookupText: React.FC<TermLookupTextProps> = ({
  text,
  className,
  onLookupTerm,
}) => {
  const tokens = useMemo(() => text.split(/(\s+)/), [text]);

  return (
    <span className={className}>
      {tokens.map((tok, idx) => {
        if (!tok.trim()) {
          return <React.Fragment key={idx}>{tok}</React.Fragment>;
        }
        const cleaned = tok.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '');
        if (cleaned.length < 3) {
          return <React.Fragment key={idx}>{tok}</React.Fragment>;
        }
        return (
          <button
            key={idx}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              const hit = lookupMedicalTerm(cleaned);
              if (hit) {
                onLookupTerm(hit, cleaned);
              }
            }}
            className="inline p-0 m-0 bg-transparent border-0 text-inherit font-inherit leading-inherit text-left hover:underline hover:decoration-metro-accent/70 cursor-pointer"
          >
            {tok}
          </button>
        );
      })}
    </span>
  );
};
