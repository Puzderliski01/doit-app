/**
 * DoIT — Features/Tasks (hook)
 *
 * Filteri, pretraga, sortiranje, bulk/shortcut stanje i izvedeni task memo-i
 * izdvojeni iz App.tsx:
 *  - state: searchQuery, statusFilter, priorityFilter, categoryFilter, sortBy,
 *    sortOrder, recurringBanner, bulkMode, selectedTasks, groupBy, showShortcuts
 *  - mergedTasks (lični + group taskovi + kućne smene kad je uključeno), homeTasks (za brojače),
 *    filteredTasks (search/priority/category/status + sort), groupedTasks,
 *    categoriesMap, pendingCount/overdueCount/todayCount
 */
import { useMemo, useState } from 'react';
import type {
  Category,
  FilterStatus,
  Group,
  GroupTask,
  Priority,
  Task,
  UserProfile,
} from '../../types';
import { isOverdue, isDueToday, isDueThisWeek } from '../../utils/dateHelpers';
import { groupTasksBySection } from '../../utils/taskHelpers';

export interface UseTaskFiltersOptions {
  tasks: Task[];
  allGroupTasks: GroupTask[];
  userGroups: Group[];
  userProfile: UserProfile;
  categories: Category[];
  /** Virtualni kućni zadaci (današnje smene) — prikazuju se kad `showHouseTasksInList !== false`. */
  houseTasks?: Task[];
}

function groupTaskToTask(gt: GroupTask, userGroups: Group[]): Task {
  const group = userGroups.find(g => g.id === gt.groupId);
  return {
    id: gt.id,
    title: gt.title,
    description: gt.description || '',
    priority: gt.priority,
    categoryId: gt.categoryId || '',
    completed: gt.completed,
    completedAt: gt.completedAt,
    createdAt: gt.createdAt,
    dueDate: gt.dueDate,
    estimatedMinutes: gt.estimatedMinutes || 30,
    recurring: gt.recurring || { type: 'none' },
    subtasks: gt.subtasks || [],
    tags: gt.tags || [],
    reminderEmail: '',
    reminderMinutesBefore: 30,
    reminderSent: false,
    isImportant: gt.isUrgent || gt.priority === 'urgent' || gt.priority === 'high',
    isUrgent: gt.isUrgent || gt.priority === 'urgent',
    order: gt.order || 0,
    groupId: gt.groupId,
    groupName: group?.name || 'Group',
    groupColor: group?.color || '#f97316',
    createdByName: gt.createdByName,
  };
}

export function useTaskFilters({
  tasks,
  allGroupTasks,
  userGroups,
  userProfile,
  categories,
  houseTasks = [],
}: UseTaskFiltersOptions) {
  // Filters and Search State
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<Priority | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'dueDate' | 'priority' | 'createdAt' | 'title'>('dueDate');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [recurringBanner, setRecurringBanner] = useState<string | null>(null);

  // Task page innovations
  const [bulkMode, setBulkMode] = useState(false);
  const [selectedTasks, setSelectedTasks] = useState<Set<string>>(new Set());
  const [groupBy, setGroupBy] = useState<'date' | 'priority' | 'category' | 'none'>('date');
  const [showShortcuts, setShowShortcuts] = useState(false);

  // Merge group tasks + virtual house shifts when the matching setting is enabled
  const mergedTasks = useMemo(() => {
    const showGroups = userProfile.showGroupTasksInList !== false;
    const showHouse = userProfile.showHouseTasksInList !== false;
    const groupTasks = showGroups ? allGroupTasks.map(gt => groupTaskToTask(gt, userGroups)) : [];
    const house = showHouse ? houseTasks : [];
    if (groupTasks.length === 0 && house.length === 0) return tasks;
    return [...tasks, ...groupTasks, ...house];
  }, [tasks, allGroupTasks, userProfile.showGroupTasksInList, userProfile.showHouseTasksInList, userGroups, houseTasks]);

  // Home tasks: merged for home screen when enabled (house shifts follow the list toggle)
  const homeTasks = useMemo(() => {
    const showGroups = userProfile.showGroupTasksOnHome !== false;
    const showHouse = userProfile.showHouseTasksInList !== false;
    const groupTasks = showGroups ? allGroupTasks.map(gt => groupTaskToTask(gt, userGroups)) : [];
    const house = showHouse ? houseTasks : [];
    if (groupTasks.length === 0 && house.length === 0) return tasks;
    return [...tasks, ...groupTasks, ...house];
  }, [tasks, allGroupTasks, userProfile.showGroupTasksOnHome, userProfile.showHouseTasksInList, userGroups, houseTasks]);

  // Filtered & Sorted Tasks
  const filteredTasks = useMemo(() => {
    return mergedTasks.filter((task) => {
      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesTitle = task.title.toLowerCase().includes(q);
        const matchesDesc = (task.description || '').toLowerCase().includes(q);
        const matchesTag = task.tags.some(t => t.toLowerCase().includes(q));
        if (!matchesTitle && !matchesDesc && !matchesTag) return false;
      }

      // Priority
      if (priorityFilter !== 'all' && task.priority !== priorityFilter) {
        return false;
      }

      // Category
      if (categoryFilter !== 'all' && task.categoryId !== categoryFilter) {
        return false;
      }

      // Status
      if (statusFilter === 'pending' && task.completed) return false;
      if (statusFilter === 'completed' && !task.completed) return false;
      if (statusFilter === 'today' && (!isDueToday(task.dueDate) || task.completed)) return false;
      if (statusFilter === 'upcoming' && (!isDueThisWeek(task.dueDate) || task.completed)) return false;
      if (statusFilter === 'overdue' && !isOverdue(task.dueDate, task.completed)) return false;

      return true;
    }).sort((a, b) => {
      let comparison = 0;
      if (sortBy === 'dueDate') {
        comparison = new Date(a.dueDate || 0).getTime() - new Date(b.dueDate || 0).getTime();
      } else if (sortBy === 'priority') {
        const rank: Record<Priority, number> = { urgent: 4, high: 3, medium: 2, low: 1 };
        comparison = rank[b.priority] - rank[a.priority];
      } else if (sortBy === 'createdAt') {
        comparison = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      } else if (sortBy === 'title') {
        comparison = a.title.localeCompare(b.title);
      }
      return sortOrder === 'asc' ? comparison : -comparison;
    });
  }, [mergedTasks, searchQuery, priorityFilter, categoryFilter, statusFilter, sortBy, sortOrder]);

  const groupedTasks = useMemo(() => groupTasksBySection(filteredTasks), [filteredTasks]);

  const categoriesMap = useMemo(() => {
    return new Map(categories.map(c => [c.id, c]));
  }, [categories]);

  const pendingCount = homeTasks.filter(t => !t.completed).length;
  const overdueCount = homeTasks.filter(t => isOverdue(t.dueDate, t.completed)).length;
  const todayCount = homeTasks.filter(t => isDueToday(t.dueDate) && !t.completed).length;

  return {
    searchQuery, setSearchQuery,
    statusFilter, setStatusFilter,
    priorityFilter, setPriorityFilter,
    categoryFilter, setCategoryFilter,
    sortBy, setSortBy,
    sortOrder, setSortOrder,
    recurringBanner, setRecurringBanner,
    bulkMode, setBulkMode,
    selectedTasks, setSelectedTasks,
    groupBy, setGroupBy,
    showShortcuts, setShowShortcuts,
    mergedTasks,
    filteredTasks,
    groupedTasks,
    categoriesMap,
    pendingCount,
    overdueCount,
    todayCount,
    houseTaskCount: houseTasks.length,
  };
}
