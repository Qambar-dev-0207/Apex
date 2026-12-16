type Listener = () => void;

export interface ShotSyncState {
  activeEvidenceIdx: number;
  evidenceManualIdx: number | null;
  shot06RowIdx: number;
  shot06Restored: boolean;
}

const state: ShotSyncState = {
  activeEvidenceIdx: 0,
  evidenceManualIdx: null,
  shot06RowIdx: 0,
  shot06Restored: false,
};

const listeners = new Set<Listener>();

export function getShotSyncState(): ShotSyncState {
  return state;
}

export function subscribeShotSync(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function updateShotSync(patch: Partial<ShotSyncState>): void {
  let changed = false;
  if (patch.activeEvidenceIdx !== undefined && patch.activeEvidenceIdx !== state.activeEvidenceIdx) {
    state.activeEvidenceIdx = patch.activeEvidenceIdx;
    changed = true;
  }
  if (patch.evidenceManualIdx !== undefined && patch.evidenceManualIdx !== state.evidenceManualIdx) {
    state.evidenceManualIdx = patch.evidenceManualIdx;
    changed = true;
  }
  if (patch.shot06RowIdx !== undefined && patch.shot06RowIdx !== state.shot06RowIdx) {
    state.shot06RowIdx = patch.shot06RowIdx;
    changed = true;
  }
  if (patch.shot06Restored !== undefined && patch.shot06Restored !== state.shot06Restored) {
    state.shot06Restored = patch.shot06Restored;
    changed = true;
  }
  if (changed) listeners.forEach((fn) => fn());
}
