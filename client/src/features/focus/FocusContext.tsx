import { BREAK_PRESET_MINUTES, type FocusSessionMode } from '@solva/shared';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useWorkspace } from '../../app/WorkspaceContext.js';
import { useCreateFocusSession } from './useFocus.js';

export const OPEN_FOCUS_EVENT = 'solva:open-focus';
const STORAGE_KEY = 'solva_focus_timer_v1';

export interface FocusLinkedTask {
  id: string;
  title: string;
}

export type FocusTimerStatus = 'idle' | 'running' | 'paused';

interface PersistedFocusState {
  mode: FocusSessionMode;
  status: FocusTimerStatus;
  task: FocusLinkedTask | null;
  plannedSeconds: number;
  remainingSeconds: number;
  startedAtIso: string | null;
  endsAtMs: number | null;
  soundEnabled: boolean;
}

const DEFAULT_FOCUS_SECONDS = 25 * 60;

const DEFAULT_STATE: PersistedFocusState = {
  mode: 'focus',
  status: 'idle',
  task: null,
  plannedSeconds: DEFAULT_FOCUS_SECONDS,
  remainingSeconds: DEFAULT_FOCUS_SECONDS,
  startedAtIso: null,
  endsAtMs: null,
  soundEnabled: true,
};

function loadPersistedState(): PersistedFocusState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<PersistedFocusState>;
    const mode: FocusSessionMode =
      parsed.mode === 'short_break' || parsed.mode === 'long_break' ? parsed.mode : 'focus';
    const plannedSeconds =
      typeof parsed.plannedSeconds === 'number' && parsed.plannedSeconds >= 60
        ? Math.min(7200, Math.round(parsed.plannedSeconds))
        : DEFAULT_FOCUS_SECONDS;
    const soundEnabled = parsed.soundEnabled !== false;
    const task =
      parsed.task && typeof parsed.task.id === 'string' && typeof parsed.task.title === 'string'
        ? { id: parsed.task.id, title: parsed.task.title }
        : null;

    if (parsed.status === 'running' && typeof parsed.endsAtMs === 'number') {
      const remaining = Math.max(0, Math.ceil((parsed.endsAtMs - Date.now()) / 1000));
      return {
        mode,
        status: remaining > 0 ? 'running' : 'paused',
        task,
        plannedSeconds,
        remainingSeconds: remaining,
        startedAtIso: parsed.startedAtIso ?? new Date().toISOString(),
        endsAtMs: remaining > 0 ? parsed.endsAtMs : null,
        soundEnabled,
      };
    }

    if (parsed.status === 'paused') {
      const remaining =
        typeof parsed.remainingSeconds === 'number'
          ? Math.max(0, Math.min(plannedSeconds, Math.round(parsed.remainingSeconds)))
          : plannedSeconds;
      return {
        mode,
        status: 'paused',
        task,
        plannedSeconds,
        remainingSeconds: remaining,
        startedAtIso: parsed.startedAtIso ?? null,
        endsAtMs: null,
        soundEnabled,
      };
    }

    return {
      ...DEFAULT_STATE,
      mode,
      plannedSeconds,
      remainingSeconds: plannedSeconds,
      task,
      soundEnabled,
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export function formatTimerClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function playGentleChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [523.25, 659.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.18);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.18);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.18 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.18 + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.18);
      osc.stop(now + idx * 0.18 + 0.6);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1200);
  } catch {
    // ignore audio errors
  }
}

interface FocusContextValue {
  mode: FocusSessionMode;
  status: FocusTimerStatus;
  task: FocusLinkedTask | null;
  plannedSeconds: number;
  remainingSeconds: number;
  soundEnabled: boolean;
  zenOpen: boolean;
  setZenOpen: (open: boolean) => void;
  startFocus: (task?: FocusLinkedTask | null, minutes?: number, openZen?: boolean) => void;
  pauseFocus: () => void;
  resumeFocus: () => void;
  stopFocus: (saveIfEligible?: boolean) => Promise<void>;
  setMode: (mode: FocusSessionMode) => void;
  setPresetMinutes: (minutes: number) => void;
  clearLinkedTask: () => void;
  toggleSound: () => void;
}

const FocusContext = createContext<FocusContextValue | null>(null);

export function FocusProvider({ children }: { children: ReactNode }) {
  const { showToast } = useWorkspace();
  const createSession = useCreateFocusSession();
  const [state, setState] = useState<PersistedFocusState>(loadPersistedState);
  const [zenOpen, setZenOpen] = useState(false);
  const baseTitleRef = useRef<string>(document.title || 'Solva');
  const completingRef = useRef(false);

  // Persist to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota errors
    }
  }, [state]);

  // Listen to global F shortcut
  useEffect(() => {
    const onOpen = () => setZenOpen(true);
    window.addEventListener(OPEN_FOCUS_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_FOCUS_EVENT, onOpen);
  }, []);

  // Update document.title while running
  useEffect(() => {
    if (state.status === 'running') {
      document.title = `${formatTimerClock(state.remainingSeconds)} • Solva`;
    } else {
      document.title = baseTitleRef.current;
    }
    return () => {
      document.title = baseTitleRef.current;
    };
  }, [state.status, state.remainingSeconds]);

  const persistSession = useCallback(
    async (
      snapshot: PersistedFocusState,
      sessionStatus: 'completed' | 'abandoned',
      actualSeconds: number,
    ) => {
      if (actualSeconds < 60) {
        if (sessionStatus === 'abandoned') {
          showToast({
            message: 'Phiên ngắn hơn 1 phút nên chưa được lưu vào lịch sử.',
            variant: 'default',
          });
        }
        return;
      }

      const endedAt = new Date();
      const startedAt = snapshot.startedAtIso
        ? new Date(snapshot.startedAtIso)
        : new Date(endedAt.getTime() - actualSeconds * 1000);
      const clampedStart =
        startedAt.getTime() > endedAt.getTime()
          ? new Date(endedAt.getTime() - actualSeconds * 1000)
          : startedAt;

      try {
        await createSession.mutateAsync({
          taskId: snapshot.task?.id ?? null,
          mode: snapshot.mode,
          plannedSeconds: snapshot.plannedSeconds,
          actualSeconds: Math.min(7200, Math.max(60, Math.round(actualSeconds))),
          status: sessionStatus,
          startedAt: clampedStart.toISOString(),
          endedAt: endedAt.toISOString(),
        });
      } catch {
        showToast({
          message: 'Không thể lưu phiên tập trung lên máy chủ.',
          variant: 'error',
        });
      }
    },
    [createSession, showToast],
  );

  // Countdown tick based on wall-clock endsAtMs (prevents background tab drift)
  useEffect(() => {
    if (state.status !== 'running' || !state.endsAtMs) return;

    const tick = () => {
      const remaining = Math.max(0, Math.ceil((state.endsAtMs! - Date.now()) / 1000));
      if (remaining > 0) {
        setState((prev) =>
          prev.status === 'running' && prev.remainingSeconds !== remaining
            ? { ...prev, remainingSeconds: remaining }
            : prev,
        );
        return;
      }

      if (completingRef.current) return;
      completingRef.current = true;
      const snapshot = state;
      if (snapshot.soundEnabled) {
        playGentleChime();
      }
      const nextMode: FocusSessionMode = snapshot.mode === 'focus' ? 'short_break' : 'focus';
      const nextSeconds =
        nextMode === 'short_break' ? BREAK_PRESET_MINUTES.short_break * 60 : DEFAULT_FOCUS_SECONDS;

      setState((prev) => ({
        ...prev,
        mode: nextMode,
        status: 'idle',
        plannedSeconds: nextSeconds,
        remainingSeconds: nextSeconds,
        startedAtIso: null,
        endsAtMs: null,
      }));

      void persistSession(snapshot, 'completed', snapshot.plannedSeconds).finally(() => {
        completingRef.current = false;
      });

      if (snapshot.mode === 'focus') {
        showToast({
          message: 'Hoàn thành phiên tập trung! Nghỉ ngắn 5 phút nhé.',
          variant: 'default',
        });
      } else {
        showToast({
          message: 'Hết giờ nghỉ rồi, sẵn sàng quay lại tập trung!',
          variant: 'default',
        });
      }
    };

    const interval = window.setInterval(tick, 500);
    return () => window.clearInterval(interval);
  }, [state, persistSession, showToast]);

  const startFocus = useCallback(
    (task?: FocusLinkedTask | null, minutes?: number, openZen = true) => {
      setState((prev) => {
        const nextPlanned =
          typeof minutes === 'number'
            ? Math.min(7200, Math.max(60, Math.round(minutes * 60)))
            : prev.status === 'idle'
              ? prev.plannedSeconds
              : prev.remainingSeconds;
        const nextTask = task !== undefined ? task : prev.task;
        const nextMode: FocusSessionMode = task !== undefined ? 'focus' : prev.mode;
        return {
          ...prev,
          mode: nextMode,
          status: 'running',
          task: nextTask,
          plannedSeconds:
            typeof minutes === 'number'
              ? nextPlanned
              : prev.status === 'idle'
                ? prev.plannedSeconds
                : prev.plannedSeconds,
          remainingSeconds: nextPlanned,
          startedAtIso: new Date().toISOString(),
          endsAtMs: Date.now() + nextPlanned * 1000,
        };
      });
      if (openZen) setZenOpen(true);
    },
    [],
  );

  const pauseFocus = useCallback(() => {
    setState((prev) => {
      if (prev.status !== 'running') return prev;
      const remaining = prev.endsAtMs
        ? Math.max(0, Math.ceil((prev.endsAtMs - Date.now()) / 1000))
        : prev.remainingSeconds;
      return {
        ...prev,
        status: 'paused',
        remainingSeconds: remaining,
        endsAtMs: null,
      };
    });
  }, []);

  const resumeFocus = useCallback(() => {
    setState((prev) => {
      if (prev.status !== 'paused' || prev.remainingSeconds <= 0) return prev;
      return {
        ...prev,
        status: 'running',
        startedAtIso: prev.startedAtIso ?? new Date().toISOString(),
        endsAtMs: Date.now() + prev.remainingSeconds * 1000,
      };
    });
  }, []);

  const stopFocus = useCallback(
    async (saveIfEligible = false) => {
      const snapshot = state;
      const elapsedSeconds =
        snapshot.status === 'idle' ? 0 : Math.max(0, snapshot.plannedSeconds - snapshot.remainingSeconds);

      setState((prev) => ({
        ...prev,
        status: 'idle',
        remainingSeconds: prev.plannedSeconds,
        startedAtIso: null,
        endsAtMs: null,
      }));

      if (saveIfEligible && snapshot.status !== 'idle') {
        await persistSession(snapshot, 'abandoned', elapsedSeconds);
        if (elapsedSeconds >= 60) {
          showToast({
            message: `Đã lưu ${Math.round(elapsedSeconds / 60)} phút tập trung.`,
            variant: 'default',
          });
        }
      }
    },
    [state, persistSession, showToast],
  );

  const setMode = useCallback((mode: FocusSessionMode) => {
    const seconds =
      mode === 'short_break'
        ? BREAK_PRESET_MINUTES.short_break * 60
        : mode === 'long_break'
          ? BREAK_PRESET_MINUTES.long_break * 60
          : DEFAULT_FOCUS_SECONDS;
    setState((prev) => ({
      ...prev,
      mode,
      status: 'idle',
      plannedSeconds: seconds,
      remainingSeconds: seconds,
      startedAtIso: null,
      endsAtMs: null,
    }));
  }, []);

  const setPresetMinutes = useCallback((minutes: number) => {
    const seconds = Math.min(7200, Math.max(60, Math.round(minutes * 60)));
    setState((prev) => ({
      ...prev,
      mode: 'focus',
      status: 'idle',
      plannedSeconds: seconds,
      remainingSeconds: seconds,
      startedAtIso: null,
      endsAtMs: null,
    }));
  }, []);

  const clearLinkedTask = useCallback(() => {
    setState((prev) => ({ ...prev, task: null }));
  }, []);

  const toggleSound = useCallback(() => {
    setState((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  }, []);

  return (
    <FocusContext.Provider
      value={{
        mode: state.mode,
        status: state.status,
        task: state.task,
        plannedSeconds: state.plannedSeconds,
        remainingSeconds: state.remainingSeconds,
        soundEnabled: state.soundEnabled,
        zenOpen,
        setZenOpen,
        startFocus,
        pauseFocus,
        resumeFocus,
        stopFocus,
        setMode,
        setPresetMinutes,
        clearLinkedTask,
        toggleSound,
      }}
    >
      {children}
    </FocusContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useFocus() {
  const ctx = useContext(FocusContext);
  if (!ctx) throw new Error('useFocus must be used inside FocusProvider');
  return ctx;
}
