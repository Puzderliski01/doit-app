/**
 * DoIT — Features/Tasks (view)
 *
 * Tasks view: sub-tabovi (Lista / Kanban / Kalendar / Matrica / Grupe), filteri,
 * sortiranje, bulk operacije, brzi unos, predlošci i statistika.
 * Svo stanje i akcije dolaze iz `useTasks` (App) — view samo renderuje.
 */
import React, { lazy, Suspense, useState } from 'react';
import {
  BarChart3,
  Calendar,
  CheckSquare,
  Home,
  Inbox,
  LayoutGrid,
  Search,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { AuthUser, Category, FilterStatus, FitnessEntry, Group, Priority, RecurringType, Task } from '../../types';
import type { User } from 'firebase/auth';
import type { TaskGroup } from '../../utils/taskHelpers';
import { pickText, t } from '../../i18n';
import { haptic } from '../../utils/haptics';
import { TaskCard } from '../../components/TaskCard';
import { QuickAddBar } from '../../components/QuickAddBar';
import { useHouse } from '../../house/store';

const KanbanBoard = lazy(() => import('../../components/KanbanBoard').then(m => ({ default: m.KanbanBoard })));
const FullCalendar = lazy(() => import('../../components/FullCalendar').then(m => ({ default: m.FullCalendar })));
const TaskStats = lazy(() => import('../../components/TaskStats').then(m => ({ default: m.TaskStats })));
const TaskTemplates = lazy(() => import('../../components/TaskTemplates').then(m => ({ default: m.TaskTemplates })));
const EisenhowerMatrix = lazy(() => import('../../components/EisenhowerMatrix').then(m => ({ default: m.EisenhowerMatrix })));
const GroupsManager = lazy(() => import('../../components/GroupsManager').then(m => ({ default: m.GroupsManager })));
const GroupTasksView = lazy(() => import('../../components/GroupTasksView').then(m => ({ default: m.GroupTasksView })));
const HouseView = lazy(() => import('../../house/HouseView').then(m => ({ default: m.HouseView })));

export type TaskSubView = 'list' | 'matrix' | 'groups' | 'kanban' | 'calendar' | 'house';

export interface TaskFilters {
  searchQuery: string;
  setSearchQuery: (value: string) => void;
  statusFilter: FilterStatus;
  setStatusFilter: (value: FilterStatus) => void;
  priorityFilter: Priority | 'all';
  setPriorityFilter: (value: Priority | 'all') => void;
  categoryFilter: string;
  setCategoryFilter: (value: string) => void;
  sortBy: 'dueDate' | 'priority' | 'createdAt' | 'title';
  setSortBy: (value: 'dueDate' | 'priority' | 'createdAt' | 'title') => void;
  sortOrder: 'asc' | 'desc';
  setSortOrder: (value: 'asc' | 'desc') => void;
  groupBy: 'date' | 'priority' | 'category' | 'none';
  setGroupBy: (value: 'date' | 'priority' | 'category' | 'none') => void;
}

export interface TaskActions {
  onQuickAdd: (data: {
    title: string;
    priority: Priority;
    categoryId: string;
    dueDate: string;
    recurringType: RecurringType;
  }) => void;
  onToggleComplete: (task: Task) => void;
  onDeleteTask: (taskId: string) => void;
  onDuplicateTask: (task: Task) => void;
  onChangePriority: (taskId: string, priority: Priority) => void;
  onToggleSubtask: (taskId: string, subtaskId: string) => void;
  onToggleImportant: (taskId: string) => void;
  onSelectTask: (taskId: string) => void;
  onToggleBulkMode: () => void;
  onSelectAll: () => void;
  onBulkComplete: () => void;
  onBulkChangePriority: (priority: Priority) => void;
  onBulkDelete: () => void;
  onClearCompleted: () => void;
  onMoveTask: (taskId: string, column: string) => void;
  onMoveQuadrant: (task: Task, isUrgent: boolean, isImportant: boolean, priority: Priority) => void;
  onUseTemplate: (taskData: Partial<Task>) => void;
  onTriggerEmailReminder: (task: Task) => void;
  onAIBreakdown: (task: Task) => void;
  onEditTask: (task: Task) => void;
  onNewTask: () => void;
  onOpenAuthModal: () => void;
}

export interface TasksViewProps {
  theme: 'dark' | 'light';
  isLight: boolean;
  currentUser: AuthUser | User | null;
  tasks: Task[];
  categories: Category[];
  categoriesMap: Map<string, Category>;
  filteredTasks: Task[];
  groupedTasks: TaskGroup[];
  pendingCount: number;
  todayCount: number;
  overdueCount: number;
  subView: TaskSubView;
  setSubView: (view: TaskSubView) => void;
  isStatsOpen: boolean;
  setIsStatsOpen: (open: boolean) => void;
  isTemplatesOpen: boolean;
  setIsTemplatesOpen: (open: boolean) => void;
  filters: TaskFilters;
  bulkMode: boolean;
  selectedTasks: Set<string>;
  showShortcuts: boolean;
  setShowShortcuts: (open: boolean) => void;
  actions: TaskActions;
  userGroups: Group[];
  selectedGroup: Group | null;
  setSelectedGroup: (group: Group | null) => void;
  /** Prikaz kućnih smena u glavnoj listi (toggle "Kućne") */
  showHouseTasks?: boolean;
  onToggleHouseTasks?: () => void;
  houseTaskCount?: number;
  /** Fitnes zapisi za jedinstveni kalendar (Faza 2: Kalendar) */
  workouts?: FitnessEntry[];
  /** Faza 4 / 3: in-app notifikacija iz Kuća coach kartice */
  onHouseNotify?: (title: string, message: string) => void;
}

const EMPTY_WORKOUTS: FitnessEntry[] = [];

export function TasksView({
  theme,
  isLight,
  currentUser,
  tasks,
  categories,
  categoriesMap,
  filteredTasks,
  groupedTasks,
  pendingCount,
  todayCount,
  overdueCount,
  subView,
  setSubView,
  isStatsOpen,
  setIsStatsOpen,
  isTemplatesOpen,
  setIsTemplatesOpen,
  filters,
  bulkMode,
  selectedTasks,
  showShortcuts,
  setShowShortcuts,
  actions,
  userGroups,
  selectedGroup,
  setSelectedGroup,
  showHouseTasks = true,
  onToggleHouseTasks,
  houseTaskCount = 0,
  workouts = EMPTY_WORKOUTS,
  onHouseNotify,
}: TasksViewProps) {
  const {
    searchQuery, setSearchQuery,
    statusFilter, setStatusFilter,
    priorityFilter, setPriorityFilter,
    categoryFilter, setCategoryFilter,
    sortBy, setSortBy,
    sortOrder, setSortOrder,
    groupBy, setGroupBy,
  } = filters;

  const {
    onQuickAdd,
    onToggleComplete,
    onDeleteTask,
    onDuplicateTask,
    onChangePriority,
    onToggleSubtask,
    onToggleImportant,
    onSelectTask,
    onToggleBulkMode,
    onSelectAll,
    onBulkComplete,
    onBulkChangePriority,
    onBulkDelete,
    onClearCompleted,
    onMoveTask,
    onMoveQuadrant,
    onUseTemplate,
    onTriggerEmailReminder,
    onAIBreakdown,
    onEditTask,
    onNewTask,
    onOpenAuthModal,
  } = actions;

  const [bulkPriorityOpen, setBulkPriorityOpen] = useState(false);

  // Kuća je grupa tipa 'house' — Groups tab je povezuje sa cloud kućom.
  const { s: houseState, houseId, createHouse, joinHouse, leaveHouse, completeShift, uncompleteShift } = useHouse();
  const openHouse = () => {
    setSelectedGroup(null);
    setSubView('house');
  };

  const completedCount = tasks.filter(task => task.completed).length;
  const inputCls = isLight ? 'input-light' : 'input-dark';
  const controlCls = `${inputCls} w-full min-w-0 min-h-10 py-2 px-3 text-xs font-semibold focus:outline-none cursor-pointer`;
  const iconBtnCls = `shrink-0 min-h-9 min-w-9 px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-all ${
    isLight
      ? 'bg-black/[0.04] text-stone-600 hover:bg-black/[0.07]'
      : 'bg-white/[0.05] text-white/55 hover:bg-white/[0.08]'
  }`;
  const loadingFallback = (
    <div className="flex items-center justify-center p-12">
      <div className={`text-sm ${isLight ? 'text-stone-400' : 'text-white/40'}`}>{t('common.loading')}</div>
    </div>
  );

  const dateGroupLabel = (group: TaskGroup): string => {
    switch (group.id) {
      case 'overdue':
        return pickText('Prekoračeno', 'Overdue');
      case 'today':
        return pickText('Danas', 'Today');
      case 'upcoming':
        return pickText('Predstojeće', 'Upcoming');
      case 'no-deadline':
        return pickText('Bez roka', 'No Deadline');
      case 'completed':
        return pickText('Završeno', 'Completed');
      default:
        return group.label;
    }
  };

  const renderTaskCard = (task: Task) => (
    <TaskCard
      key={task.id}
      task={task}
      category={categoriesMap.get(task.categoryId)}
      theme={theme}
      onToggleComplete={onToggleComplete}
      onEdit={onEditTask}
      onDelete={onDeleteTask}
      onDuplicate={onDuplicateTask}
      onChangePriority={onChangePriority}
      onToggleSubtask={onToggleSubtask}
      onTriggerEmailReminder={onTriggerEmailReminder}
      onAIBreakdown={onAIBreakdown}
      onToggleImportant={onToggleImportant}
      isSelected={selectedTasks.has(task.id)}
      onSelectToggle={onSelectTask}
      bulkMode={bulkMode}
    />
  );

  return (
    <div className="space-y-4">
      {/* Sub-view Toggle */}
      <div className="tab-group">
        {[
          { id: 'list' as const, label: t('tasks.taskList'), icon: <CheckSquare className="w-3.5 h-3.5" /> },
          { id: 'kanban' as const, label: pickText('Tabla', 'Board'), icon: <LayoutGrid className="w-3.5 h-3.5" /> },
          { id: 'calendar' as const, label: pickText('Kalendar', 'Calendar'), icon: <Calendar className="w-3.5 h-3.5" /> },
          { id: 'matrix' as const, label: t('tasks.priorityMatrix'), icon: <LayoutGrid className="w-3.5 h-3.5" /> },
          { id: 'groups' as const, label: t('nav.groups'), icon: <Users className="w-3.5 h-3.5" /> },
          { id: 'house' as const, label: pickText('Kuća', 'House'), icon: <Home className="w-3.5 h-3.5" /> },
        ].map(tab => (
          <button
            key={tab.id}
            type="button"
            onClick={() => { haptic.lightTap(); setSubView(tab.id); }}
            aria-label={tab.label}
            title={tab.label}
            aria-current={subView === tab.id ? 'page' : undefined}
            className={`tab-item ${subView === tab.id ? 'active' : ''}`}
          >
            {tab.icon}
            <span className="hidden sm:inline">{tab.label}</span>
          </button>
        ))}
        {/* Stats & Templates buttons */}
        <button
          type="button"
          onClick={() => { haptic.lightTap(); setIsStatsOpen(!isStatsOpen); }}
          aria-label={pickText('Statistika zadataka', 'Task Statistics')}
          title={pickText('Statistika zadataka', 'Task Statistics')}
          className={`min-h-9 min-w-9 flex items-center justify-center rounded-lg transition-all ${
            isStatsOpen
              ? 'bg-[#c6a667]/15 text-[#c6a667]'
              : isLight ? 'text-stone-400 hover:text-stone-700' : 'text-white/40 hover:text-white/70'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => { haptic.lightTap(); setIsTemplatesOpen(!isTemplatesOpen); }}
          aria-label={pickText('Šabloni zadataka', 'Task Templates')}
          title={pickText('Šabloni zadataka', 'Task Templates')}
          className={`min-h-9 min-w-9 flex items-center justify-center rounded-lg transition-all ${
            isTemplatesOpen
              ? 'bg-[#c6a667]/15 text-[#c6a667]'
              : isLight ? 'text-stone-400 hover:text-stone-700' : 'text-white/40 hover:text-white/70'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* List View */}
      {subView === 'list' && (
        <div className="space-y-4">
          {/* Quick Add Bar */}
          <QuickAddBar
            categories={categories}
            theme={theme}
            onAddTask={onQuickAdd}
            onOpenFullModal={onNewTask}
          />

          {/* Search, Sort & Filters */}
          <div className="space-y-2.5">
            {/* Full-width Search */}
            <div className="relative w-full">
              <Search className={`w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none ${isLight ? 'text-stone-400' : 'text-white/40'}`} />
              <input
                id="main-search-input"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t('tasks.searchPlaceholder')}
                aria-label={t('tasks.searchPlaceholder')}
                className={`${inputCls} w-full min-h-11 pl-10 pr-4 text-xs sm:text-sm font-medium`}
              />
            </div>

            {/* Sort & Filter Controls — 2 col mobile, 4 col desktop */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => { haptic.lightTap(); setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc'); }}
                title={sortOrder === 'asc' ? pickText('Rastuće', 'Ascending') : pickText('Opadajuće', 'Descending')}
                aria-label={sortOrder === 'asc' ? pickText('Rastuće', 'Ascending') : pickText('Opadajuće', 'Descending')}
                className={`${controlCls} flex items-center justify-center gap-1.5`}
              >
                <span aria-hidden="true">{sortOrder === 'asc' ? '↑' : '↓'}</span>
                <span className="truncate">
                  {sortOrder === 'asc' ? pickText('Rastuće', 'Ascending') : pickText('Opadajuće', 'Descending')}
                </span>
              </button>
              <select
                value={sortBy}
                onChange={(e) => { haptic.lightTap(); setSortBy(e.target.value as 'dueDate' | 'priority' | 'createdAt' | 'title'); }}
                aria-label={pickText('Sortiraj po', 'Sort by')}
                className={controlCls}
              >
                <option value="dueDate">{t('tasks.deadline')}</option>
                <option value="priority">{t('tasks.priority')}</option>
                <option value="createdAt">{t('tasks.created')}</option>
                <option value="title">{t('tasks.alphabetical')}</option>
              </select>
              <select
                value={priorityFilter}
                onChange={(e) => { haptic.lightTap(); setPriorityFilter(e.target.value as Priority | 'all'); }}
                aria-label={pickText('Prioritet', 'Priority')}
                className={controlCls}
              >
                <option value="all">{t('tasks.allPriorities')}</option>
                <option value="urgent">{t('tasks.urgent')}</option>
                <option value="high">{t('tasks.high')}</option>
                <option value="medium">{t('tasks.medium')}</option>
                <option value="low">{t('tasks.low')}</option>
              </select>
              <select
                value={categoryFilter}
                onChange={(e) => { haptic.lightTap(); setCategoryFilter(e.target.value); }}
                aria-label={pickText('Kategorija', 'Category')}
                className={controlCls}
              >
                <option value="all">{t('tasks.allDomains')}</option>
                {categories.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>

            {/* Horizontal scrollable filter chips & tools */}
            <div className="-mx-1 px-1 flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-0.5">
              {[
                { id: 'all', label: t('tasks.allTasks'), count: tasks.length },
                { id: 'pending', label: t('tasks.pending'), count: pendingCount },
                { id: 'today', label: t('tasks.dueToday'), count: todayCount },
                { id: 'overdue', label: t('home.overdue'), count: overdueCount },
                { id: 'completed', label: t('tasks.done'), count: completedCount }
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => { haptic.lightTap(); setStatusFilter(item.id as FilterStatus); }}
                  className={`chip shrink-0 whitespace-nowrap min-h-8 ${isLight ? 'chip-light' : 'chip-dark'} ${statusFilter === item.id ? 'active' : ''}`}
                >
                  {item.label}
                  <span className={`text-[10px] ${statusFilter === item.id ? 'opacity-70' : 'opacity-50'}`}>{item.count}</span>
                </button>
              ))}

              {onToggleHouseTasks && (
                <button
                  type="button"
                  onClick={() => { haptic.lightTap(); onToggleHouseTasks(); }}
                  title={showHouseTasks ? pickText('Sakrij kućne smene iz liste', 'Hide house shifts from list') : pickText('Prikaži kućne smene u listi', 'Show house shifts in list')}
                  className={`chip shrink-0 whitespace-nowrap min-h-8 ${isLight ? 'chip-light' : 'chip-dark'} ${showHouseTasks ? 'active' : 'opacity-60'}`}
                >
                  <Home className="w-3 h-3" />
                  {pickText('Kućne', 'House')}
                  <span className={`text-[10px] ${showHouseTasks ? 'opacity-70' : 'opacity-50'}`}>{houseTaskCount}</span>
                </button>
              )}

              <div className={`w-px h-4 shrink-0 mx-0.5 ${isLight ? 'bg-black/[0.08]' : 'bg-white/10'}`} />

              {/* Group By */}
              <select
                value={groupBy}
                onChange={(e) => { haptic.lightTap(); setGroupBy(e.target.value as TaskFilters['groupBy']); }}
                aria-label={pickText('Grupisanje', 'Grouping')}
                className={`${inputCls} shrink-0 min-h-8 py-1 pl-2 pr-1 rounded-lg text-[10px] font-semibold focus:outline-none cursor-pointer`}
              >
                <option value="date">{pickText('Grupiši: Datum', 'Group: Date')}</option>
                <option value="priority">{pickText('Grupiši: Prioritet', 'Group: Priority')}</option>
                <option value="category">{pickText('Grupiši: Kategorija', 'Group: Category')}</option>
                <option value="none">{pickText('Bez grupa', 'No Groups')}</option>
              </select>

              {/* Bulk Mode Toggle */}
              <button
                type="button"
                onClick={() => { haptic.lightTap(); onToggleBulkMode(); }}
                className={`shrink-0 whitespace-nowrap min-h-8 px-2.5 py-1 rounded-lg text-[10px] font-semibold transition-all ${
                  bulkMode
                    ? 'bg-[#c6a667]/15 text-[#7a6233]'
                    : isLight ? 'bg-black/[0.04] text-stone-600 hover:bg-black/[0.07]' : 'bg-white/[0.05] text-white/55 hover:bg-white/[0.08]'
                }`}
              >
                {bulkMode ? `✓ ${selectedTasks.size} ${pickText('izabrano', 'selected')}` : pickText('Izaberi', 'Select')}
              </button>

              {/* Keyboard Shortcuts */}
              <button
                type="button"
                onClick={() => { haptic.lightTap(); setShowShortcuts(!showShortcuts); }}
                aria-label={pickText('Prečice na tastaturi', 'Keyboard shortcuts')}
                title={pickText('Prečice na tastaturi', 'Keyboard shortcuts')}
                className={`shrink-0 min-h-8 min-w-8 px-2 py-1 rounded-lg text-[10px] font-semibold transition-all ${
                  showShortcuts
                    ? 'bg-[#c6a667]/15 text-[#7a6233]'
                    : isLight ? 'bg-black/[0.04] text-stone-600 hover:bg-black/[0.07]' : 'bg-white/[0.05] text-white/55 hover:bg-white/[0.08]'
                }`}
              >
                ⌨️
              </button>

              {completedCount > 0 && (
                <button
                  type="button"
                  onClick={onClearCompleted}
                  className={`shrink-0 whitespace-nowrap min-h-8 ml-auto chip ${isLight ? 'text-[#a83a2e] hover:bg-[#c24b3e]/5' : 'text-[#c24b3e] hover:bg-[#c24b3e]/10'}`}
                >
                  <Trash2 className="w-3 h-3" />
                  {pickText(`Počisti završene (${completedCount})`, `Clear Done (${completedCount})`)}
                </button>
              )}
            </div>
          </div>

          {/* Keyboard Shortcuts Panel */}
          <AnimatePresence>
            {showShortcuts && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className={`overflow-hidden rounded-2xl border ${isLight ? 'bg-white border-black/[0.05]' : 'bg-white/[0.03] border-white/[0.06]'}`}
              >
                <div className="p-4">
                  <h4 className={`text-xs font-bold mb-3 ${isLight ? 'text-stone-700' : 'text-white/75'}`}>
                    {pickText('Prečice na tastaturi', 'Keyboard Shortcuts')}
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { key: 'N', action: pickText('Novi zadatak', 'New task') },
                      { key: '/', action: pickText('Pretraga', 'Search') },
                      { key: 'B', action: pickText('Grupni režim', 'Bulk mode') },
                      { key: 'Esc', action: pickText('Zatvori', 'Close') },
                      { key: '1-5', action: pickText('Promeni prikaz', 'Switch view') },
                      { key: 'D', action: pickText('Promeni sortiranje', 'Toggle sort') },
                    ].map(s => (
                      <div key={s.key} className="flex items-center gap-2">
                        <kbd className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${isLight ? 'bg-black/[0.05] text-stone-600' : 'bg-white/10 text-white/60'}`}>
                          {s.key}
                        </kbd>
                        <span className={`text-[10px] ${isLight ? 'text-stone-500' : 'text-white/45'}`}>{s.action}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Bulk Operations Toolbar — iznad mobilne navigacije */}
          <AnimatePresence>
            {bulkMode && selectedTasks.size > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 20 }}
                className={`fixed bottom-[calc(6.25rem+var(--safe-bottom,0px)+0.5rem)] left-1/2 -translate-x-1/2 z-[55] max-w-[calc(100vw-1.5rem)] overflow-x-auto scrollbar-none flex items-center gap-1.5 px-3 py-2 rounded-xl shadow-lg border ${
                  isLight ? 'bg-white border-black/[0.08]' : 'bg-[#191817] border-white/10'
                }`}
              >
                <span className={`text-xs font-medium mr-1 whitespace-nowrap ${isLight ? 'text-stone-700' : 'text-white/75'}`}>
                  {selectedTasks.size} {pickText('izabrano', 'selected')}
                </span>
                <button
                  type="button"
                  onClick={onSelectAll}
                  className={`shrink-0 whitespace-nowrap min-h-8 px-2 py-1 rounded-lg text-[10px] font-medium ${isLight ? 'bg-black/[0.04] text-stone-600' : 'bg-white/10 text-white/60'}`}
                >
                  {selectedTasks.size === filteredTasks.length ? pickText('Poništi izbor', 'Deselect All') : pickText('Izaberi sve', 'Select All')}
                </button>
                <button
                  type="button"
                  onClick={onBulkComplete}
                  className={`shrink-0 whitespace-nowrap min-h-8 px-2 py-1 rounded-lg text-[10px] font-medium ${isLight ? 'bg-[#c6a667]/15 text-[#7a6233]' : 'bg-[#c6a667]/10 text-[#c6a667]'}`}
                >
                  ✓ {pickText('Završi', 'Complete')}
                </button>
                <div className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setBulkPriorityOpen(v => !v)}
                    aria-expanded={bulkPriorityOpen}
                    className={`whitespace-nowrap min-h-8 px-2 py-1 rounded-lg text-[10px] font-medium ${isLight ? 'bg-black/[0.04] text-stone-600' : 'bg-white/10 text-white/60'}`}
                  >
                    {pickText('Prioritet', 'Priority')} ▾
                  </button>
                  {bulkPriorityOpen && (
                    <div className={`absolute bottom-full left-0 mb-1 p-1 rounded-lg shadow-lg border z-10 ${
                      isLight ? 'bg-white border-black/[0.08]' : 'bg-[#191817] border-white/10'
                    }`}>
                      {(['urgent', 'high', 'medium', 'low'] as Priority[]).map(p => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => { onBulkChangePriority(p); setBulkPriorityOpen(false); }}
                          className={`block w-full text-left px-3 py-1.5 rounded text-[10px] font-semibold whitespace-nowrap ${
                            isLight ? 'text-stone-700 hover:bg-black/[0.04]' : 'text-white/70 hover:bg-white/5'
                          }`}
                        >
                          {t(p === 'urgent' ? 'tasks.urgent' : p === 'high' ? 'tasks.high' : p === 'medium' ? 'tasks.medium' : 'tasks.low')}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onBulkDelete}
                  className={`shrink-0 whitespace-nowrap min-h-8 px-2 py-1 rounded-lg text-[10px] font-medium ${isLight ? 'bg-[#c24b3e]/8 text-[#a83a2e]' : 'bg-[#c24b3e]/10 text-[#c24b3e]'}`}
                >
                  {pickText('Obriši', 'Delete')}
                </button>
                <button
                  type="button"
                  onClick={() => { setBulkPriorityOpen(false); onToggleBulkMode(); }}
                  className={`shrink-0 whitespace-nowrap min-h-8 px-2 py-1 rounded-lg text-[10px] font-medium ${isLight ? 'bg-black/[0.04] text-stone-600' : 'bg-white/10 text-white/60'}`}
                >
                  {pickText('Otkaži', 'Cancel')}
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Grouped Task List */}
          <div className="space-y-4 stagger-children">
            {filteredTasks.length === 0 ? (
              <div className={`p-10 text-center rounded-2xl border ${isLight ? 'bg-white border-black/[0.05]' : 'bg-white/[0.02] border-white/[0.06]'}`}>
                <Inbox className={`w-12 h-12 mx-auto mb-3 ${isLight ? 'text-stone-300' : 'text-white/15'}`} />
                <p className={`text-base font-medium mb-1 ${isLight ? 'text-stone-800' : 'text-white/70'}`}>
                  {t('tasks.noTasks')}
                </p>
                <p className={`text-xs mb-4 ${isLight ? 'text-stone-500' : 'text-white/40'}`}>
                  {searchQuery
                    ? pickText('Pokušaj drugi pojam za pretragu.', 'Try a different search term.')
                    : pickText('Napravi prvi zadatak da počneš.', 'Create your first task to get started.')}
                </p>
                {!searchQuery && (
                  <button
                    type="button"
                    onClick={onNewTask}
                    className="px-5 py-2.5 rounded-full bg-[#c6a667] text-[#14120e] font-semibold text-xs hover:bg-[#d0b078] active:scale-95 transition-all"
                  >
                    {pickText('Napravi zadatak', 'Create Task')}
                  </button>
                )}
              </div>
            ) : (
              (() => {
                // Smart grouping logic
                if (groupBy === 'none') {
                  return (
                    <div className="space-y-2">
                      <AnimatePresence mode="popLayout">
                        {filteredTasks.map(renderTaskCard)}
                      </AnimatePresence>
                    </div>
                  );
                }

                // Group by priority
                if (groupBy === 'priority') {
                  const priorityGroups = [
                    { id: 'urgent', label: t('tasks.urgent'), color: 'red', tasks: filteredTasks.filter(t => t.priority === 'urgent') },
                    { id: 'high', label: t('tasks.high'), color: 'amber', tasks: filteredTasks.filter(t => t.priority === 'high') },
                    { id: 'medium', label: t('tasks.medium'), color: 'blue', tasks: filteredTasks.filter(t => t.priority === 'medium') },
                    { id: 'low', label: t('tasks.low'), color: 'green', tasks: filteredTasks.filter(t => t.priority === 'low') },
                  ].filter(g => g.tasks.length > 0);

                  return priorityGroups.map(group => (
                    <div key={group.id} className="space-y-2">
                      <div className="task-section-header">
                        <span className="task-section-dot" style={{
                          backgroundColor: group.color === 'red' ? '#c24b3e'
                            : group.color === 'amber' ? '#c6a667'
                            : group.color === 'blue' ? '#6e8ca0'
                            : '#7f9c78'
                        }} />
                        <span className={isLight ? 'text-stone-600' : 'text-white/55'}>{group.label}</span>
                        <span className={`task-section-count ${isLight ? 'text-stone-400' : 'text-white/35'}`}>{group.tasks.length}</span>
                      </div>
                      <div className="space-y-2">
                        <AnimatePresence mode="popLayout">
                          {group.tasks.map(renderTaskCard)}
                        </AnimatePresence>
                      </div>
                    </div>
                  ));
                }

                // Group by category
                if (groupBy === 'category') {
                  const catGroups = categories
                    .map(c => ({ id: c.id, label: c.name, color: c.color, tasks: filteredTasks.filter(t => t.categoryId === c.id) }))
                    .filter(g => g.tasks.length > 0);
                  const ungrouped = filteredTasks.filter(t => !categories.find(c => c.id === t.categoryId));
                  if (ungrouped.length > 0) {
                    catGroups.push({ id: 'none', label: pickText('Bez kategorije', 'Uncategorized'), color: '#9ca3af', tasks: ungrouped });
                  }

                  return catGroups.map(group => (
                    <div key={group.id} className="space-y-2">
                      <div className="task-section-header">
                        <span className="task-section-dot" style={{ backgroundColor: group.color }} />
                        <span className={isLight ? 'text-stone-600' : 'text-white/55'}>{group.label}</span>
                        <span className={`task-section-count ${isLight ? 'text-stone-400' : 'text-white/35'}`}>{group.tasks.length}</span>
                      </div>
                      <div className="space-y-2">
                        <AnimatePresence mode="popLayout">
                          {group.tasks.map(renderTaskCard)}
                        </AnimatePresence>
                      </div>
                    </div>
                  ));
                }

                // Default: group by date
                return groupedTasks.map((group) => (
                  <div key={group.id} className="space-y-2">
                    <div className="task-section-header">
                      <span className="task-section-dot" style={{
                        backgroundColor: group.color === 'red' ? '#c24b3e'
                          : group.color === 'amber' ? '#c6a667'
                          : group.color === 'blue' ? '#6e8ca0'
                          : group.color === 'green' ? '#7f9c78'
                          : '#6b675f'
                      }} />
                      <span className={isLight ? 'text-stone-600' : 'text-white/55'}>{dateGroupLabel(group)}</span>
                      <span className={`task-section-count ${isLight ? 'text-stone-400' : 'text-white/35'}`}>{group.tasks.length}</span>
                    </div>
                    <div className="space-y-2">
                      <AnimatePresence mode="popLayout">
                        {group.tasks.map(renderTaskCard)}
                      </AnimatePresence>
                    </div>
                  </div>
                ));
              })()
            )}
          </div>
        </div>
      )}

      {/* Kanban View */}
      {subView === 'kanban' && (
        <Suspense fallback={loadingFallback}>
          <KanbanBoard
            tasks={tasks}
            categories={categories}
            theme={theme}
            onToggleComplete={(id) => {
              const task = tasks.find(t => t.id === id);
              if (task) onToggleComplete(task);
            }}
            onEditTask={onEditTask}
            onMoveTask={onMoveTask}
          />
        </Suspense>
      )}

      {/* Calendar View */}
      {subView === 'calendar' && (
        <Suspense fallback={loadingFallback}>
          <FullCalendar
            tasks={tasks}
            categories={categories}
            theme={theme}
            onEditTask={onEditTask}
            onToggleComplete={(id) => {
              const task = tasks.find(t => t.id === id);
              if (task) onToggleComplete(task);
            }}
            house={houseState}
            workouts={workouts}
            onToggleHouseShift={(taskId, key) => {
              const shift = houseState.shifts.find(x => x.taskId === taskId && x.key === key);
              if (shift?.status === 'done') uncompleteShift(taskId, key);
              else completeShift(taskId, key);
            }}
          />
        </Suspense>
      )}

      {/* Stats Panel */}
      {isStatsOpen && (
        <Suspense fallback={loadingFallback}>
          <TaskStats tasks={tasks} theme={theme} />
        </Suspense>
      )}

      {/* Templates Panel */}
      {isTemplatesOpen && (
        <Suspense fallback={loadingFallback}>
          <TaskTemplates
            theme={theme}
            categories={categories}
            onUseTemplate={onUseTemplate}
            onClose={() => setIsTemplatesOpen(false)}
          />
        </Suspense>
      )}

      {/* Matrix View */}
      {subView === 'matrix' && (
        <Suspense fallback={loadingFallback}>
          <EisenhowerMatrix
            tasks={tasks}
            categories={categories}
            theme={theme}
            onToggleComplete={onToggleComplete}
            onEditTask={onEditTask}
            onMoveQuadrant={onMoveQuadrant}
            onOpenNewTask={onNewTask}
          />
        </Suspense>
      )}

      {/* Groups View */}
      {subView === 'groups' && (
        <Suspense fallback={loadingFallback}>
          {!currentUser || (currentUser as AuthUser).isGuest ? (
            <div className={`text-center py-16 rounded-2xl border ${theme === 'light' ? 'bg-white border-stone-200' : 'bg-white/5 border-white/10'}`}>
              <Users className={`w-16 h-16 mx-auto mb-4 ${theme === 'light' ? 'text-stone-300' : 'text-white/20'}`} />
              <h2 className={`text-xl font-bold mb-2 ${theme === 'light' ? 'text-stone-900' : 'text-white'}`}>Grupe</h2>
              <p className={`text-sm mb-4 ${theme === 'light' ? 'text-stone-500' : 'text-white/50'}`}>Prijavi se da napraviš i pridružiš se grupama.</p>
              <button
                onClick={onOpenAuthModal}
                className="px-6 py-3 rounded-xl bg-[#c6a667] text-[#14120e] font-semibold text-sm hover:bg-[#d0b078] active:scale-95 transition-all cursor-pointer"
              >
                Prijavi se
              </button>
            </div>
          ) : selectedGroup ? (
            <GroupTasksView
              theme={theme}
              group={selectedGroup}
              currentUser={currentUser as AuthUser}
              onBack={() => setSelectedGroup(null)}
              onOpenHouse={openHouse}
            />
          ) : (
            <GroupsManager
              theme={theme}
              currentUser={currentUser as AuthUser}
              groups={userGroups}
              onSelectGroup={setSelectedGroup}
              onOpenHouse={openHouse}
              onCreateHouse={createHouse}
              onJoinHouse={joinHouse}
              onLeaveHouse={leaveHouse}
              hasHouse={!!houseId}
            />
          )}
        </Suspense>
      )}

      {/* House View — Kuća: zadaci po smeni, lista za kupovinu, troškovi, bodovi */}
      {subView === 'house' && (
        <Suspense fallback={loadingFallback}>
          <HouseView theme={theme} onNotify={onHouseNotify} onOpenGroups={() => setSubView('groups')} />
        </Suspense>
      )}
    </div>
  );
}
