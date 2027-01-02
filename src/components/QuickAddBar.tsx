import React, { useState, useEffect, useRef } from 'react';
import { Priority, RecurringType, Category } from '../types';
import {
  Calendar,
  Repeat,
  Folder,
  Clock,
  ArrowRight,
  Layers
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { haptic } from '../utils/haptics';
import { formatISODateInput } from '../utils/dateHelpers';
import { pickText, t } from '../i18n';

interface QuickAddBarProps {
  categories: Category[];
  theme: 'dark' | 'light';
  onAddTask: (data: {
    title: string;
    priority: Priority;
    categoryId: string;
    dueDate: string;
    recurringType: RecurringType;
    reminderEmail?: string;
  }) => void;
  onOpenFullModal?: () => void;
}

const PRIORITY_COLORS: Record<Priority, string> = {
  urgent: '#c24b3e',
  high: '#c6a667',
  medium: '#6e8ca0',
  low: '#7f9c78',
};

const PRIORITY_LABEL_KEYS: Record<Priority, 'tasks.urgent' | 'tasks.high' | 'tasks.medium' | 'tasks.low'> = {
  urgent: 'tasks.urgent',
  high: 'tasks.high',
  medium: 'tasks.medium',
  low: 'tasks.low',
};

const RECURRING_OPTIONS: { value: RecurringType; sr: string; en: string }[] = [
  { value: 'none', sr: 'Bez ponavljanja', en: 'No Repeat' },
  { value: 'daily', sr: 'Dnevno', en: 'Daily' },
  { value: 'weekdays', sr: 'Radnim danima', en: 'Weekdays' },
  { value: 'weekly', sr: 'Nedeljno', en: 'Weekly' },
  { value: 'monthly', sr: 'Mesečno', en: 'Monthly' },
];

export const QuickAddBar: React.FC<QuickAddBarProps> = ({
  categories,
  theme,
  onAddTask,
  onOpenFullModal,
}) => {
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<Priority>('high');
  const [categoryId, setCategoryId] = useState<string>(categories[0]?.id || 'cat-work');
  const [recurringType, setRecurringType] = useState<RecurringType>('none');
  const [dueOption, setDueOption] = useState<'today' | 'tomorrow' | 'nextWeek' | 'custom'>('today');
  const [customDate] = useState('');
  const [isExpanded, setIsExpanded] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (categories.length > 0 && !categories.find(c => c.id === categoryId)) {
      setCategoryId(categories[0].id);
    }
  }, [categories]);

  const getComputedDueDate = (): string => {
    const now = new Date();
    if (dueOption === 'today') {
      now.setHours(18, 0, 0, 0);
      return formatISODateInput(now);
    } else if (dueOption === 'tomorrow') {
      now.setDate(now.getDate() + 1);
      now.setHours(12, 0, 0, 0);
      return formatISODateInput(now);
    } else if (dueOption === 'nextWeek') {
      now.setDate(now.getDate() + 7);
      now.setHours(9, 0, 0, 0);
      return formatISODateInput(now);
    } else if (dueOption === 'custom' && customDate) {
      return customDate;
    }
    return formatISODateInput(now);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    haptic.mediumClick();
    onAddTask({
      title: title.trim(),
      priority,
      categoryId,
      dueDate: getComputedDueDate(),
      recurringType
    });

    setTitle('');
    setIsExpanded(false);
  };

  const isLight = theme === 'light';
  const optionCls = isLight ? 'bg-white text-stone-900' : 'bg-[#111] text-white';
  const dueLabel = (opt: 'today' | 'tomorrow' | 'nextWeek') =>
    opt === 'today'
      ? pickText('Danas', 'Today')
      : opt === 'tomorrow'
        ? pickText('Sutra', 'Tomorrow')
        : pickText('Za 7 dana', 'Next wk');

  return (
    <motion.div
      layout
      className={`w-full rounded-xl border transition-all overflow-hidden ${
        isLight
          ? 'bg-white border-black/[0.05]'
          : 'bg-white/[0.025] border-white/[0.06]'
      }`}
    >
      <form onSubmit={handleSubmit} className="p-3">
        {/* Main Input Row */}
        <div className="flex items-center gap-2.5">
          {/* Priority Dot */}
          <motion.button
            type="button"
            onClick={() => {
              haptic.lightTap();
              const priorities: Priority[] = ['urgent', 'high', 'medium', 'low'];
              const idx = priorities.indexOf(priority);
              setPriority(priorities[(idx + 1) % 4]);
            }}
            className="shrink-0 w-6 h-6 min-h-6 rounded-full flex items-center justify-center transition-all active:scale-90"
            style={{ boxShadow: `inset 0 0 0 4px ${PRIORITY_COLORS[priority]}` }}
            title={`${pickText('Prioritet', 'Priority')}: ${t(PRIORITY_LABEL_KEYS[priority])}`}
            aria-label={`${pickText('Prioritet', 'Priority')}: ${t(PRIORITY_LABEL_KEYS[priority])}`}
          />

          <input
            ref={inputRef}
            id="quick-add-input"
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (!isExpanded && e.target.value.length > 0) {
                setIsExpanded(true);
              }
            }}
            onFocus={() => setIsExpanded(true)}
            placeholder={t('tasks.newTask')}
            className={`flex-1 min-w-0 min-h-9 bg-transparent text-sm font-medium focus:outline-none placeholder:font-normal ${
              isLight
                ? 'text-stone-900 placeholder:text-stone-400'
                : 'text-white placeholder:text-white/30'
            }`}
          />

          <button
            id="btn-quick-add-submit"
            type="submit"
            disabled={!title.trim()}
            className="shrink-0 h-9 min-h-9 px-3.5 rounded-lg bg-[#c6a667] disabled:opacity-25 disabled:cursor-not-allowed text-[#14120e] hover:bg-[#d0b078] font-semibold text-xs flex items-center gap-1.5 active:scale-95 transition-all cursor-pointer"
          >
            <span>{pickText('Dodaj', 'Add')}</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        {/* Expanded Controls */}
        <AnimatePresence>
          {isExpanded && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className={`mt-3 pt-3 border-t space-y-3 ${isLight ? 'border-black/[0.06]' : 'border-white/[0.07]'}`}>
                {/* Due Date + Recurring + Category */}
                <div className="flex flex-wrap items-center gap-2">
                  {/* Due Date Chips */}
                  <div className={`flex items-center gap-0.5 p-0.5 rounded-lg border min-h-9 ${isLight ? 'bg-black/[0.02] border-black/[0.06]' : 'bg-white/[0.02] border-white/[0.06]'}`}>
                    <Clock className={`w-3 h-3 ml-1.5 shrink-0 ${isLight ? 'text-stone-400' : 'text-white/35'}`} />
                    {(['today', 'tomorrow', 'nextWeek'] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => { haptic.lightTap(); setDueOption(opt); }}
                        className={`px-2 min-h-7 py-1 rounded-md text-[10px] font-semibold uppercase tracking-[0.05em] transition-all cursor-pointer whitespace-nowrap ${
                          dueOption === opt
                            ? 'bg-[#c6a667] text-[#14120e]'
                            : isLight ? 'text-stone-500 hover:text-stone-800' : 'text-white/45 hover:text-white/70'
                        }`}
                      >
                        {dueLabel(opt)}
                      </button>
                    ))}
                  </div>

                  {/* Recurring */}
                  <div className={`flex items-center gap-1 px-2 min-h-9 rounded-lg border ${isLight ? 'bg-black/[0.02] border-black/[0.06]' : 'bg-white/[0.02] border-white/[0.06]'}`}>
                    <Repeat className={`w-3 h-3 shrink-0 ${isLight ? 'text-stone-400' : 'text-white/35'}`} />
                    <select
                      value={recurringType}
                      onChange={(e) => { haptic.lightTap(); setRecurringType(e.target.value as RecurringType); }}
                      aria-label={pickText('Ponavljanje', 'Repeat')}
                      className={`min-h-7 bg-transparent text-[10px] font-semibold uppercase tracking-wider focus:outline-none cursor-pointer ${
                        isLight ? 'text-stone-600' : 'text-white/65'
                      }`}
                    >
                      {RECURRING_OPTIONS.map(opt => (
                        <option key={opt.value} value={opt.value} className={optionCls}>
                          {pickText(opt.sr, opt.en)}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Category */}
                  <div className={`flex items-center gap-1 px-2 min-h-9 rounded-lg border min-w-0 max-w-[170px] ${isLight ? 'bg-black/[0.02] border-black/[0.06]' : 'bg-white/[0.02] border-white/[0.06]'}`}>
                    <Folder className={`w-3 h-3 shrink-0 ${isLight ? 'text-stone-400' : 'text-white/35'}`} />
                    <select
                      value={categoryId}
                      onChange={(e) => { haptic.lightTap(); setCategoryId(e.target.value); }}
                      aria-label={t('tasks.selectCategory')}
                      className={`min-h-7 min-w-0 max-w-[130px] bg-transparent text-[10px] font-semibold uppercase tracking-wider focus:outline-none cursor-pointer truncate ${
                        isLight ? 'text-stone-600' : 'text-white/65'
                      }`}
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id} className={optionCls}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Bottom Row: More Details + Collapse */}
                <div className="flex items-center justify-between gap-2">
                  {onOpenFullModal && (
                    <button
                      type="button"
                      onClick={() => { haptic.lightTap(); onOpenFullModal(); }}
                      className={`flex items-center gap-1.5 min-h-8 text-[11px] font-semibold transition-colors cursor-pointer ${
                        isLight ? 'text-stone-500 hover:text-[#7a6233]' : 'text-white/40 hover:text-[#c6a667]'
                      }`}
                    >
                      <Layers className="w-3 h-3" />
                      {pickText('Više detalja', 'More details')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsExpanded(false)}
                    className={`min-h-8 text-[11px] font-semibold transition-colors cursor-pointer ${
                      isLight ? 'text-stone-500 hover:text-stone-700' : 'text-white/40 hover:text-white/65'
                    }`}
                  >
                    {pickText('Skupi', 'Collapse')}
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </form>
    </motion.div>
  );
};
