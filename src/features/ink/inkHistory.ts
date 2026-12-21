import type { InkStrokeRecord } from '../../db/schema';

export type InkHistoryEntry =
  | { kind: 'add'; stroke: InkStrokeRecord }
  | { kind: 'delete'; stroke: InkStrokeRecord };

export interface InkHistoryState {
  undoStack: InkHistoryEntry[];
  redoStack: InkHistoryEntry[];
}

const MAX_HISTORY = 80;

export function createInkHistory(): InkHistoryState {
  return { undoStack: [], redoStack: [] };
}

export function pushInkHistory(
  state: InkHistoryState,
  entry: InkHistoryEntry
): InkHistoryState {
  const undoStack = [...state.undoStack.slice(-(MAX_HISTORY - 1)), entry];
  return { undoStack, redoStack: [] };
}

export function popInkUndo(state: InkHistoryState): {
  nextState: InkHistoryState;
  entry: InkHistoryEntry | null;
} {
  if (state.undoStack.length === 0) return { nextState: state, entry: null };
  const entry = state.undoStack[state.undoStack.length - 1];
  return {
    entry,
    nextState: {
      undoStack: state.undoStack.slice(0, -1),
      redoStack: [...state.redoStack.slice(-(MAX_HISTORY - 1)), entry],
    },
  };
}

export function popInkRedo(state: InkHistoryState): {
  nextState: InkHistoryState;
  entry: InkHistoryEntry | null;
} {
  if (state.redoStack.length === 0) return { nextState: state, entry: null };
  const entry = state.redoStack[state.redoStack.length - 1];
  return {
    entry,
    nextState: {
      undoStack: [...state.undoStack.slice(-(MAX_HISTORY - 1)), entry],
      redoStack: state.redoStack.slice(0, -1),
    },
  };
}
