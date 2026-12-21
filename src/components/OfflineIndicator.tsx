import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export const OfflineIndicator: React.FC = () => {
  const [offline, setOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    const onOffline = () => setOffline(true);
    const onOnline = () => setOffline(false);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-ui-id="offline-indicator"
      className="fixed bottom-3 right-3 z-50 h-7 px-2.5 border border-metro-border bg-metro-surface text-metro-ink rounded-[2px] shadow-sm flex items-center gap-1.5 text-[11px] font-mono pointer-events-none"
    >
      <WifiOff className="w-3.5 h-3.5 text-metro-muted shrink-0" />
      <span>Offline</span>
    </div>
  );
};
