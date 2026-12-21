import React, { useState } from 'react';
import { Download, Share, PlusSquare, Check } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstalled, isIOS, canPromptInstall, installApp } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return (
      <div className="flex items-center gap-1.5 text-[11px] font-medium text-metro-muted">
        <Check className="w-3.5 h-3.5 text-metro-accent shrink-0" />
        <span>Installed for offline use</span>
      </div>
    );
  }

  if (!canPromptInstall && !isIOS) {
    return null;
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        data-ui-id="btn-pwa-install"
        onClick={() => {
          if (canPromptInstall) {
            void installApp();
          } else if (isIOS) {
            setShowIOSGuide((v) => !v);
          }
        }}
        className="w-full h-9 px-3 border border-metro-accent bg-metro-accent-soft text-metro-ink hover:bg-metro-accent hover:text-metro-accent-ink rounded-[2px] flex items-center justify-center gap-2 text-xs font-semibold cursor-pointer transition-colors"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>Install Lexicon</span>
      </button>

      {isIOS && showIOSGuide && (
        <div className="p-2.5 border border-metro-border bg-metro-surface rounded-[2px] text-[11px] text-metro-ink space-y-1.5">
          <div className="flex items-center gap-2">
            <Share className="w-3.5 h-3.5 text-metro-accent shrink-0" />
            <span>
              1. Tap <strong>Share</strong> in Safari.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <PlusSquare className="w-3.5 h-3.5 text-metro-accent shrink-0" />
            <span>
              2. Select <strong>Add to Home Screen</strong>.
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
