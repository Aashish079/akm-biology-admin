'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  getTestDetail, addQuestion, deleteQuestion,
  TestDetail, TestQuestion,
} from '@/lib/api';

interface FlatLesson { id: string; label: string; }

const DIFFICULTIES = ['easy', 'moderate', 'hard'];

function TestQuestionsPageContent() {
  const searchParams = useSearchParams();
  const testId = searchParams.get('id') ?? '';

  const [test, setTest] = useState<TestDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Flat lessons from test's lessons
  const [flatLessons, setFlatLessons] = useState<FlatLesson[]>([]);

  // Add question form
  const [showAddForm, setShowAddForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [qForm, setQForm] = useState({
    question_text: '',
    hint: '',
    marks: 1,
    lesson_id: '',
    is_multiple_choice: false,
    difficulty_level: 'moderate',
    options: [
      { option_text: '', is_correct: false },
      { option_text: '', is_correct: false },
      { option_text: '', is_correct: false },
      { option_text: '', is_correct: false },
    ],
  });

  // Delete question
  const [deletingQId, setDeletingQId] = useState<string | null>(null);

  useEffect(() => { fetchTest(); }, [testId]);

  const fetchTest = async () => {
    try {
      setLoading(true);
      const res = await getTestDetail(testId);
      setTest(res.data);
      // Build flat lessons from test's lessons list
      const flat: FlatLesson[] = res.data.lessons.map((l) => ({ id: l.id, label: l.title }));
      setFlatLessons(flat);
      // Default lesson_id to first lesson if available
      if (flat.length > 0) setQForm((prev) => ({ ...prev, lesson_id: flat[0].id }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load test');
    } finally {
      setLoading(false);
    }
  };

  const handleOptionChange = (index: number, field: 'option_text' | 'is_correct', value: string | boolean) => {
    setQForm((prev) => {
      const opts = [...prev.options];
      if (field === 'is_correct') {
        // For single-choice, uncheck others
        if (!prev.is_multiple_choice) {
          opts.forEach((o, i) => { opts[i] = { ...o, is_correct: i === index ? (value as boolean) : false }; });
        } else {
          opts[index] = { ...opts[index], is_correct: value as boolean };
        }
      } else {
        opts[index] = { ...opts[index], option_text: value as string };
      }
      return { ...prev, options: opts };
    });
  };

  const addOptionRow = () => {
    setQForm((prev) => ({ ...prev, options: [...prev.options, { option_text: '', is_correct: false }] }));
  };

  const removeOptionRow = (index: number) => {
    setQForm((prev) => ({ ...prev, options: prev.options.filter((_, i) => i !== index) }));
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    const filledOptions = qForm.options.filter((o) => o.option_text.trim());
    if (filledOptions.length < 2) {
      setError('Add at least 2 options');
      return;
    }
    if (!filledOptions.some((o) => o.is_correct)) {
      setError('Mark at least one option as correct');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await addQuestion(testId, {
        question_text: qForm.question_text,
        hint: qForm.hint.trim() || undefined,
        marks: qForm.marks,
        lesson_id: qForm.lesson_id,
        no_of_options: filledOptions.length,
        is_multiple_choice: qForm.is_multiple_choice,
        difficulty_level: qForm.difficulty_level,
        options: filledOptions,
      });
      setShowAddForm(false);
      setQForm({
        question_text: '',
        hint: '',
        marks: 1,
        lesson_id: flatLessons[0]?.id || '',
        is_multiple_choice: false,
        difficulty_level: 'moderate',
        options: [
          { option_text: '', is_correct: false },
          { option_text: '', is_correct: false },
          { option_text: '', is_correct: false },
          { option_text: '', is_correct: false },
        ],
      });
      fetchTest();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add question');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteQuestion = async (qId: string) => {
    setDeletingQId(qId);
    try {
      await deleteQuestion(testId, qId);
      fetchTest();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete question');
    } finally {
      setDeletingQId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <svg className="animate-spin w-8 h-8 text-emerald-500" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      </div>
    );
  }

  if (!test) return <div className="text-red-400">{error || 'Test not found'}</div>;

  const qCount = test.questions.length;
  const qTotal = test.no_of_questions;
  const marksTotal = test.questions.reduce((s, q) => s + q.marks, 0);
  const isPublished = test.is_published;

  return (
    <div>
      {/* Back */}
      <div className="mb-4">
        <Link href="/dashboard/tests" className="text-gray-400 hover:text-white inline-flex items-center gap-2 text-sm transition-colors">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          Back to Tests
        </Link>
      </div>

      {/* Test header */}
      <div className="bg-gray-800 rounded-xl border border-gray-700 p-5 mb-6">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-bold text-white">{test.name}</h1>
              {isPublished ? (
                <span className="px-2 py-0.5 text-xs bg-emerald-500/20 text-emerald-400 rounded-full border border-emerald-500/30">Published</span>
              ) : (
                <span className="px-2 py-0.5 text-xs bg-gray-600/50 text-gray-400 rounded-full border border-gray-600">Draft</span>
              )}
            </div>
            {test.description && <p className="text-gray-400 text-sm mt-1">{test.description}</p>}
          </div>
        </div>
        <div className="flex flex-wrap gap-4 mt-3 text-sm text-gray-400">
          <span>Questions: <span className={qCount === qTotal ? 'text-emerald-400' : 'text-amber-400'}>{qCount}/{qTotal}</span></span>
          <span>Marks: <span className={Math.abs(marksTotal - test.full_marks) < 0.01 ? 'text-emerald-400' : 'text-amber-400'}>{marksTotal}/{test.full_marks}</span></span>
          <span>Pass: {test.pass_marks}</span>
          <span>Time: {test.time_minutes}m</span>
        </div>
      </div>

      {error && (
        <div className="mb-4 bg-red-500/10 border border-red-500 text-red-400 px-4 py-3 rounded-lg text-sm">{error}</div>
      )}

      {/* Questions list */}
      <div className="space-y-3 mb-6">
        {test.questions.length === 0 ? (
          <div className="bg-gray-800 rounded-xl border border-gray-700 p-8 text-center">
            <p className="text-gray-400">No questions yet. Add your first question below.</p>
          </div>
        ) : test.questions.map((q, qi) => (
          <div key={q.id} className="bg-gray-800 rounded-xl border border-gray-700 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-xs font-mono text-gray-500">Q{qi + 1}</span>
                  <span className="text-xs text-gray-500">{q.marks} mark{q.marks !== 1 ? 's' : ''}</span>
                  {q.is_multiple_choice && <span className="text-xs bg-blue-500/20 text-blue-400 px-1.5 py-0.5 rounded">Multi-select</span>}
                  {q.difficulty_level && <span className="text-xs text-gray-500">{q.difficulty_level}</span>}
                </div>
                <p className="text-white text-sm font-medium leading-snug">{q.question_text}</p>
                {q.hint && (
                  <p className="mt-1.5 text-xs text-amber-400 italic">
                    <span className="font-semibold not-italic">Hint:</span> {q.hint}
                  </p>
                )}
                <div className="mt-3 space-y-1.5">
                  {q.options.map((opt) => (
                    <div key={opt.id} className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm ${opt.is_correct ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-300' : 'bg-gray-700/60 text-gray-300'}`}>
                      {opt.is_correct ? (
                        <svg className="w-4 h-4 text-emerald-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                      ) : (
                        <div className="w-4 h-4 rounded-full border border-gray-500 flex-shrink-0" />
                      )}
                      {opt.option_text}
                    </div>
                  ))}
                </div>
              </div>
              {!isPublished && (
                <button
                  onClick={() => handleDeleteQuestion(q.id)}
                  disabled={deletingQId === q.id}
                  className="p-1.5 bg-red-500/20 text-red-400 rounded-lg hover:bg-red-500/30 transition-colors flex-shrink-0 disabled:opacity-50"
                >
                  {deletingQId === q.id ? (
                    <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                  ) : (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  )}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Add Question form */}
      {!isPublished && (
        <div className="bg-gray-800 rounded-xl border border-gray-700">
          <button
            onClick={() => setShowAddForm(!showAddForm)}
            className="w-full flex items-center justify-between px-5 py-4 text-left"
          >
            <span className="text-white font-medium flex items-center gap-2">
              <svg className="w-5 h-5 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              Add Question
            </span>
            <svg className={`w-4 h-4 text-gray-400 transition-transform ${showAddForm ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </button>

          {showAddForm && (
            <form onSubmit={handleAddQuestion} className="px-5 pb-5 space-y-4 border-t border-gray-700 pt-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1.5">Question</label>
                <textarea
                  required
                  value={qForm.question_text}
                  onChange={(e) => setQForm({ ...qForm, question_text: e.target.value })}
                  rows={3}
                  className="w-full px-3 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:ring-2 focus:ring-emerald-500 outline-none resize-none text-sm"
                  placeholder="Enter the question..."
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1.5">
                  Hint <span className="text-gray-500 font-normal">(optional — shown to students after the test)</span>
                </label>
                <textarea
                  value={qForm.hint}
                  onChange={(e) => setQForm({ ...qForm, hint: e.target.value })}
                  rows={2}
                  className="w-full px-3 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:ring-2 focus:ring-amber-500 outline-none resize-none text-sm"
                  placeholder="Enter a hint to help students understand the answer..."
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Marks</label>
                  <input type="number" required min={0.5} step={0.5} value={qForm.marks} onChange={(e) => setQForm({ ...qForm, marks: Number(e.target.value) })} className="w-full px-3 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white focus:ring-2 focus:ring-emerald-500 outline-none text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Difficulty</label>
                  <select value={qForm.difficulty_level} onChange={(e) => setQForm({ ...qForm, difficulty_level: e.target.value })} className="w-full px-3 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white focus:ring-2 focus:ring-emerald-500 outline-none text-sm">
                    {DIFFICULTIES.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Lesson</label>
                  <select value={qForm.lesson_id} onChange={(e) => setQForm({ ...qForm, lesson_id: e.target.value })} required className="w-full px-3 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white focus:ring-2 focus:ring-emerald-500 outline-none text-sm">
                    <option value="">Select lesson</option>
                    {flatLessons.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
                  </select>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input type="checkbox" id="multi" checked={qForm.is_multiple_choice} onChange={(e) => setQForm({ ...qForm, is_multiple_choice: e.target.checked })} className="w-4 h-4 accent-emerald-500" />
                <label htmlFor="multi" className="text-sm text-gray-300">Multiple correct answers allowed</label>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-sm font-medium text-gray-300">Options <span className="text-gray-500">(tick the correct one{qForm.is_multiple_choice ? 's' : ''})</span></label>
                  <button type="button" onClick={addOptionRow} className="text-xs text-emerald-400 hover:text-emerald-300 transition-colors">+ Add option</button>
                </div>
                <div className="space-y-2">
                  {qForm.options.map((opt, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <input
                        type={qForm.is_multiple_choice ? 'checkbox' : 'radio'}
                        name="correct"
                        checked={opt.is_correct}
                        onChange={(e) => handleOptionChange(i, 'is_correct', e.target.checked)}
                        className="w-4 h-4 accent-emerald-500 flex-shrink-0"
                      />
                      <input
                        type="text"
                        value={opt.option_text}
                        onChange={(e) => handleOptionChange(i, 'option_text', e.target.value)}
                        placeholder={`Option ${i + 1}`}
                        className="flex-1 px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:ring-2 focus:ring-emerald-500 outline-none text-sm"
                      />
                      {qForm.options.length > 2 && (
                        <button type="button" onClick={() => removeOptionRow(i)} className="text-gray-500 hover:text-red-400 transition-colors flex-shrink-0">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowAddForm(false)} disabled={submitting} className="flex-1 py-2.5 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 transition-colors disabled:opacity-50 text-sm">Cancel</button>
                <button type="submit" disabled={submitting} className="flex-1 py-2.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors disabled:opacity-50 text-sm font-medium">
                  {submitting ? 'Adding...' : 'Add Question'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {isPublished && (
        <div className="bg-amber-500/10 border border-amber-500/30 text-amber-400 px-4 py-3 rounded-lg text-sm">
          This test is published. Unpublish it from the tests list to add or remove questions.
        </div>
      )}
    </div>
  );
}

export default function TestQuestionsPage() {
  return (
    <Suspense>
      <TestQuestionsPageContent />
    </Suspense>
  );
}
