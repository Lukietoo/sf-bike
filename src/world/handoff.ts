import type { Object3D } from 'three';
import type { WorldMode } from '../types';

export interface FallbackHandoffState {
  mode: WorldMode;
  tilesReady: boolean;
  retriesExhausted?: boolean;
}

/**
 * Fallback city stays visible until photorealistic tiles are actually ready.
 * Failures, key clears, and fallback mode restore the procedural world.
 */
export function shouldShowFallbackWorld(state: FallbackHandoffState): boolean {
  if (state.retriesExhausted) {
    return true;
  }
  if (state.mode !== 'photorealistic') {
    return true;
  }
  return !state.tilesReady;
}

export function applyFallbackWorldVisibility(root: Object3D, visible: boolean): void {
  root.visible = visible;
  root.userData.handoffHidden = !visible;
}

export function fallbackRootForSampling(root: Object3D): Object3D | null {
  return root.visible ? root : null;
}
