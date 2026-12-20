import type { ShortcutActionId } from '../db/schema';

export interface ShortcutActionMeta {
  id: ShortcutActionId;
  label: string;
  group: 'Navigation' | 'Reader & Tools' | 'Panels';
}

export const SHORTCUT_ACTION_META: ShortcutActionMeta[] = [
  { id: 'prevPage', label: 'Previous Page', group: 'Navigation' },
  { id: 'nextPage', label: 'Next Page', group: 'Navigation' },
  { id: 'zoomIn', label: 'Zoom In', group: 'Navigation' },
  { id: 'zoomOut', label: 'Zoom Out', group: 'Navigation' },
  { id: 'toggleAnnotate', label: 'Toggle Annotate / Select', group: 'Reader & Tools' },
  { id: 'toggleDial', label: 'Open / Close Mode Dial', group: 'Reader & Tools' },
  { id: 'toggleReaderMode', label: 'Switch Continuous / Single Flow', group: 'Reader & Tools' },
  { id: 'toggleFitWidth', label: 'Toggle Fit to Width', group: 'Reader & Tools' },
  { id: 'toggleCrop', label: 'Toggle Page Crop Bar', group: 'Reader & Tools' },
  { id: 'toggleLeftPane', label: 'Toggle Flashcards Panel', group: 'Panels' },
  { id: 'toggleRightPane', label: 'Toggle Study Companion', group: 'Panels' },
  { id: 'openLibrary', label: 'Open PDF Library', group: 'Panels' },
  { id: 'openSettings', label: 'Open Workspace Settings', group: 'Panels' },
];

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

function normalizeKey(key: string): string {
  const lower = key.toLowerCase();
  if (lower === ' ') return 'space';
  if (lower === '+') return '=';
  return lower;
}

export function eventToShortcutString(e: KeyboardEvent): string | null {
  const rawKey = e.key;
  if (
    rawKey === 'Control' ||
    rawKey === 'Shift' ||
    rawKey === 'Alt' ||
    rawKey === 'Meta'
  ) {
    return null;
  }

  const key = normalizeKey(rawKey);
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('mod');
  if (e.altKey) parts.push('alt');
  if (e.shiftKey && rawKey.length > 1) parts.push('shift');
  parts.push(key);
  return parts.join('+');
}

export function matchesShortcut(e: KeyboardEvent, binding: string): boolean {
  const clean = binding.trim().toLowerCase();
  if (!clean) return false;
  const parts = clean.split('+');
  const expectedKey = parts[parts.length - 1];
  const needMod = parts.includes('mod');
  const needAlt = parts.includes('alt');
  const needShift = parts.includes('shift');

  const hasMod = e.ctrlKey || e.metaKey;
  if (hasMod !== needMod) return false;
  if (e.altKey !== needAlt) return false;
  // For printable characters (e.g. '?', '+', '['), shift may be implicit on some layouts
  if (needShift && !e.shiftKey) return false;
  if (!needShift && expectedKey.length > 1 && e.shiftKey) return false;

  const actualKey = normalizeKey(e.key);
  if (actualKey === expectedKey) return true;
  // Allow '=' shortcut to also match '+' without shift mismatch
  if (expectedKey === '=' && e.key === '+') return true;
  return false;
}

export function formatShortcutBinding(binding: string): string {
  const clean = binding.trim().toLowerCase();
  if (!clean) return 'Unset';
  const isMac =
    typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform || '');
  return clean
    .split('+')
    .map((part) => {
      switch (part) {
        case 'mod':
          return isMac ? '⌘' : 'Ctrl';
        case 'alt':
          return isMac ? '⌥' : 'Alt';
        case 'shift':
          return 'Shift';
        case 'arrowleft':
          return '←';
        case 'arrowright':
          return '→';
        case 'arrowup':
          return '↑';
        case 'arrowdown':
          return '↓';
        case 'space':
          return 'Space';
        case 'escape':
          return 'Esc';
        case 'pageup':
          return 'PgUp';
        case 'pagedown':
          return 'PgDn';
        default:
          return part.length === 1 ? part.toUpperCase() : part[0].toUpperCase() + part.slice(1);
      }
    })
    .join(' + ');
}
