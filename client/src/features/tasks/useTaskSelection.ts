import { useCallback, useEffect, useMemo, useState } from 'react';

export function useTaskSelection(orderedTaskIds: string[], resetKey?: string) {
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [lastSelectedId, setLastSelectedId] = useState<string | null>(null);

  useEffect(() => {
    setSelectionMode(false);
    setSelectedIds(new Set());
    setLastSelectedId(null);
  }, [resetKey]);

  const visibleSelectedIds = useMemo(() => {
    const orderedIdSet = new Set(orderedTaskIds);
    const next = new Set<string>();
    for (const id of selectedIds) {
      if (orderedIdSet.has(id)) next.add(id);
    }
    return next;
  }, [selectedIds, orderedTaskIds]);

  const toggleSelect = useCallback(
    (taskId: string, shiftKey = false) => {
      setSelectionMode(true);
      if (shiftKey && lastSelectedId) {
        const startIdx = orderedTaskIds.indexOf(lastSelectedId);
        const endIdx = orderedTaskIds.indexOf(taskId);
        if (startIdx !== -1 && endIdx !== -1) {
          const minIdx = Math.min(startIdx, endIdx);
          const maxIdx = Math.max(startIdx, endIdx);
          setSelectedIds((prev) => {
            const next = new Set(prev);
            for (let i = minIdx; i <= maxIdx; i++) {
              const rangeId = orderedTaskIds[i];
              if (rangeId) next.add(rangeId);
            }
            return next;
          });
          setLastSelectedId(taskId);
          return;
        }
      }

      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (next.has(taskId)) {
          next.delete(taskId);
        } else {
          next.add(taskId);
        }
        return next;
      });
      setLastSelectedId(taskId);
    },
    [lastSelectedId, orderedTaskIds],
  );

  const selectAll = useCallback(() => {
    setSelectionMode(true);
    setSelectedIds(new Set(orderedTaskIds));
  }, [orderedTaskIds]);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
    setLastSelectedId(null);
    setSelectionMode(false);
  }, []);

  const toggleSelectionMode = useCallback(() => {
    if (selectionMode) {
      clearSelection();
    } else {
      setSelectionMode(true);
    }
  }, [selectionMode, clearSelection]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const active = document.activeElement as HTMLElement | null;
      if (
        active &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.tagName === 'SELECT' ||
          active.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'Escape' && (selectionMode || visibleSelectedIds.size > 0)) {
        clearSelection();
        return;
      }

      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === 'a' &&
        selectionMode &&
        orderedTaskIds.length > 0
      ) {
        e.preventDefault();
        selectAll();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    selectionMode,
    visibleSelectedIds.size,
    orderedTaskIds.length,
    clearSelection,
    selectAll,
  ]);

  return {
    selectionMode,
    selectedIds: visibleSelectedIds,
    selectedCount: visibleSelectedIds.size,
    toggleSelect,
    selectAll,
    clearSelection,
    toggleSelectionMode,
  };
}
