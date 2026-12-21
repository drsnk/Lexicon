import React, { useEffect, useRef, useState } from 'react';
import { FileText } from 'lucide-react';
import { generatePdfThumbnail, getCachedPdfThumbnail } from './pdfThumbnail';

interface PdfCoverThumbProps {
  docId: string;
  alt: string;
  className?: string;
}

/**
 * Lazy IntersectionObserver-backed first-page PDF cover thumbnail for Library Grid view.
 */
export const PdfCoverThumb: React.FC<PdfCoverThumbProps> = ({
  docId,
  alt,
  className = 'w-10 h-14',
}) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const [src, setSrc] = useState<string | null>(() => getCachedPdfThumbnail(docId));

  useEffect(() => {
    setSrc(getCachedPdfThumbnail(docId));
    if (getCachedPdfThumbnail(docId)) return;
    const el = hostRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    let cancelled = false;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        void generatePdfThumbnail(docId).then((url) => {
          if (!cancelled && url) setSrc(url);
        });
      },
      { rootMargin: '80px' }
    );
    io.observe(el);
    return () => {
      cancelled = true;
      io.disconnect();
    };
  }, [docId]);

  return (
    <div
      ref={hostRef}
      className={`${className} shrink-0 border border-metro-border bg-white overflow-hidden rounded-[2px] flex items-center justify-center`}
    >
      {src ? (
        <img src={src} alt={alt} className="w-full h-full object-cover object-top" />
      ) : (
        <FileText className="w-4 h-4 text-metro-muted/50" />
      )}
    </div>
  );
};
