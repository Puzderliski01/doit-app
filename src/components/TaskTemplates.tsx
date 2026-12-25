import React, { useState } from 'react';
import { TaskTemplate, Category } from '../types';
import { DEFAULT_TASK_TEMPLATES, createTaskFromTemplate } from '../utils/taskHelpers';
import { X, Sparkles, ChevronRight } from 'lucide-react';

interface TaskTemplatesProps {
  theme: 'dark' | 'light';
  categories: Category[];
  onUseTemplate: (task: ReturnType<typeof createTaskFromTemplate>) => void;
  onClose: () => void;
}

export const TaskTemplates: React.FC<TaskTemplatesProps> = ({
  theme,
  categories,
  onUseTemplate,
  onClose,
}) => {
  const isLight = theme === 'light';
  const [customTemplates, setCustomTemplates] = useState<TaskTemplate[]>([]);
  const allTemplates = [...DEFAULT_TASK_TEMPLATES, ...customTemplates];

  const handleUseTemplate = (template: TaskTemplate) => {
    const task = createTaskFromTemplate(template);
    onUseTemplate(task);
    onClose();
  };

  return (
    <div className={`rounded-xl border p-4 ${isLight ? 'bg-white border-black/[0.06]' : 'bg-[#191817] border-white/[0.07]'}`}>
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#c6a667]" />
          <h3 className={`font-heading text-sm font-medium ${isLight ? 'text-stone-900' : 'text-white'}`}>
            Task Templates
          </h3>
        </div>
        <button
          onClick={onClose}
          className={`p-1.5 rounded-lg transition-colors ${
            isLight ? 'text-stone-400 hover:text-stone-600' : 'text-white/30 hover:text-white/60'
          }`}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="space-y-2">
        {allTemplates.map((template) => (
          <button
            key={template.id}
            onClick={() => handleUseTemplate(template)}
            className={`w-full flex items-center gap-3 p-3 rounded-lg text-left transition-all ${
              isLight
                ? 'bg-stone-50 hover:bg-stone-100 border border-stone-100'
                : 'bg-white/[0.03] hover:bg-white/[0.05] border border-white/[0.05]'
            }`}
          >
            <span className="text-xl">{template.icon}</span>
            <div className="flex-1 min-w-0">
              <p className={`text-xs font-medium ${isLight ? 'text-stone-800' : 'text-white/90'}`}>
                {template.name}
              </p>
              <p className={`text-[10px] mt-0.5 ${isLight ? 'text-stone-400' : 'text-white/30'}`}>
                {template.description}
              </p>
              <div className="flex items-center gap-2 mt-1">
                {template.estimatedMinutes && (
                  <span className={`text-[9px] ${isLight ? 'text-stone-400' : 'text-white/30'}`}>
                    {template.estimatedMinutes}m
                  </span>
                )}
                {template.subtasks.length > 0 && (
                  <span className={`text-[9px] ${isLight ? 'text-stone-400' : 'text-white/30'}`}>
                    {template.subtasks.length} subtasks
                  </span>
                )}
                {template.recurring.type !== 'none' && (
                  <span className={`text-[9px] px-1.5 py-0.5 rounded-full ${
                    isLight ? 'bg-[#c6a667]/12 text-[#7a6233]' : 'bg-[#c6a667]/10 text-[#c6a667]'
                  }`}>
                    {template.recurring.type}
                  </span>
                )}
              </div>
            </div>
            <ChevronRight className={`w-4 h-4 shrink-0 ${isLight ? 'text-stone-300' : 'text-white/20'}`} />
          </button>
        ))}
      </div>
    </div>
  );
};
