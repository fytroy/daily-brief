import { useState, type FormEvent } from 'react';
import { Check, Play, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { TaskItem } from '../types';

interface TasksCardProps {
  tasks: TaskItem[];
  compact?: boolean;
  activeFocusTaskId?: string | null;
  onAdd: (text: string) => void;
  onToggle: (id: string) => void;
  onDelete: (id: string) => void;
  onStartFocus: (task: TaskItem) => void;
}

const MAX_TASKS = 3;

export function TasksCard({
  tasks,
  compact = false,
  activeFocusTaskId = null,
  onAdd,
  onToggle,
  onDelete,
  onStartFocus,
}: TasksCardProps) {
  const [draft, setDraft] = useState('');
  const completedCount = tasks.filter((t) => t.done).length;
  const allDone = tasks.length > 0 && completedCount === tasks.length;

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || tasks.length >= MAX_TASKS) return;
    onAdd(trimmed);
    setDraft('');
  }

  return (
    <section className={`glass-card ${compact ? 'is-compact' : ''}`} aria-labelledby="tasks-heading">
      <div className="card-header">
        <div className="card-title-row">
          <h2 id="tasks-heading" className="card-title">
            Top 3 Tasks
          </h2>
          {allDone && (
            <span className="badge badge--success">
              <Sparkles size={12} aria-hidden="true" />
              All clear
            </span>
          )}
        </div>
        <span className="card-meta tabular">
          {completedCount}/{Math.max(tasks.length, MAX_TASKS)}
        </span>
      </div>

      <ul className="task-list">
        {tasks.map((task, index) => {
          const isFocused = activeFocusTaskId === task.id;
          return (
            <li
              key={task.id}
              className={`task-row ${task.done ? 'is-done' : ''} ${isFocused ? 'is-focused' : ''}`}
            >
              <button
                type="button"
                className="task-check-btn"
                onClick={() => onToggle(task.id)}
                aria-pressed={task.done}
                aria-label={`Mark "${task.text}" as ${task.done ? 'not done' : 'done'}`}
              >
                <span className={`check-circle ${task.done ? 'is-checked' : ''}`}>
                  {task.done ? (
                    <Check size={14} strokeWidth={2.75} aria-hidden="true" />
                  ) : (
                    <span className="task-slot-num">{index + 1}</span>
                  )}
                </span>
                <span className="task-text">{task.text}</span>
              </button>

              {!task.done && (
                <button
                  type="button"
                  className={`icon-btn icon-btn--subtle ${isFocused ? 'is-focus-active' : ''}`}
                  onClick={() => onStartFocus(task)}
                  aria-label={`Start focus timer for "${task.text}"`}
                  title="Focus timer"
                >
                  <Play size={14} aria-hidden="true" />
                </button>
              )}

              <button
                type="button"
                className="icon-btn icon-btn--subtle"
                onClick={() => onDelete(task.id)}
                aria-label={`Remove "${task.text}"`}
              >
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ul>

      {tasks.length < MAX_TASKS ? (
        <form className="task-add-form" onSubmit={handleSubmit}>
          <input
            type="text"
            className="text-input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={`Add focus task #${tasks.length + 1}…`}
            maxLength={120}
            aria-label="New top priority task"
          />
          <button
            type="submit"
            className="pill-btn pill-btn--accent"
            disabled={!draft.trim()}
            aria-label="Add task"
          >
            <Plus size={16} aria-hidden="true" />
            <span>Add</span>
          </button>
        </form>
      ) : (
        !compact && (
          <p className="card-footnote">
            Tap ▶ on any task to launch a 25m focus session.
          </p>
        )
      )}
    </section>
  );
}
