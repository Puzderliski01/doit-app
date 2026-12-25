/**
 * DoIT — Features/Tasks (keyboard shortcuts)
 *
 * Globalni shortcut-i za Tasks: N (novi task), / (fokus na search),
 * B (bulk mode), D (sort order), 1–5 (sub-view), Esc (izlaz iz bulk/shortcuts).
 * Listener se osvežava kad se promeni stanje koje čita (currentView, bulkMode, ...).
 */
import { useEffect } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { Task, ViewMode } from '../../types';
import { haptic } from '../../utils/haptics';

export type TaskSubViewNav = 'list' | 'matrix' | 'groups' | 'kanban' | 'calendar';

export interface UseTaskShortcutsOptions {
  currentView: ViewMode;
  bulkMode: boolean;
  setBulkMode: Dispatch<SetStateAction<boolean>>;
  setSelectedTasks: Dispatch<SetStateAction<Set<string>>>;
  showShortcuts: boolean;
  setShowShortcuts: (open: boolean) => void;
  setSortOrder: Dispatch<SetStateAction<'asc' | 'desc'>>;
  setTaskSubView: (view: TaskSubViewNav) => void;
  setEditingTask: (task: Task | null) => void;
  setIsTaskModalOpen: (open: boolean) => void;
}

export function useTaskShortcuts({
  currentView,
  bulkMode,
  setBulkMode,
  setSelectedTasks,
  showShortcuts,
  setShowShortcuts,
  setSortOrder,
  setTaskSubView,
  setEditingTask,
  setIsTaskModalOpen,
}: UseTaskShortcutsOptions) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.key.toLowerCase() === 'n' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        haptic.mediumClick();
        setEditingTask(null);
        setIsTaskModalOpen(true);
      }
      if (e.key === '/') {
        e.preventDefault();
        const searchInput = document.getElementById('main-search-input');
        if (searchInput) searchInput.focus();
      }
      if (e.key.toLowerCase() === 'b' && !e.metaKey && !e.ctrlKey && currentView === 'tasks') {
        e.preventDefault();
        haptic.lightTap();
        setBulkMode(prev => !prev);
        setSelectedTasks(new Set());
      }
      if (e.key.toLowerCase() === 'd' && !e.metaKey && !e.ctrlKey && currentView === 'tasks') {
        e.preventDefault();
        haptic.lightTap();
        setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
      }
      if (e.key === 'Escape') {
        if (bulkMode) { setBulkMode(false); setSelectedTasks(new Set()); }
        if (showShortcuts) setShowShortcuts(false);
      }
      // View switching: 1=list, 2=kanban, 3=calendar, 4=matrix, 5=groups
      if (currentView === 'tasks' && !e.metaKey && !e.ctrlKey) {
        const viewMap: Record<string, TaskSubViewNav> = { '1': 'list', '2': 'kanban', '3': 'calendar', '4': 'matrix', '5': 'groups' };
        if (viewMap[e.key]) {
          e.preventDefault();
          haptic.lightTap();
          setTaskSubView(viewMap[e.key]);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentView, bulkMode, showShortcuts, setBulkMode, setSelectedTasks, setShowShortcuts, setSortOrder, setTaskSubView, setEditingTask, setIsTaskModalOpen]);
}
