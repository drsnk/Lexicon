export interface JumpHistoryEntry {
  docId: string;
  page: number;
}

export interface JumpHistoryState {
  entries: JumpHistoryEntry[];
  index: number;
}

const MAX_ENTRIES = 60;

export function createJumpHistory(): JumpHistoryState {
  return { entries: [], index: -1 };
}

export function pushJumpEntry(
  state: JumpHistoryState,
  entry: JumpHistoryEntry
): JumpHistoryState {
  const current = state.entries[state.index];
  if (current && current.docId === entry.docId && current.page === entry.page) {
    return state;
  }
  const truncated = state.entries.slice(0, state.index + 1);
  const next = [...truncated, entry].slice(-MAX_ENTRIES);
  return { entries: next, index: next.length - 1 };
}

export function stepJumpHistory(
  state: JumpHistoryState,
  delta: -1 | 1
): { nextState: JumpHistoryState; entry: JumpHistoryEntry | null } {
  const targetIdx = state.index + delta;
  if (targetIdx < 0 || targetIdx >= state.entries.length) {
    return { nextState: state, entry: null };
  }
  return {
    nextState: { ...state, index: targetIdx },
    entry: state.entries[targetIdx],
  };
}
