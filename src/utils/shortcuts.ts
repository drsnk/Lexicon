import type { ShortcutActionId } from '../db/schema';

export type ShortcutTier = 'basics' | 'advanced';
export type ShortcutGroup =
  | 'Navigation'
  | 'Panels'
  | 'Review'
  | 'Reader Tools'
  | 'Study & Quick Actions';

export interface ShortcutActionMeta {
  id: ShortcutActionId;
  label: string;
  tier: ShortcutTier;
  group: ShortcutGroup;
}

export interface MouseShortcutMeta {
  id: string;
  gesture: string;
  action: string;
  tier: ShortcutTier;
  group: 'Reader' | 'Tabs & Library' | 'Cards & Occlusion';
}

export const SHORTCUT_ACTION_META: ShortcutActionMeta[] = [
  // BASICS
  { id: 'prevPage', label: 'Previous Page', tier: 'basics', group: 'Navigation' },
  { id: 'nextPage', label: 'Next Page', tier: 'basics', group: 'Navigation' },
  { id: 'zoomIn', label: 'Zoom In', tier: 'basics', group: 'Navigation' },
  { id: 'zoomOut', label: 'Zoom Out', tier: 'basics', group: 'Navigation' },
  { id: 'toggleFitWidth', label: 'Fit to Width', tier: 'basics', group: 'Navigation' },
  { id: 'toggleReaderMode', label: 'Continuous / Single Flow', tier: 'basics', group: 'Navigation' },

  { id: 'toggleLeftPane', label: 'Toggle Flashcards Panel', tier: 'basics', group: 'Panels' },
  { id: 'toggleRightPane', label: 'Toggle Study Drawer', tier: 'basics', group: 'Panels' },
  { id: 'openLibrary', label: 'Toggle Library View', tier: 'basics', group: 'Panels' },
  { id: 'openSearch', label: 'Search Documents', tier: 'basics', group: 'Panels' },
  { id: 'openSettings', label: 'Open Settings', tier: 'basics', group: 'Panels' },

  { id: 'revealCard', label: 'Show Card Answer', tier: 'basics', group: 'Review' },
  { id: 'rateAgain', label: 'Rate Again (1)', tier: 'basics', group: 'Review' },
  { id: 'rateHard', label: 'Rate Hard (2)', tier: 'basics', group: 'Review' },
  { id: 'rateGood', label: 'Rate Good (3)', tier: 'basics', group: 'Review' },
  { id: 'rateEasy', label: 'Rate Easy (4)', tier: 'basics', group: 'Review' },

  // ADVANCED
  { id: 'openCommandPalette', label: 'Command Palette', tier: 'advanced', group: 'Study & Quick Actions' },
  { id: 'openStudyMode', label: 'Open Study Mode', tier: 'advanced', group: 'Study & Quick Actions' },
  { id: 'newCard', label: 'New Flashcard (Create Tab)', tier: 'advanced', group: 'Study & Quick Actions' },
  { id: 'openTagManager', label: 'Manage Tags Modal', tier: 'advanced', group: 'Study & Quick Actions' },

  { id: 'toggleAnnotate', label: 'Toggle Annotate / Select', tier: 'advanced', group: 'Reader Tools' },
  { id: 'toggleDial', label: 'Open / Close Mode Dial', tier: 'advanced', group: 'Reader Tools' },
  { id: 'toggleCrop', label: 'Toggle Page Crop Bar', tier: 'advanced', group: 'Reader Tools' },
];

export const MOUSE_SHORTCUT_META: MouseShortcutMeta[] = [
  // BASICS
  { id: 'm-scroll', gesture: 'Scroll / Trackpad', action: 'Pan PDF pages smoothly', tier: 'basics', group: 'Reader' },
  { id: 'm-drag-select', gesture: 'Click & Drag Text', action: 'Highlight, quote, or send to Card', tier: 'basics', group: 'Reader' },
  { id: 'm-click-tab', gesture: 'Click Tab', action: 'Switch PDF (closes Library view)', tier: 'basics', group: 'Tabs & Library' },
  { id: 'm-drop-pdf', gesture: 'Drag & Drop PDF', action: 'Import directly into Library', tier: 'basics', group: 'Tabs & Library' },
  { id: 'm-drop-img', gesture: 'Drag & Drop Image', action: 'Attach/replace Front or Back card image', tier: 'basics', group: 'Cards & Occlusion' },
  { id: 'm-paste-img', gesture: 'Ctrl/Cmd + V Image', action: 'Paste screenshot into focused card side', tier: 'basics', group: 'Cards & Occlusion' },

  // ADVANCED
  { id: 'm-ctrl-wheel', gesture: 'Ctrl/Cmd + Wheel', action: 'Zoom PDF in or out around cursor', tier: 'advanced', group: 'Reader' },
  { id: 'm-edge-swipe', gesture: 'Edge Swipe Left / Right', action: 'Open Flashcards or Study Drawer', tier: 'advanced', group: 'Reader' },
  { id: 'm-drag-box', gesture: 'Drag Box (Snip / OCR)', action: 'Capture figure, occlusion, or OCR text', tier: 'advanced', group: 'Reader' },
  { id: 'm-mid-tab', gesture: 'Middle-Click Tab', action: 'Close PDF tab immediately', tier: 'advanced', group: 'Tabs & Library' },
  { id: 'm-toc-chevron', gesture: 'Click Outline Chevron', action: 'Expand / collapse chapter sub-hierarchy', tier: 'advanced', group: 'Tabs & Library' },
  { id: 'm-occ-mask', gesture: 'Drag on Occlusion Image', action: 'Draw a new hidden mask rectangle', tier: 'advanced', group: 'Cards & Occlusion' },
  { id: 'm-cloze-tap', gesture: 'Click Word in Cloze Preview', action: 'Hide or unhide word as {{c1::...}}', tier: 'advanced', group: 'Cards & Occlusion' },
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
