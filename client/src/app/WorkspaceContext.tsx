import type { TaskDto } from '@solva/shared';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Toast, type ToastData } from '../components/ui/Toast.js';
import { getTodayIsoDate } from '../lib/dateUtils.js';

export interface QuickAddDefaults {
  projectId?: string | null;
  sectionId?: string | null;
  dueDate?: string | null;
  tagIds?: string[];
}

interface WorkspaceContextValue {
  quickAddOpen: boolean;
  quickAddDefaults: QuickAddDefaults;
  openQuickAdd: (defaults?: QuickAddDefaults) => void;
  closeQuickAdd: () => void;
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;
  aiDrawerOpen: boolean;
  setAiDrawerOpen: (open: boolean) => void;
  projectModalOpen: boolean;
  setProjectModalOpen: (open: boolean) => void;
  shortcutsHelpOpen: boolean;
  setShortcutsHelpOpen: (open: boolean) => void;
  selectedTask: TaskDto | null;
  setSelectedTask: (task: TaskDto | null) => void;
  showToast: (toast: Omit<ToastData, 'id'>) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddDefaults, setQuickAddDefaults] = useState<QuickAddDefaults>({});
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [shortcutsHelpOpen, setShortcutsHelpOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<TaskDto | null>(null);
  const [toasts, setToasts] = useState<ToastData[]>([]);

  const openQuickAdd = useCallback((defaults: QuickAddDefaults = {}) => {
    const resolved: QuickAddDefaults = { ...defaults };
    const pathname = window.location.pathname;
    if (resolved.projectId === undefined && pathname.startsWith('/projects/')) {
      const idFromUrl = pathname.split('/')[2];
      if (idFromUrl) resolved.projectId = idFromUrl;
    }
    if (resolved.dueDate === undefined && pathname === '/today') {
      resolved.dueDate = getTodayIsoDate();
    }
    setQuickAddDefaults(resolved);
    setQuickAddOpen(true);
  }, []);

  const closeQuickAdd = useCallback(() => {
    setQuickAddOpen(false);
  }, []);

  const showToast = useCallback((data: Omit<ToastData, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => {
      const next = [...prev, { ...data, id }];
      if (next.length <= 3) return next;
      const nonActionIdx = next.findIndex((t) => !t.actionLabel);
      if (nonActionIdx >= 0) {
        return next.filter((_, i) => i !== nonActionIdx);
      }
      return next.slice(next.length - 3);
    });
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
        return;
      }

      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      const hasOpenModal =
        quickAddOpen ||
        commandPaletteOpen ||
        aiDrawerOpen ||
        Boolean(selectedTask) ||
        projectModalOpen ||
        shortcutsHelpOpen ||
        Boolean(document.querySelector('[role="dialog"][aria-modal="true"]'));

      if (isInput || hasOpenModal || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key.toLowerCase() === 'q') {
        e.preventDefault();
        openQuickAdd({});
        return;
      }

      if (e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setAiDrawerOpen(true);
        return;
      }

      if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        window.dispatchEvent(new CustomEvent('solva:open-focus'));
        return;
      }

      if (e.key === '?') {
        e.preventDefault();
        setShortcutsHelpOpen(true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    openQuickAdd,
    quickAddOpen,
    commandPaletteOpen,
    aiDrawerOpen,
    selectedTask,
    projectModalOpen,
    shortcutsHelpOpen,
  ]);

  return (
    <WorkspaceContext.Provider
      value={{
        quickAddOpen,
        quickAddDefaults,
        openQuickAdd,
        closeQuickAdd,
        commandPaletteOpen,
        setCommandPaletteOpen,
        aiDrawerOpen,
        setAiDrawerOpen,
        projectModalOpen,
        setProjectModalOpen,
        shortcutsHelpOpen,
        setShortcutsHelpOpen,
        selectedTask,
        setSelectedTask,
        showToast,
      }}
    >
      {children}
      <Toast toasts={toasts} onDismiss={dismissToast} />
    </WorkspaceContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used inside WorkspaceProvider');
  return ctx;
}
