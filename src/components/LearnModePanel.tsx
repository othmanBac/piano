import React, { useMemo, useState } from 'react';
import { Award, CheckCircle2, Play, RotateCcw, Sparkles, Volume2 } from 'lucide-react';
import { ALL_88_KEYS } from '../data/musicTheory';
import { PIANO_LESSONS } from '../data/songs';
import { DifficultyLevel, LearnProgress, LessonExercise } from '../types/piano';
import { SheetMusicStrip } from './SheetMusicStrip';

interface LearnModePanelProps {
  activeLesson: LessonExercise | null;
  lessonStep: number;
  progress: LearnProgress;
  quizTargetMidi: number | null;
  quizStreak: number;
  sessionAccuracyPct: number;
  onStartLesson: (lesson: LessonExercise) => void;
  onStopLesson: () => void;
  onResetProgress: () => void;
  onStartNoteQuiz: () => void;
  onStopNoteQuiz: () => void;
  onPlayReferenceNotes: (midis: number[]) => void;
  onOpenFallingNotesPractice: () => void;
}

export const LearnModePanel: React.FC<LearnModePanelProps> = React.memo(({
  activeLesson,
  lessonStep,
  progress,
  quizTargetMidi,
  quizStreak,
  sessionAccuracyPct,
  onStartLesson,
  onStopLesson,
  onResetProgress,
  onStartNoteQuiz,
  onStopNoteQuiz,
  onPlayReferenceNotes,
  onOpenFallingNotesPractice,
}) => {
  const [levelFilter, setLevelFilter] = useState<'All' | DifficultyLevel>('All');

  const filteredLessons = useMemo(
    () =>
      levelFilter === 'All'
        ? PIANO_LESSONS
        : PIANO_LESSONS.filter((l) => l.level === levelFilter),
    [levelFilter]
  );

  const currentTargets =
    activeLesson && lessonStep < activeLesson.targetSequence.length
      ? activeLesson.targetSequence[lessonStep]
      : [];

  const targetLabels = currentTargets
    .map((m) => ALL_88_KEYS.find((k) => k.midi === m)?.note ?? String(m))
    .join(' + ');

  const quizKey = quizTargetMidi !== null ? ALL_88_KEYS.find((k) => k.midi === quizTargetMidi) : null;
  const staffTargets = currentTargets.length > 0 ? currentTargets : quizTargetMidi !== null ? [quizTargetMidi] : [];

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left 7 cols: Curriculum & Lessons */}
      <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318] lg:col-span-7">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-serif text-xl font-semibold text-stone-900 dark:text-[#F4EFE6]" style={{ fontFamily: 'var(--font-display)' }}>
              Interactive Piano Tutor
            </h3>
            <p className="text-xs text-stone-500 dark:text-[#9A9284]">
              Step-by-step guided notes, chords, scales, sheet reading, and accuracy tracking
            </p>
          </div>

          <div className="flex flex-wrap gap-1 rounded-lg bg-stone-100 p-1 dark:bg-[#0B0C10]">
            {(['All', 'Beginner', 'Intermediate', 'Advanced'] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setLevelFilter(lvl)}
                className={`min-h-[32px] rounded-md px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  levelFilter === lvl
                    ? 'bg-white text-stone-900 shadow-sm dark:bg-[#E5A93C] dark:text-[#090A0D]'
                    : 'text-stone-600 dark:text-[#A89F91]'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {filteredLessons.map((lesson) => {
            const isCompleted = progress.completedLessonIds.includes(lesson.id);
            const isActive = activeLesson?.id === lesson.id;
            return (
              <button
                key={lesson.id}
                type="button"
                onClick={() => onStartLesson(lesson)}
                className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition-colors ${
                  isActive
                    ? 'border-amber-600 bg-amber-50 dark:border-[#E5A93C] dark:bg-[#E5A93C]/15'
                    : 'border-stone-200 bg-stone-50 hover:bg-stone-100 dark:border-white/10 dark:bg-[#0B0C10] dark:hover:bg-white/[0.04]'
                }`}
              >
                <div>
                  <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-medium text-stone-500 dark:text-[#9A9284]">
                    <span>
                      {lesson.level} · {lesson.category}
                    </span>
                    {isCompleted && (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    )}
                  </div>
                  <div className="text-sm font-semibold text-stone-900 dark:text-[#F4EFE6]">
                    {lesson.title}
                  </div>
                  <p className="mt-1 text-xs text-stone-600 dark:text-[#A89F91]">
                    {lesson.description}
                  </p>
                </div>

                <div className="mt-3 flex items-center justify-between text-xs font-medium text-amber-700 dark:text-[#F5C76B]">
                  <span>{isActive ? 'In Progress' : 'Start Exercise'}</span>
                  <span className="font-mono tabular-nums text-[11px] text-stone-500">
                    {lesson.targetSequence.length} steps
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Practice History */}
        {progress.history.length > 0 && (
          <div className="mt-5 border-t border-stone-200 pt-3 dark:border-white/8">
            <div className="mb-2 text-xs font-semibold text-stone-700 dark:text-[#C9C0B1]">
              Recent Practice History
            </div>
            <div className="max-h-36 divide-y divide-stone-200 overflow-y-auto rounded-lg border border-stone-200 bg-stone-50 dark:divide-white/8 dark:border-white/10 dark:bg-[#0B0C10]">
              {progress.history.slice(0, 8).map((item) => (
                <div key={item.id} className="flex items-center justify-between px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <span className="font-medium text-stone-900 dark:text-[#F4EFE6]">
                      {item.title}
                    </span>
                    <span className="ml-2 text-[11px] text-stone-500 dark:text-[#8E867A]">
                      {new Date(item.date).toLocaleDateString()}
                    </span>
                  </div>
                  <span className="font-mono font-semibold tabular-nums text-amber-700 dark:text-[#F5C76B]">
                    {item.accuracyPct}% acc
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Right 5 cols: Live Grand Staff, Progress, Active Coach & Note Quiz */}
      <div className="space-y-4 lg:col-span-5">
        <SheetMusicStrip targetMidis={staffTargets} />

        {/* Progress & Accuracy */}
        <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318]">
          <div className="mb-3 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-800 dark:text-[#F4EFE6]">
              <Award className="h-4 w-4 text-amber-600 dark:text-[#E5A93C]" />
              Progress & Accuracy
            </span>
            <button
              type="button"
              onClick={onResetProgress}
              className="inline-flex items-center gap-1 text-xs text-stone-500 hover:text-stone-900 dark:text-[#9A9284] dark:hover:text-[#F4EFE6]"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          </div>

          <div className="grid grid-cols-4 gap-2 text-center">
            <div className="rounded-lg border border-stone-200 bg-stone-50 p-2 dark:border-white/8 dark:bg-[#0B0C10]">
              <div className="font-mono text-base font-bold tabular-nums text-stone-900 dark:text-[#F4EFE6]">
                {progress.completedLessonIds.length}/{PIANO_LESSONS.length}
              </div>
              <div className="text-[10px] text-stone-500 dark:text-[#9A9284]">Lessons</div>
            </div>
            <div className="rounded-lg border border-stone-200 bg-stone-50 p-2 dark:border-white/8 dark:bg-[#0B0C10]">
              <div className="font-mono text-base font-bold tabular-nums text-stone-900 dark:text-[#F4EFE6]">
                {progress.totalNotesHit}
              </div>
              <div className="text-[10px] text-stone-500 dark:text-[#9A9284]">Notes</div>
            </div>
            <div className="rounded-lg border border-stone-200 bg-stone-50 p-2 dark:border-white/8 dark:bg-[#0B0C10]">
              <div className="font-mono text-base font-bold tabular-nums text-amber-600 dark:text-[#F5C76B]">
                {progress.bestStreak}
              </div>
              <div className="text-[10px] text-stone-500 dark:text-[#9A9284]">Streak</div>
            </div>
            <div className="rounded-lg border border-stone-200 bg-stone-50 p-2 dark:border-white/8 dark:bg-[#0B0C10]">
              <div className="font-mono text-base font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                {sessionAccuracyPct}%
              </div>
              <div className="text-[10px] text-stone-500 dark:text-[#9A9284]">Accuracy</div>
            </div>
          </div>
        </div>

        {/* Active Guided Coach or Note Quiz */}
        {activeLesson ? (
          <div className="rounded-xl border border-amber-500/40 bg-amber-50/70 p-4 dark:border-[#E5A93C]/40 dark:bg-[#E5A93C]/10">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold text-amber-900 dark:text-[#F5C76B]">
                Active Lesson · Step {Math.min(lessonStep + 1, activeLesson.targetSequence.length)} of{' '}
                {activeLesson.targetSequence.length}
              </span>
              <button
                type="button"
                onClick={onStopLesson}
                className="rounded px-2 py-1 text-xs font-medium text-stone-700 hover:bg-black/10 dark:text-[#E6DFD3]"
              >
                Exit
              </button>
            </div>
            <h4 className="font-serif text-lg font-semibold text-stone-900 dark:text-[#F4EFE6]" style={{ fontFamily: 'var(--font-display)' }}>
              {activeLesson.title}
            </h4>
            <p className="mt-1 text-xs text-stone-700 dark:text-[#C9C0B1]">{activeLesson.hintText}</p>

            <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-white/90 px-3 py-2.5 dark:bg-[#0B0C10]">
              <div>
                <div className="text-[11px] text-stone-500 dark:text-[#9A9284]">
                  Play highlighted key(s)
                </div>
                <div className="font-mono text-base font-bold text-stone-900 dark:text-[#F5C76B]">
                  {targetLabels || 'Completed!'}
                </div>
              </div>
              {currentTargets.length > 0 && (
                <button
                  type="button"
                  onClick={() => onPlayReferenceNotes(currentTargets)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-md bg-amber-600 px-3 text-xs font-semibold text-white dark:bg-[#E5A93C] dark:text-[#090A0D]"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  Hear Target
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-stone-200 bg-white p-4 dark:border-white/10 dark:bg-[#111318]">
            <div className="mb-2 flex items-center justify-between">
              <div>
                <h4 className="font-serif text-lg font-semibold text-stone-900 dark:text-[#F4EFE6]" style={{ fontFamily: 'var(--font-display)' }}>
                  Note Sight & Ear Quiz
                </h4>
                <p className="text-xs text-stone-500 dark:text-[#9A9284]">
                  Identify notes on the grand staff and keyboard
                </p>
              </div>
              {quizTargetMidi !== null && (
                <span className="font-mono text-xs font-semibold tabular-nums text-amber-600 dark:text-[#F5C76B]">
                  Streak: {quizStreak}
                </span>
              )}
            </div>

            {quizKey ? (
              <div className="mt-3 flex items-center justify-between rounded-lg border border-stone-200 bg-stone-50 px-3.5 py-3 dark:border-white/10 dark:bg-[#0B0C10]">
                <div>
                  <div className="text-[11px] text-stone-500 dark:text-[#9A9284]">Find & play</div>
                  <div className="font-mono text-2xl font-bold text-stone-900 dark:text-[#F5C76B]">
                    {quizKey.note}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => onPlayReferenceNotes([quizKey.midi])}
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-stone-300 px-3 text-xs font-medium text-stone-800 dark:border-white/12 dark:text-[#E6DFD3]"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    Hear
                  </button>
                  <button
                    type="button"
                    onClick={onStopNoteQuiz}
                    className="min-h-[38px] rounded-lg bg-stone-200 px-3 text-xs font-medium text-stone-800 dark:bg-white/10 dark:text-[#F4EFE6]"
                  >
                    Stop
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={onStartNoteQuiz}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-amber-600 px-4 text-xs font-semibold text-white dark:bg-[#E5A93C] dark:text-[#090A0D]"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Start Note Quiz
                </button>
                <button
                  type="button"
                  onClick={onOpenFallingNotesPractice}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-stone-300 px-4 text-xs font-medium text-stone-800 hover:bg-stone-100 dark:border-white/12 dark:text-[#E6DFD3] dark:hover:bg-white/[0.06]"
                >
                  <Play className="h-3.5 w-3.5" />
                  Falling Notes Practice
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
});
