export const SOUND_STORAGE_KEY = 'sf-bike.sound';
export const SOUND_EVENT = 'sf-bike:sound';

export interface BikeAudioUpdate {
  speed: number;
  pedal: number;
  pedalBlend?: number;
}

export interface BikeAudioState {
  enabled: boolean;
  available: boolean;
  unlocked: boolean;
  bellCount: number;
  windGain: number;
  coasting: boolean;
}

export interface BikeAudio {
  update(state: BikeAudioUpdate): void;
  ringBell(): void;
  setEnabled(enabled: boolean): void;
  isEnabled(): boolean;
  getState(): BikeAudioState;
  unlock(): void;
  dispose(): void;
}

export interface BikeAudioOptions {
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  windowTarget?: Window | null;
  audioContextFactory?: () => AudioContext | null;
}

interface AudioGraph {
  context: AudioContext;
  master: GainNode;
  windGain: GainNode;
  windFilter: BiquadFilterNode;
  windSource: AudioBufferSourceNode;
}

const OFF_VALUES = new Set(['off', 'false', '0']);

let sharedAudio: BikeAudio | null = null;

export function parseSoundPreference(value: string | null | undefined): boolean {
  if (value == null || value === '') {
    return true;
  }
  return !OFF_VALUES.has(value.trim().toLowerCase());
}

export function readSoundEnabled(storage: Pick<Storage, 'getItem'> | null = safeStorage()): boolean {
  if (!storage) {
    return true;
  }
  try {
    return parseSoundPreference(storage.getItem(SOUND_STORAGE_KEY));
  } catch {
    return true;
  }
}

export function writeSoundEnabled(
  enabled: boolean,
  storage: Pick<Storage, 'setItem'> | null = safeStorage(),
): void {
  if (!storage) {
    return;
  }
  try {
    storage.setItem(SOUND_STORAGE_KEY, enabled ? 'on' : 'off');
  } catch {
    // Ignore storage failures in private browsing or blocked environments.
  }
}

export function soundEnabledFromEventDetail(detail: unknown, current: boolean): boolean {
  if (typeof detail === 'boolean') {
    return detail;
  }
  if (detail && typeof detail === 'object' && 'enabled' in detail) {
    const enabled = (detail as { enabled: unknown }).enabled;
    if (typeof enabled === 'boolean') {
      return enabled;
    }
  }
  if (typeof detail === 'string') {
    return parseSoundPreference(detail);
  }
  return !current;
}

export function windGainForSpeed(speed: number): number {
  const t = clamp((Math.abs(speed) - 1.2) / 18, 0, 1);
  return t * t * 0.085;
}

export function isCoasting(speed: number, pedal: number, pedalBlend = pedal): boolean {
  return Math.abs(speed) > 1.35 && pedal < 0.08 && pedalBlend < 0.12;
}

export function createBikeAudio(options: BikeAudioOptions = {}): BikeAudio {
  const storage = options.storage === undefined ? safeStorage() : options.storage;
  const windowTarget = options.windowTarget === undefined ? safeWindow() : options.windowTarget;
  const factory = options.audioContextFactory ?? defaultAudioContextFactory;
  const available = options.audioContextFactory ? true : hasAudioContext();

  let enabled = readSoundEnabled(storage);
  let disposed = false;
  let unlocked = false;
  let graph: AudioGraph | null = null;
  let bellCount = 0;
  let windGain = 0;
  let coasting = false;
  let lastClickAt = 0;
  let clickPhase = 0;

  const applyEnabled = (next: boolean, persist: boolean) => {
    enabled = next;
    if (persist) {
      writeSoundEnabled(enabled, storage);
    }
    if (!graph) {
      return;
    }
    graph.master.gain.setTargetAtTime(enabled ? 1 : 0, graph.context.currentTime, 0.03);
    if (!enabled) {
      graph.windGain.gain.setTargetAtTime(0, graph.context.currentTime, 0.04);
    }
  };

  const ensureGraph = (): AudioGraph | null => {
    if (disposed || !enabled) {
      return graph;
    }
    if (graph) {
      return graph;
    }
    const context = factory();
    if (!context) {
      return null;
    }
    try {
      const master = context.createGain();
      master.gain.value = enabled ? 1 : 0;
      master.connect(context.destination);

      const windGainNode = context.createGain();
      windGainNode.gain.value = 0;
      const windFilter = context.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 680;
      windFilter.Q.value = 0.7;
      const windSource = context.createBufferSource();
      windSource.buffer = createNoiseBuffer(context);
      windSource.loop = true;
      windSource.connect(windFilter);
      windFilter.connect(windGainNode);
      windGainNode.connect(master);
      windSource.start();

      graph = { context, master, windGain: windGainNode, windFilter, windSource };
      return graph;
    } catch {
      return null;
    }
  };

  const unlock = () => {
    if (disposed) {
      return;
    }
    const next = ensureGraph();
    if (!next) {
      return;
    }
    if (next.context.state !== 'running') {
      void next.context.resume().then(() => {
        unlocked = next.context.state === 'running';
      });
    }
    unlocked = true;
  };

  const onUserGesture = () => {
    unlock();
  };

  const onSoundEvent = (event: Event) => {
    const detail = 'detail' in event ? (event as CustomEvent).detail : undefined;
    applyEnabled(soundEnabledFromEventDetail(detail, enabled), true);
  };

  const onStorage = (event: StorageEvent) => {
    if (event.key && event.key !== SOUND_STORAGE_KEY) {
      return;
    }
    applyEnabled(readSoundEnabled(storage), false);
  };

  if (windowTarget) {
    windowTarget.addEventListener('pointerdown', onUserGesture);
    windowTarget.addEventListener('keydown', onUserGesture);
    windowTarget.addEventListener(SOUND_EVENT, onSoundEvent);
    windowTarget.addEventListener('storage', onStorage);
  }

  return {
    update(state: BikeAudioUpdate) {
      if (disposed) {
        return;
      }
      const pedalBlend = state.pedalBlend ?? state.pedal;
      coasting = isCoasting(state.speed, state.pedal, pedalBlend);
      windGain = enabled ? windGainForSpeed(state.speed) : 0;
      if (!unlocked) {
        return;
      }
      const next = enabled ? ensureGraph() : graph;
      if (!next) {
        return;
      }
      const now = next.context.currentTime;
      next.windGain.gain.setTargetAtTime(windGain, now, 0.08);
      next.windFilter.frequency.setTargetAtTime(520 + Math.abs(state.speed) * 46, now, 0.1);
      if (enabled && coasting) {
        const interval = clamp(0.092 - Math.abs(state.speed) * 0.0024, 0.03, 0.09);
        clickPhase += 1 / 60;
        if (clickPhase >= interval || now - lastClickAt >= interval) {
          playFreehubClick(next);
          lastClickAt = now;
          clickPhase = 0;
        }
      }
    },
    ringBell() {
      if (disposed) {
        return;
      }
      bellCount += 1;
      if (!enabled) {
        return;
      }
      unlock();
      const next = graph;
      if (!next) {
        return;
      }
      playBell(next);
    },
    setEnabled(next: boolean) {
      applyEnabled(next, true);
    },
    isEnabled() {
      return enabled;
    },
    getState() {
      return {
        enabled,
        available,
        unlocked,
        bellCount,
        windGain,
        coasting,
      };
    },
    unlock,
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      if (windowTarget) {
        windowTarget.removeEventListener('pointerdown', onUserGesture);
        windowTarget.removeEventListener('keydown', onUserGesture);
        windowTarget.removeEventListener(SOUND_EVENT, onSoundEvent);
        windowTarget.removeEventListener('storage', onStorage);
      }
      if (graph) {
        try {
          graph.windSource.stop();
        } catch {
          // Source may already be stopped.
        }
        graph.windSource.disconnect();
        graph.windFilter.disconnect();
        graph.windGain.disconnect();
        graph.master.disconnect();
        void graph.context.close();
        graph = null;
      }
    },
  };
}

export function ensureBikeAudio(options?: BikeAudioOptions): BikeAudio {
  if (!sharedAudio) {
    sharedAudio = createBikeAudio(options);
  }
  return sharedAudio;
}

export function getSharedBikeAudio(): BikeAudio | null {
  return sharedAudio;
}

export function ringBikeBell(): void {
  ensureBikeAudio().ringBell();
}

export function updateBikeAudio(state: BikeAudioUpdate): void {
  ensureBikeAudio().update(state);
}

export function disposeBikeAudio(): void {
  sharedAudio?.dispose();
  sharedAudio = null;
}

interface AudioWindow {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
}

function audioWindow(): AudioWindow | null {
  const scope = safeWindow();
  return scope ? (scope as unknown as AudioWindow) : null;
}

function hasAudioContext(): boolean {
  const scope = audioWindow();
  return Boolean(scope && (scope.AudioContext || scope.webkitAudioContext));
}

function defaultAudioContextFactory(): AudioContext | null {
  const scope = audioWindow();
  if (!scope) {
    return null;
  }
  const Ctor = scope.AudioContext ?? scope.webkitAudioContext;
  if (!Ctor) {
    return null;
  }
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

function createNoiseBuffer(context: AudioContext): AudioBuffer {
  const length = Math.max(1, Math.floor(context.sampleRate * 1.4));
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function playFreehubClick(graph: AudioGraph): void {
  try {
    const now = graph.context.currentTime;
    const osc = graph.context.createOscillator();
    const gain = graph.context.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1850 + Math.random() * 420, now);
    gain.gain.setValueAtTime(0.018, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.028);
    osc.connect(gain);
    gain.connect(graph.master);
    osc.start(now);
    osc.stop(now + 0.03);
  } catch {
    // Stay silent if the context cannot schedule a click.
  }
}

function playBell(graph: AudioGraph): void {
  try {
    const now = graph.context.currentTime;
    ringPartial(graph, 2480, 0.09, now, 0.55);
    ringPartial(graph, 3720, 0.045, now, 0.42);
    ringPartial(graph, 4960, 0.02, now, 0.28);
  } catch {
    // Stay silent if the context cannot schedule the bell.
  }
}

function ringPartial(graph: AudioGraph, frequency: number, peak: number, now: number, duration: number): void {
  const osc = graph.context.createOscillator();
  const gain = graph.context.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(frequency, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peak, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(graph.master);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

function safeStorage(): Storage | null {
  try {
    if (typeof localStorage === 'undefined') {
      return null;
    }
    return localStorage;
  } catch {
    return null;
  }
}

function safeWindow(): Window | null {
  try {
    if (typeof window === 'undefined') {
      return null;
    }
    return window;
  } catch {
    return null;
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
