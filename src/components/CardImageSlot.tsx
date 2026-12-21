import React, { useRef, useState } from 'react';
import {
  ClipboardPaste,
  FlipHorizontal2,
  Image as ImageIcon,
  Loader2,
  Scissors,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  extractImageFileFromDataTransfer,
  readImageFileAsDataUrl,
  readImageFromClipboard,
} from '../utils/imageInput';

interface CardImageSlotProps {
  imageDataUrl?: string;
  onChangeImage: (dataUrl: string | undefined) => void;
  onRequestSnip?: () => void;
  imageSide?: 'front' | 'back';
  onToggleSide?: () => void;
  label?: string;
  compact?: boolean;
  dropzone?: boolean;
  previewMaxHeightClass?: string;
}

/**
 * Unified image attachment control for all flashcard types.
 * Supports PDF snip, 1-click clipboard paste, file upload, and drag-and-drop
 * (including dropping a new image onto an existing preview to replace it).
 */
export const CardImageSlot: React.FC<CardImageSlotProps> = ({
  imageDataUrl,
  onChangeImage,
  onRequestSnip,
  imageSide,
  onToggleSide,
  label = 'Image',
  compact = false,
  dropzone = false,
  previewMaxHeightClass = 'max-h-32',
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState<string | null>(null);

  const showHint = (msg: string) => {
    setHint(msg);
    window.setTimeout(() => setHint((cur) => (cur === msg ? null : cur)), 2000);
  };

  const ingestBlob = async (blob: Blob) => {
    setBusy(true);
    try {
      const url = await readImageFileAsDataUrl(blob);
      onChangeImage(url);
    } catch {
      showHint('Invalid image');
    } finally {
      setBusy(false);
    }
  };

  const handlePasteClick = async () => {
    setBusy(true);
    const blob = await readImageFromClipboard();
    if (!blob) {
      setBusy(false);
      showHint('No image in clipboard — try Ctrl/Cmd+V');
      return;
    }
    try {
      const url = await readImageFileAsDataUrl(blob);
      onChangeImage(url);
    } catch {
      showHint('Could not read clipboard image');
    } finally {
      setBusy(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await ingestBlob(file);
  };

  const handleDragOver = (e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    e.stopPropagation();
    if (!dragging) setDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget === e.target) setDragging(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    const file = extractImageFileFromDataTransfer(e.dataTransfer);
    if (!file) {
      showHint('Drop an image file');
      return;
    }
    await ingestBlob(file);
  };

  const hiddenInput = (
    <input
      ref={inputRef}
      type="file"
      accept="image/*"
      onChange={handleFileChange}
      className="hidden"
    />
  );

  // FILLED STATE: preview + quick actions
  if (imageDataUrl) {
    return (
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`border rounded-[2px] p-2 space-y-1.5 transition-colors ${
          dragging
            ? 'border-metro-accent bg-metro-accent-soft/50'
            : 'border-metro-border bg-metro-surface'
        }`}
      >
        {hiddenInput}
        <img
          src={imageDataUrl}
          alt={label}
          className={`${previewMaxHeightClass} w-auto mx-auto border border-metro-border bg-white rounded-[1px]`}
        />
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1">
            {onToggleSide && imageSide && (
              <button
                type="button"
                onClick={onToggleSide}
                title={`Image on ${imageSide === 'front' ? 'Front' : 'Back'} — click to flip`}
                className="h-6 px-2 border border-metro-border bg-metro-bg text-metro-ink text-[10px] font-mono font-bold rounded-[2px] flex items-center gap-1 cursor-pointer hover:border-metro-accent"
              >
                <FlipHorizontal2 className="w-3 h-3 text-metro-accent" />
                <span>{imageSide === 'front' ? 'F' : 'B'}</span>
              </button>
            )}
            {hint && <span className="text-[10px] text-metro-accent truncate">{hint}</span>}
          </div>

          <div className="flex items-center gap-0.5 shrink-0">
            {onRequestSnip && (
              <button
                type="button"
                onClick={onRequestSnip}
                title="Replace with PDF snip"
                aria-label="Replace with PDF snip"
                className="h-6 w-6 flex items-center justify-center text-metro-accent hover:bg-metro-bg rounded-[2px] cursor-pointer"
              >
                <Scissors className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={handlePasteClick}
              disabled={busy}
              title="Replace from clipboard"
              aria-label="Replace image from clipboard"
              className="h-6 w-6 flex items-center justify-center text-metro-muted hover:text-metro-ink hover:bg-metro-bg rounded-[2px] cursor-pointer disabled:opacity-40"
            >
              {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <ClipboardPaste className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={busy}
              title="Replace from file"
              aria-label="Replace image from file"
              className="h-6 w-6 flex items-center justify-center text-metro-muted hover:text-metro-ink hover:bg-metro-bg rounded-[2px] cursor-pointer disabled:opacity-40"
            >
              <Upload className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onChangeImage(undefined)}
              title="Remove image"
              aria-label={`Remove ${label}`}
              className="h-6 w-6 flex items-center justify-center text-metro-muted hover:text-metro-danger hover:bg-metro-bg rounded-[2px] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // EMPTY STATE: Spacious dropzone (for Image & Image Occlusion cards)
  if (dropzone) {
    return (
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`border border-dashed rounded-[2px] py-5 px-3 flex flex-col items-center gap-2.5 text-center transition-colors ${
          dragging
            ? 'border-metro-accent bg-metro-accent-soft/60 text-metro-accent'
            : 'border-metro-border bg-metro-surface text-metro-muted'
        }`}
      >
        {hiddenInput}
        <ImageIcon className={`w-5 h-5 ${dragging ? 'opacity-100' : 'opacity-45'}`} />
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {onRequestSnip && (
            <button
              type="button"
              onClick={onRequestSnip}
              className="h-7 px-2.5 bg-metro-accent text-metro-accent-ink rounded-[2px] flex items-center gap-1 text-[11px] font-semibold cursor-pointer"
            >
              <Scissors className="w-3.5 h-3.5" />
              <span>Snip PDF</span>
            </button>
          )}
          <button
            type="button"
            onClick={handlePasteClick}
            disabled={busy}
            className="h-7 px-2.5 border border-metro-border bg-metro-bg text-metro-ink hover:border-metro-accent rounded-[2px] flex items-center gap-1 text-[11px] font-medium cursor-pointer disabled:opacity-40"
          >
            {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <ClipboardPaste className="w-3.5 h-3.5" />}
            <span>Paste</span>
          </button>
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
            className="h-7 px-2.5 border border-metro-border bg-metro-bg text-metro-ink hover:border-metro-accent rounded-[2px] flex items-center gap-1 text-[11px] font-medium cursor-pointer disabled:opacity-40"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload</span>
          </button>
        </div>
        <div className="text-[10px] font-mono">
          {hint ? (
            <span className="text-metro-accent">{hint}</span>
          ) : dragging ? (
            'Release to attach'
          ) : (
            'Drop image or press Ctrl/Cmd+V'
          )}
        </div>
      </div>
    );
  }

  // EMPTY STATE: Compact inline action strip (for Front, Back, and Cloze)
  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={`flex items-center justify-between gap-2 px-2 ${
        compact ? 'h-7' : 'h-8'
      } border rounded-[2px] transition-colors ${
        dragging
          ? 'border-dashed border-metro-accent bg-metro-accent-soft/60 text-metro-accent'
          : 'border-metro-border/70 bg-metro-surface/70 text-metro-muted'
      }`}
    >
      {hiddenInput}
      <span className="text-[10.5px] font-mono truncate flex items-center gap-1">
        <ImageIcon className="w-3 h-3 shrink-0" />
        <span className="truncate">{hint ?? (dragging ? 'Drop image' : label)}</span>
      </span>
      <div className="flex items-center gap-0.5 shrink-0">
        {onRequestSnip && (
          <button
            type="button"
            onClick={onRequestSnip}
            title={`Snip PDF to ${label}`}
            aria-label={`Snip PDF to ${label}`}
            className="h-5 px-1.5 text-[10px] font-medium text-metro-accent hover:bg-metro-bg rounded-[2px] inline-flex items-center gap-0.5 cursor-pointer"
          >
            <Scissors className="w-3 h-3" />
          </button>
        )}
        <button
          type="button"
          onClick={handlePasteClick}
          disabled={busy}
          title={`Paste image to ${label}`}
          aria-label={`Paste image to ${label}`}
          className="h-5 px-1.5 text-[10px] font-medium text-metro-ink hover:bg-metro-bg rounded-[2px] inline-flex items-center gap-0.5 cursor-pointer disabled:opacity-40"
        >
          {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <ClipboardPaste className="w-3 h-3" />}
        </button>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          title={`Upload image to ${label}`}
          aria-label={`Upload image to ${label}`}
          className="h-5 px-1.5 text-[10px] font-medium text-metro-ink hover:bg-metro-bg rounded-[2px] inline-flex items-center gap-0.5 cursor-pointer disabled:opacity-40"
        >
          <Upload className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};
