/**
 * DoIT — Features/Tasks (view)
 *
 * Tasks view: sub-tabovi (Lista / Kanban / Kalendar / Matrica / Grupe), filteri,
 * sortiranje, bulk operacije, brzi unos, predlošci i statistika.
 * Svo stanje i akcije dolaze iz `useTasks` (App) — view samo renderuje.
 */
import React, { lazy, Suspense } from 'react';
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
import { t } from '../../i18n';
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

  // Kuća je grupa tipa 'house' — Groups tab je povezuje sa cloud kućom.
  const { s: houseState, houseId, createHouse, joinHouse, leaveHouse, completeShift, uncompleteShift } = useHouse();
  const openHouse = () => {
    setSelectedGroup(null);
    setSubView('house');
  };

  return (
    <div className="space-y-5">
      {/* Sub-view Toggle */}
      <div className="tab-group">
        {[
          { id: 'list' as const, label: t('tasks.taskList'), icon: <CheckSquare className="w-3.5 h-3.5" /> },
          { id: 'kanban' as const, label: 'Board', icon: <LayoutGrid className="w-3.5 h-3.5" /> },
          { id: 'calendar' as const, label: 'Calendar', icon: <Calendar className="w-3.5 h-3.5" /> },
          { id: 'matrix' as const, label: t('tasks.priorityMatrix'), icon: <LayoutGrid className="w-3.5 h-3.5" /> },
          { id: 'groups' as const, label: t('nav.groups'), icon: <Users className="w-3.5 h-3.5" /> },
          { id: 'house' as const, label: 'Kuća', icon: <Home className="w-3.5 h-3.5" /> },
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => { haptic.lightTap(); setSubView(tab.id); }}
            className={`tab-item ${subView === tab.id ? 'active' : ''}`}
          >
            {tab.icon}
            <span className="hidden sm:inline">{tab.label}</span>
          </button>
        ))}
        {/* Stats & Templates buttons */}
        <button
          onClick={() => { haptic.lightTap(); setIsStatsOpen(!isStatsOpen); }}
          className={`p-2 rounded-lg transition-all ${
            isStatsOpen
              ? 'bg-[#c6a667]/12 text-[#c6a667]'
              : isLight ? 'text-gray-400 hover:text-gray-600' : 'text-white/25 hover:text-white/50'
          }`}
          title="Task Statistics"
        >
          <BarChart3 className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => { haptic.lightTap(); setIsTemplatesOpen(!isTemplatesOpen); }}
          className={`p-2 rounded-lg transition-all ${
            isTemplatesOpen
              ? 'bg-[#c6a667]/12 text-[#c6a667]'
              : isLight ? 'text-gray-400 hover:text-gray-600' : 'text-white/25 hover:text-white/50'
          }`}
          title="Task Templates"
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

          {/* Hero Stats */}
          <div className={`flex gap-2 overflow-x-auto pb-1 ${isLight ? 'bg-black/[0.015]' : 'bg-white/[0.02]'} rounded-xl px-2 py-1`}>
            {[
              { value: tasks.length, label: 'Total' },
              { value: pendingCount, label: 'Pending' },
              { value: todayCount, label: 'Today' },
              { value: overdueCount, label: 'Overdue' },
              { value: tasks.filter(t => t.completed).length, label: 'Done' },
            ].map((stat) => (
              <div key={stat.label} className="hero-stat shrink-0">
                <span className={`hero-stat-value ${stat.label === 'Overdue' && stat.value > 0 ? 'text-[#c24b3e]' : isLight ? 'text-gray-900' : 'text-white'}`}>{stat.value}</span>
                <span className={`hero-stat-label ${isLight ? 'text-gray-500' : 'text-white/40'}`}>{stat.label}</span>
              </div>
            ))}
          </div>

          {/* Search & Filter Row */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className={`w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 ${isLight ? 'text-gray-400' : 'text-white/40'}`} />
                <input
                  id="main-search-input"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('tasks.searchPlaceholder')}
                  className={`w-full pl-10 pr-4 py-2.5 rounded-xl text-xs sm:text-sm font-medium focus:outline-none transition-all ${isLight ? 'input-light' : 'input-dark'}`}
                />
              </div>
              <div className="flex items-center gap-2">
                {/* Sort Order Toggle */}
                <button
                  onClick={() => { haptic.lightTap(); setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc'); }}
                  className={`p-2 rounded-xl transition-all ${isLight ? 'input-light hover:bg-gray-100' : 'input-dark hover:bg-white/[0.06]'}`}
                  title={sortOrder === 'asc' ? 'Ascending' : 'Descending'}
                >
                  {sortOrder === 'asc' ? '↑' : '↓'}
                </button>
                <select
                  value={sortBy}
                  onChange={(e) => { haptic.lightTap(); setSortBy(e.target.value as 'dueDate' | 'priority' | 'createdAt' | 'title'); }}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold focus:outline-none cursor-pointer ${isLight ? 'input-light' : 'input-dark'}`}
                >
                  <option value="dueDate">{t('tasks.deadline')}</option>
                  <option value="priority">{t('tasks.priority')}</option>
                  <option value="createdAt">{t('tasks.created')}</option>
                  <option value="title">Title</option>
                </select>
                <select
                  value={priorityFilter}
                  onChange={(e) => { haptic.lightTap(); setPriorityFilter(e.target.value as Priority | 'all'); }}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold focus:outline-none cursor-pointer ${isLight ? 'input-light' : 'input-dark'}`}
                >
                  <option value="all">All</option>
                  <option value="urgent">Urgent</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
                {/* Category Filter */}
                <select
                  value={categoryFilter}
                  onChange={(e) => { haptic.lightTap(); setCategoryFilter(e.target.value); }}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold focus:outline-none cursor-pointer ${isLight ? 'input-light' : 'input-dark'}`}
                >
                  <option value="all">All Cats</option>
                  {categories.map(c => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Filter Chips + Group By + Bulk Mode */}
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all', label: t('tasks.allTasks'), count: tasks.length },
                { id: 'pending', label: t('tasks.pending'), count: pendingCount },
                { id: 'today', label: t('tasks.dueToday'), count: todayCount },
                { id: 'overdue', label: t('home.overdue'), count: overdueCount },
                { id: 'completed', label: t('tasks.done'), count: tasks.filter(task => task.completed).length }
              ].map((item) => (
                <button
                  key={item.id}
                  onClick={() => { haptic.lightTap(); setStatusFilter(item.id as FilterStatus); }}
                  className={`chip ${isLight ? 'chip-light' : 'chip-dark'} ${statusFilter === item.id ? 'active' : ''}`}
                >
                  {item.label}
                  <span className={`text-[10px] ${statusFilter === item.id ? 'opacity-70' : 'opacity-50'}`}>{item.count}</span>
                </button>
              ))}

              {onToggleHouseTasks && (
                <button
                  onClick={() => { haptic.lightTap(); onToggleHouseTasks(); }}
                  title={showHouseTasks ? 'Sakrij kućne smene iz liste' : 'Prikaži kućne smene u listi'}
                  className={`chip ${isLight ? 'chip-light' : 'chip-dark'} ${showHouseTasks ? 'active' : 'opacity-60'}`}
                >
                  <Home className="w-3 h-3" />
                  Kućne
                  <span className={`text-[10px] ${showHouseTasks ? 'opacity-70' : 'opacity-50'}`}>{houseTaskCount}</span>
                </button>
              )}

              <div className="w-px h-4 bg-gray-200 dark:bg-white/10 mx-1" />

              {/* Group By */}
              <select
                value={groupBy}
                onChange={(e) => { haptic.lightTap(); setGroupBy(e.target.value as any); }}
                className={`px-2 py-1 rounded-lg text-[10px] font-semibold focus:outline-none cursor-pointer ${isLight ? 'bg-gray-100 text-gray-500' : 'bg-white/5 text-white/40'}`}
              >
                <option value="date">Group: Date</option>
                <option value="priority">Group: Priority</option>
                <option value="category">Group: Category</option>
                <option value="none">No Groups</option>
              </select>

              {/* Bulk Mode Toggle */}
              <button
                onClick={() => { haptic.lightTap(); onToggleBulkMode(); }}
                className={`px-2 py-1 rounded-lg text-[10px] font-semibold transition-all ${
                  bulkMode
                    ? 'bg-[#c6a667]/15 text-[#c6a667]'
                    : isLight ? 'bg-gray-100 text-gray-500 hover:bg-gray-200' : 'bg-white/5 text-white/40 hover:bg-white/10'
                }`}
              >
                {bulkMode ? `✓ ${selectedTasks.size} selected` : 'Select'}
              </button>

              {/* Keyboard Shortcuts */}
              <button
                onClick={() => { haptic.lightTap(); setShowShortcuts(!showShortcuts); }}
                className={`px-2 py-1 rounded-lg text-[10px] font-semibold transition-all ${
                  isLight ? 'bg-gray-100 text-gray-500 hover:bg-gray-200' : 'bg-white/5 text-white/40 hover:bg-white/10'
                }`}
                title="Keyboard shortcuts"
              >
                ⌨️
              </button>

              {tasks.filter(t => t.completed).length > 0 && (
                <button
                  onClick={onClearCompleted}
                  className={`ml-auto chip ${isLight ? 'text-[#a83a2e] hover:bg-[#c24b3e]/5' : 'text-[#c24b3e] hover:bg-[#c24b3e]/10'}`}
                >
                  <Trash2 className="w-3 h-3" />
                  Clear Done ({tasks.filter(t => t.completed).length})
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
                className={`overflow-hidden rounded-2xl ${isLight ? 'bg-white shadow-sm' : 'bg-white/[0.04]'}`}
              >
                <div className="p-4">
                  <h4 className={`text-xs font-bold mb-3 ${isLight ? 'text-gray-700' : 'text-white/70'}`}>Keyboard Shortcuts</h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { key: 'N', action: 'New task' },
                      { key: '/', action: 'Search' },
                      { key: 'B', action: 'Bulk mode' },
                      { key: 'Esc', action: 'Close' },
                      { key: '1-5', action: 'Switch view' },
                      { key: 'D', action: 'Toggle sort' },
                    ].map(s => (
                      <div key={s.key} className="flex items-center gap-2">
                        <kbd className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-bold ${isLight ? 'bg-gray-100 text-gray-600' : 'bg-white/10 text-white/60'}`}>
                          {s.key}
                        </kbd>
                        <span className={`text-[10px] ${isLight ? 'text-gray-500' : 'text-white/40'}`}>{s.action}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Bulk Operations Toolbar */}
          <AnimatePresence>
            {bulkMode && selectedTasks.size > 0 && (
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 20 }}
                className={`fixed bottom-24 left-1/2 -translate-x-1/2 z-[55] flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg ${
                  isLight ? 'bg-white border border-black/[0.06]' : 'bg-[#191817] border border-white/10'
                }`}
              >
                <span className={`text-xs font-medium mr-2 ${isLight ? 'text-gray-700' : 'text-white/70'}`}>
                  {selectedTasks.size} selected
                </span>
                <button onClick={onSelectAll} className={`px-2 py-1 rounded-lg text-[10px] font-medium ${isLight ? 'bg-black/[0.04] text-gray-600' : 'bg-white/10 text-white/60'}`}>
                  {selectedTasks.size === filteredTasks.length ? 'Deselect All' : 'Select All'}
                </button>
                <button onClick={onBulkComplete} className={`px-2 py-1 rounded-lg text-[10px] font-medium ${isLight ? 'bg-[#c6a667]/12 text-[#7a6233]' : 'bg-[#c6a667]/10 text-[#c6a667]'}`}>
                  ✓ Complete
                </button>
                <div className="relative group">
                  <button className={`px-2 py-1 rounded-lg text-[10px] font-medium ${isLight ? 'bg-black/[0.04] text-gray-600' : 'bg-white/10 text-white/60'}`}>
                    Priority ▾
                  </button>
                  <div className="absolute bottom-full left-0 mb-1 hidden group-hover:block">
                    <div className={`p-1 rounded-lg shadow-lg ${isLight ? 'bg-white border border-black/[0.08]' : 'bg-[#191817] border border-white/10'}`}>
                      {(['urgent', 'high', 'medium', 'low'] as Priority[]).map(p => (
                        <button key={p} onClick={() => onBulkChangePriority(p)} className={`block w-full text-left px-3 py-1.5 rounded text-[10px] font-semibold uppercase ${isLight ? 'hover:bg-gray-100' : 'hover:bg-white/5'}`}>
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <button onClick={onBulkDelete} className={`px-2 py-1 rounded-lg text-[10px] font-medium ${isLight ? 'bg-[#c24b3e]/8 text-[#a83a2e]' : 'bg-[#c24b3e]/10 text-[#c24b3e]'}`}>
                  Delete
                </button>
                <button onClick={onToggleBulkMode} className={`px-2 py-1 rounded-lg text-[10px] font-medium ${isLight ? 'bg-black/[0.04] text-gray-600' : 'bg-white/10 text-white/60'}`}>
                  Cancel
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Grouped Task List */}
          <div className="space-y-5 stagger-children">
            {filteredTasks.length === 0 ? (
              <div className={`p-12 text-center rounded-2xl ${isLight ? 'bg-gray-50' : 'bg-white/[0.02]'}`}>
                <Inbox className={`w-16 h-16 mx-auto mb-4 ${isLight ? 'text-gray-200' : 'text-white/10'}`} />
                <p className={`text-base font-bold mb-1 ${isLight ? 'text-gray-700' : 'text-white/60'}`}>No tasks found</p>
                <p className={`text-xs mb-4 ${isLight ? 'text-gray-400' : 'text-white/30'}`}>
                  {searchQuery ? 'Try a different search term' : 'Create your first task to get started'}
                </p>
                {!searchQuery && (
                  <button
                    onClick={onNewTask}
                    className="px-5 py-2.5 rounded-full bg-[#c6a667] text-[#14120e] font-semibold text-xs hover:bg-[#d0b078] active:scale-95 transition-all"
                  >
                    Create Task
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
                        {filteredTasks.map((task) => (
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
                        ))}
                      </AnimatePresence>
                    </div>
                  );
                }

                // Group by priority
                if (groupBy === 'priority') {
                  const priorityGroups = [
                    { id: 'urgent', label: 'Urgent', color: 'red', tasks: filteredTasks.filter(t => t.priority === 'urgent') },
                    { id: 'high', label: 'High', color: 'amber', tasks: filteredTasks.filter(t => t.priority === 'high') },
                    { id: 'medium', label: 'Medium', color: 'blue', tasks: filteredTasks.filter(t => t.priority === 'medium') },
                    { id: 'low', label: 'Low', color: 'green', tasks: filteredTasks.filter(t => t.priority === 'low') },
                  ].filter(g => g.tasks.length > 0);

                  return priorityGroups.map(group => (
                    <div key={group.id} className="space-y-2">
                      <div className="task-section-header">
                        <span className={`task-section-dot`} style={{
                          backgroundColor: group.color === 'red' ? '#c24b3e'
                            : group.color === 'amber' ? '#c6a667'
                            : group.color === 'blue' ? '#6e8ca0'
                            : '#7f9c78'
                        }} />
                        <span className={isLight ? 'text-gray-600' : 'text-white/50'}>{group.label}</span>
                        <span className={`task-section-count ${isLight ? 'text-gray-400' : 'text-white/30'}`}>{group.tasks.length}</span>
                      </div>
                      <div className="space-y-2">
                        <AnimatePresence mode="popLayout">
                          {group.tasks.map((task) => (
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
                          ))}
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
                  if (ungrouped.length > 0) catGroups.push({ id: 'none', label: 'Uncategorized', color: '#9ca3af', tasks: ungrouped });

                  return catGroups.map(group => (
                    <div key={group.id} className="space-y-2">
                      <div className="task-section-header">
                        <span className="task-section-dot" style={{ backgroundColor: group.color }} />
                        <span className={isLight ? 'text-gray-600' : 'text-white/50'}>{group.label}</span>
                        <span className={`task-section-count ${isLight ? 'text-gray-400' : 'text-white/30'}`}>{group.tasks.length}</span>
                      </div>
                      <div className="space-y-2">
                        <AnimatePresence mode="popLayout">
                          {group.tasks.map((task) => (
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
                          ))}
                        </AnimatePresence>
                      </div>
                    </div>
                  ));
                }

                // Default: group by date (existing)
                return groupedTasks.map((group) => (
                  <div key={group.id} className="space-y-2">
                    <div className="task-section-header">
                      <span className={`task-section-dot`} style={{
                        backgroundColor: group.color === 'red' ? '#c24b3e'
                          : group.color === 'amber' ? '#c6a667'
                          : group.color === 'blue' ? '#6e8ca0'
                          : group.color === 'green' ? '#7f9c78'
                          : '#6b675f'
                      }} />
                      <span className={isLight ? 'text-gray-600' : 'text-white/50'}>{group.label}</span>
                      <span className={`task-section-count ${isLight ? 'text-gray-400' : 'text-white/30'}`}>{group.tasks.length}</span>
                    </div>
                    <div className="space-y-2">
                      <AnimatePresence mode="popLayout">
                        {group.tasks.map((task) => (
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
                        ))}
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
        <Suspense fallback={<div className="flex items-center justify-center p-12"><div className="text-sm text-neutral-400 dark:text-neutral-500">Loading...</div></div>}>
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
        <Suspense fallback={<div className="flex items-center justify-center p-12"><div className="text-sm text-neutral-400 dark:text-neutral-500">Loading...</div></div>}>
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
        <Suspense fallback={<div className="flex items-center justify-center p-12"><div className="text-sm text-neutral-400 dark:text-neutral-500">Loading...</div></div>}>
          <TaskStats tasks={tasks} theme={theme} />
        </Suspense>
      )}

      {/* Templates Panel */}
      {isTemplatesOpen && (
        <Suspense fallback={<div className="flex items-center justify-center p-12"><div className="text-sm text-neutral-400 dark:text-neutral-500">Loading...</div></div>}>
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
        <Suspense fallback={<div className="flex items-center justify-center p-12"><div className="text-sm text-neutral-400 dark:text-neutral-500">Loading...</div></div>}>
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
        <Suspense fallback={<div className="flex items-center justify-center p-12"><div className="text-sm text-neutral-400 dark:text-neutral-500">Loading...</div></div>}>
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
        <Suspense fallback={<div className="flex items-center justify-center p-12"><div className="text-sm text-neutral-400 dark:text-neutral-500">Loading...</div></div>}>
          <HouseView theme={theme} onNotify={onHouseNotify} onOpenGroups={() => setSubView('groups')} />
        </Suspense>
      )}
    </div>
  );
}
