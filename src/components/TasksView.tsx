import React, { useState } from 'react';
import { AlarmClock, Bell, Check, CheckSquare, FileText, Plus, Trash2 } from 'lucide-react';
import { AlarmItem, NoteItem, ReminderItem, TaskItem } from '../types';
import { formatRelativeDate } from '../lib/storage';

interface TasksViewProps {
  tasks: TaskItem[];
  notes: NoteItem[];
  reminders: ReminderItem[];
  alarms: AlarmItem[];
  onAddTask: (title: string, priority: 'low' | 'normal' | 'high') => void;
  onToggleTask: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onAddNote: (title: string, content: string) => void;
  onDeleteNote: (id: string) => void;
  onAddReminder: (title: string, dueTime: string) => void;
  onToggleReminder: (id: string) => void;
  onDeleteReminder: (id: string) => void;
  onAddAlarm: (time: string, label: string) => void;
  onToggleAlarm: (id: string) => void;
  onDeleteAlarm: (id: string) => void;
}

type SectionTab = 'tasks' | 'alarms' | 'reminders' | 'notes';

export const TasksView: React.FC<TasksViewProps> = ({
  tasks,
  notes,
  reminders,
  alarms,
  onAddTask,
  onToggleTask,
  onDeleteTask,
  onAddNote,
  onDeleteNote,
  onAddReminder,
  onToggleReminder,
  onDeleteReminder,
  onAddAlarm,
  onToggleAlarm,
  onDeleteAlarm,
}) => {
  const [section, setSection] = useState<SectionTab>('tasks');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskPriority, setTaskPriority] = useState<'low' | 'normal' | 'high'>('normal');
  const [alarmTime, setAlarmTime] = useState('07:00');
  const [alarmLabel, setAlarmLabel] = useState('');
  const [remTitle, setRemTitle] = useState('');
  const [remDue, setRemDue] = useState('Today · 6:00 PM');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteContent, setNoteContent] = useState('');

  const tabs: Array<{ id: SectionTab; label: string; count: number; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'tasks', label: 'Tasks', count: tasks.filter((t) => !t.completed).length, icon: CheckSquare },
    { id: 'alarms', label: 'Alarms', count: alarms.filter((a) => a.enabled).length, icon: AlarmClock },
    { id: 'reminders', label: 'Reminders', count: reminders.filter((r) => !r.completed).length, icon: Bell },
    { id: 'notes', label: 'Notes', count: notes.length, icon: FileText },
  ];

  return (
    <div className="h-full overflow-y-auto px-4 pt-4 pb-8 sm:px-6 lg:px-10">
      <div className="mx-auto max-w-4xl space-y-5">
        <div>
          <h1 className="font-display text-2xl font-semibold text-slate-900 dark:text-white sm:text-3xl">
            Planner
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Tasks, alarms, reminders, and notes synced with ZARA&apos;s voice commands.
          </p>
        </div>

        {/* Segmented section selector */}
        <div className="zara-glass grid grid-cols-4 gap-1.5 rounded-2xl p-1.5">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSection(tab.id)}
                className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-xs font-medium transition sm:flex-row sm:gap-2 ${
                  active
                    ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-white/5'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{tab.label}</span>
                <span className="hidden font-mono text-[11px] opacity-80 tabular-nums sm:inline">
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Tasks Section */}
        {section === 'tasks' && (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!taskTitle.trim()) return;
                onAddTask(taskTitle.trim(), taskPriority);
                setTaskTitle('');
              }}
              className="flex flex-col gap-2.5 zara-glass rounded-3xl p-4 sm:flex-row"
            >
              <input
                type="text"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="Add a new task…"
                className="min-h-[46px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-violet-500 focus:outline-none dark:border-violet-500/20 dark:bg-[#07080F] dark:text-white"
              />
              <select
                value={taskPriority}
                onChange={(e) => setTaskPriority(e.target.value as 'low' | 'normal' | 'high')}
                className="min-h-[46px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 dark:border-violet-500/20 dark:bg-[#14192C] dark:text-white"
              >
                <option value="low">Low</option>
                <option value="normal">Normal</option>
                <option value="high">High</option>
              </select>
              <button
                type="submit"
                className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-5 text-sm font-medium text-white"
              >
                <Plus className="h-4 w-4" />
                Add
              </button>
            </form>

            <div className="zara-glass divide-y divide-slate-200 rounded-3xl px-4 dark:divide-white/10">
              {tasks.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-400">No tasks yet. Add one above or ask ZARA by voice.</p>
              ) : (
                tasks.map((task) => (
                  <div key={task.id} className="flex min-h-[60px] items-center justify-between gap-3 py-3">
                    <button
                      type="button"
                      onClick={() => onToggleTask(task.id)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border transition ${
                          task.completed
                            ? 'border-violet-600 bg-violet-600 text-white'
                            : 'border-slate-300 dark:border-white/25'
                        }`}
                      >
                        {task.completed && <Check className="h-3.5 w-3.5" />}
                      </span>
                      <div className="min-w-0">
                        <div
                          className={`truncate text-sm font-medium ${
                            task.completed
                              ? 'text-slate-400 line-through'
                              : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {task.title}
                        </div>
                        <div className="text-[11px] capitalize text-slate-500 dark:text-slate-400">
                          {task.priority} priority · {formatRelativeDate(task.createdAt)}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTask(task.id)}
                      aria-label="Delete task"
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Alarms Section */}
        {section === 'alarms' && (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!alarmTime) return;
                onAddAlarm(alarmTime, alarmLabel.trim() || 'Alarm');
                setAlarmLabel('');
              }}
              className="flex flex-col gap-2.5 zara-glass rounded-3xl p-4 sm:flex-row"
            >
              <input
                type="time"
                value={alarmTime}
                onChange={(e) => setAlarmTime(e.target.value)}
                className="min-h-[46px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 font-mono text-sm text-slate-900 tabular-nums dark:border-violet-500/20 dark:bg-[#07080F] dark:text-white"
              />
              <input
                type="text"
                value={alarmLabel}
                onChange={(e) => setAlarmLabel(e.target.value)}
                placeholder="Label (e.g. Morning workout)"
                className="min-h-[46px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-violet-500 focus:outline-none dark:border-violet-500/20 dark:bg-[#07080F] dark:text-white"
              />
              <button
                type="submit"
                className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-5 text-sm font-medium text-white"
              >
                <Plus className="h-4 w-4" />
                Set Alarm
              </button>
            </form>

            <p className="text-xs text-slate-500 dark:text-slate-400">
              In-app alarms chime automatically while ZARA is open. System clock alarms while your phone sleeps require native Android APK AlarmClock intents.
            </p>

            <div className="zara-glass divide-y divide-slate-200 rounded-3xl px-4 dark:divide-white/10">
              {alarms.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-400">No alarms set yet.</p>
              ) : (
                alarms.map((alarm) => (
                  <div key={alarm.id} className="flex min-h-[68px] items-center justify-between gap-3 py-3">
                    <div>
                      <div className="font-display text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                        {alarm.time}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">{alarm.label}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onToggleAlarm(alarm.id)}
                        aria-pressed={alarm.enabled}
                        className={`relative h-7 w-12 rounded-full transition ${
                          alarm.enabled ? 'bg-violet-600' : 'bg-slate-300 dark:bg-white/15'
                        }`}
                      >
                        <span
                          className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white transition-transform ${
                            alarm.enabled ? 'translate-x-5' : ''
                          }`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAlarm(alarm.id)}
                        aria-label="Delete alarm"
                        className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Reminders Section */}
        {section === 'reminders' && (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!remTitle.trim()) return;
                onAddReminder(remTitle.trim(), remDue.trim() || 'Upcoming');
                setRemTitle('');
              }}
              className="flex flex-col gap-2.5 zara-glass rounded-3xl p-4 sm:flex-row"
            >
              <input
                type="text"
                value={remTitle}
                onChange={(e) => setRemTitle(e.target.value)}
                placeholder="Remind me to…"
                className="min-h-[46px] flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 focus:border-violet-500 focus:outline-none dark:border-violet-500/20 dark:bg-[#07080F] dark:text-white"
              />
              <input
                type="text"
                value={remDue}
                onChange={(e) => setRemDue(e.target.value)}
                placeholder="When?"
                className="min-h-[46px] rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm text-slate-900 dark:border-violet-500/20 dark:bg-[#07080F] dark:text-white sm:w-44"
              />
              <button
                type="submit"
                className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-5 text-sm font-medium text-white"
              >
                <Plus className="h-4 w-4" />
                Save
              </button>
            </form>

            <div className="zara-glass divide-y divide-slate-200 rounded-3xl px-4 dark:divide-white/10">
              {reminders.length === 0 ? (
                <p className="py-10 text-center text-sm text-slate-400">No reminders saved yet.</p>
              ) : (
                reminders.map((r) => (
                  <div key={r.id} className="flex min-h-[60px] items-center justify-between gap-3 py-3">
                    <button
                      type="button"
                      onClick={() => onToggleReminder(r.id)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border transition ${
                          r.completed ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-300 dark:border-white/25'
                        }`}
                      >
                        {r.completed && <Check className="h-3.5 w-3.5" />}
                      </span>
                      <div className="min-w-0">
                        <div className={`truncate text-sm font-medium ${r.completed ? 'text-slate-400 line-through' : 'text-slate-900 dark:text-white'}`}>
                          {r.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">{r.dueTime}</div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteReminder(r.id)}
                      aria-label="Delete reminder"
                      className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Notes Section */}
        {section === 'notes' && (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!noteTitle.trim() && !noteContent.trim()) return;
                onAddNote(noteTitle.trim() || 'Untitled note', noteContent.trim());
                setNoteTitle('');
                setNoteContent('');
              }}
              className="space-y-2.5 zara-glass rounded-3xl p-4"
            >
              <input
                type="text"
                value={noteTitle}
                onChange={(e) => setNoteTitle(e.target.value)}
                placeholder="Note title…"
                className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-sm font-medium text-slate-900 focus:border-violet-500 focus:outline-none dark:border-violet-500/20 dark:bg-[#07080F] dark:text-white"
              />
              <textarea
                rows={3}
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                placeholder="Write a note or ask ZARA to take a note by voice…"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-900 focus:border-violet-500 focus:outline-none dark:border-violet-500/20 dark:bg-[#07080F] dark:text-white"
              />
              <button
                type="submit"
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-5 text-sm font-medium text-white"
              >
                <Plus className="h-4 w-4" />
                Save Note
              </button>
            </form>

            {notes.length === 0 ? (
              <div className="zara-glass rounded-3xl py-10 text-center text-sm text-slate-400">
                No notes yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {notes.map((n) => (
                  <div
                    key={n.id}
                    className="zara-glass flex flex-col justify-between rounded-3xl p-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                          {n.title}
                        </h3>
                        <button
                          type="button"
                          onClick={() => onDeleteNote(n.id)}
                          aria-label="Delete note"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <p className="mt-1.5 whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">
                        {n.content}
                      </p>
                    </div>
                    <div className="mt-3 text-[11px] text-slate-400">{formatRelativeDate(n.createdAt)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
