'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  getTests, createTest, updateTest, deleteTest, publishTest, unpublishTest,
  getCourses, getLessons,
  Test, Lesson, Course,
} from '@/lib/api';

interface FlatLesson {
  id: string;
  label: string; // "Course > Lesson > Sub"
}

export default function TestsPage() {
  const [tests, setTests] = useState<Test[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Modal
  const [showModal, setShowModal] = useState(false);
  const [editingTest, setEditingTest] = useState<Test | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    full_marks: 100,
    pass_marks: 40,
    no_of_questions: 10,
    time_minutes: 30,
    is_active: true,
    lesson_ids: [] as string[],
  });

  // Lessons for selector
  const [flatLessons, setFlatLessons] = useState<FlatLesson[]>([]);
  const [loadingLessons, setLoadingLessons] = useState(false);

  // Delete confirm
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Publish/unpublish loading
  const [publishingId, setPublishingId] = useState<string | null>(null);

  useEffect(() => { fetchTests(); }, []);

  const fetchTests = async () => {
    try {
      setLoading(true);
      const res = await getTests();
      setTests(res.data.tests);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tests');
    } finally {
      setLoading(false);
    }
  };

  const fetchAllLessons = async () => {
    setLoadingLessons(true);
    try {
      const coursesRes = await getCourses();
      const courses: Course[] = coursesRes.data;
      const flat: FlatLesson[] = [];
      await Promise.all(
        courses.map(async (course) => {
          try {
            const lessonsRes = await getLessons(course.id);
            const lessons: Lesson[] = lessonsRes.data.lessons;
            lessons.forEach((topic) => {
              if (topic.sub_lessons.length > 0) {
                topic.sub_lessons.forEach((sub) => {
                  flat.push({ id: sub.id, label: `${course.title} › ${topic.title} › ${sub.title}` });
                });
              } else {
                flat.push({ id: topic.id, label: `${course.title} › ${topic.title}` });
              }
            });
          } catch { /* skip */ }
        })
      );
      setFlatLessons(flat);
    } finally {
      setLoadingLessons(false);
    }
  };

  const openCreateModal = async () => {
    setEditingTest(null);
    setFormData({ name: '', description: '', full_marks: 100, pass_marks: 40, no_of_questions: 10, time_minutes: 30, is_active: true, lesson_ids: [] });
    setShowModal(true);
    await fetchAllLessons();
  };

  const openEditModal = async (test: Test) => {
    setEditingTest(test);
    setFormData({
      name: test.name,
      description: test.description || '',
      full_marks: test.full_marks,
      pass_marks: test.pass_marks,
      no_of_questions: test.no_of_questions,
      time_minutes: test.time_minutes,
      is_active: test.is_active,
      lesson_ids: test.lessons.map((l) => l.id),
    });
    setShowModal(true);
    await fetchAllLessons();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      if (editingTest) {
        await updateTest(editingTest.id, {
          name: formData.name,
          description: formData.description || undefined,
          full_marks: formData.full_marks,
          pass_marks: formData.pass_marks,
          no_of_questions: formData.no_of_questions,
          time_minutes: formData.time_minutes,
          is_active: formData.is_active,
        });
      } else {
        await createTest({
          name: formData.name,
          description: formData.description || undefined,
          full_marks: formData.full_marks,
          pass_marks: formData.pass_marks,
          no_of_questions: formData.no_of_questions,
          time_minutes: formData.time_minutes,
          is_active: formData.is_active,
          lesson_ids: formData.lesson_ids.length > 0 ? formData.lesson_ids : undefined,
        });
      }
      setShowModal(false);
      fetchTests();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Operation failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setDeleting(true);
    try {
      await deleteTest(id);
      setDeleteConfirm(null);
      fetchTests();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setDeleting(false);
    }
  };

  const handleTogglePublish = async (test: Test) => {
    setPublishingId(test.id);
    try {
      if (test.is_published) {
        await unpublishTest(test.id);
      } else {
        await publishTest(test.id);
      }
      fetchTests();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to change publish status');
    } finally {
      setPublishingId(null);
    }
  };

  const toggleLesson = (id: string) => {
    setFormData((prev) => ({
      ...prev,
      lesson_ids: prev.lesson_ids.includes(id)
        ? prev.lesson_ids.filter((l) => l !== id)
        : [...prev.lesson_ids, id],
    }));
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-white">MCQ Tests</h1>
          <p className="text-gray-400 mt-1 text-sm">{tests.length} test{tests.length !== 1 ? 's' : ''}</p>
        </div>
        <button
          onClick={openCreateModal}
          className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors flex items-center gap-2"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Create Test
        </button>
      </div>

      {error && (
        <div className="mb-6 bg-red-500/10 border border-red-500 text-red-400 px-4 py-3 rounded-lg text-sm">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-12">
          <svg className="animate-spin w-8 h-8 text-emerald-500" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        </div>
      ) : tests.length === 0 ? (
        <div className="bg-gray-800 rounded-xl p-12 text-center border border-gray-700">
          <p className="text-gray-400 mb-4">No tests yet.</p>
          <button onClick={openCreateModal} className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors text-sm">
            Create First Test
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {tests.map((test) => {
            const qProgress = `${test.current_questions_count}/${test.no_of_questions}`;
            const marksProgress = `${test.current_total_marks}/${test.full_marks}`;
            const isReady = test.current_questions_count === test.no_of_questions && Math.abs(test.current_total_marks - test.full_marks) < 0.01;
            return (
              <div key={test.id} className="bg-gray-800 rounded-xl border border-gray-700 p-5 flex flex-col sm:flex-row sm:items-center gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-semibold text-white truncate">{test.name}</h3>
                    {test.is_published ? (
                      <span className="px-2 py-0.5 text-xs bg-emerald-500/20 text-emerald-400 rounded-full border border-emerald-500/30">Published</span>
                    ) : (
                      <span className="px-2 py-0.5 text-xs bg-gray-600/50 text-gray-400 rounded-full border border-gray-600">Draft</span>
                    )}
                    {!test.is_active && (
                      <span className="px-2 py-0.5 text-xs bg-red-500/20 text-red-400 rounded-full border border-red-500/30">Inactive</span>
                    )}
                  </div>
                  {test.description && <p className="text-gray-500 text-xs mt-1 truncate">{test.description}</p>}
                  <div className="flex flex-wrap gap-3 mt-2 text-xs text-gray-400">
                    <span>Q: {qProgress}</span>
                    <span>Marks: {marksProgress}</span>
                    <span>Pass: {test.pass_marks}</span>
                    <span>Time: {test.time_minutes}m</span>
                    {!test.is_published && (
                      <span className={isReady ? 'text-emerald-400' : 'text-amber-400'}>
                        {isReady ? '✓ Ready to publish' : 'Not ready'}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0 flex-wrap">
                  <Link
                    href={`/dashboard/tests/questions?id=${test.id}`}
                    className="px-3 py-1.5 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 transition-colors text-xs font-medium"
                  >
                    Manage Questions
                  </Link>
                  <button
                    onClick={() => handleTogglePublish(test)}
                    disabled={publishingId === test.id || (!test.is_published && !isReady)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                      test.is_published
                        ? 'bg-amber-500/20 text-amber-400 hover:bg-amber-500/30'
                        : 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30'
                    }`}
                    title={!test.is_published && !isReady ? 'Add all questions first' : ''}
                  >
                    {publishingId === test.id ? '...' : test.is_published ? 'Unpublish' : 'Publish'}
                  </button>
                  <button
                    onClick={() => openEditModal(test)}
                    className="p-1.5 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 transition-colors"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                    </svg>
                  </button>
                  <button
                    onClick={() => setDeleteConfirm(test.id)}
                    className="p-1.5 bg-red-500/20 text-red-400 rounded-lg hover:bg-red-500/30 transition-colors"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 overflow-y-auto">
          <div className="bg-gray-800 rounded-xl max-w-lg w-full p-6 my-8">
            <h2 className="text-lg font-semibold text-white mb-4">
              {editingTest ? 'Edit Test' : 'Create Test'}
            </h2>
            {error && <div className="mb-4 bg-red-500/10 border border-red-500 text-red-400 px-3 py-2 rounded-lg text-sm">{error}</div>}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1.5">Test Name</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:ring-2 focus:ring-emerald-500 outline-none text-sm"
                  placeholder="e.g. Cell Biology MCQ"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1.5">Description</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  rows={2}
                  className="w-full px-3 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:ring-2 focus:ring-emerald-500 outline-none resize-none text-sm"
                  placeholder="Optional description"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Full Marks</label>
                  <input type="number" required min={1} value={formData.full_marks} onChange={(e) => setFormData({ ...formData, full_marks: Number(e.target.value) })} className="w-full px-3 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white focus:ring-2 focus:ring-emerald-500 outline-none text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Pass Marks</label>
                  <input type="number" required min={0} value={formData.pass_marks} onChange={(e) => setFormData({ ...formData, pass_marks: Number(e.target.value) })} className="w-full px-3 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white focus:ring-2 focus:ring-emerald-500 outline-none text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">No. of Questions</label>
                  <input type="number" required min={1} value={formData.no_of_questions} onChange={(e) => setFormData({ ...formData, no_of_questions: Number(e.target.value) })} className="w-full px-3 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white focus:ring-2 focus:ring-emerald-500 outline-none text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Time (minutes)</label>
                  <input type="number" required min={1} value={formData.time_minutes} onChange={(e) => setFormData({ ...formData, time_minutes: Number(e.target.value) })} className="w-full px-3 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white focus:ring-2 focus:ring-emerald-500 outline-none text-sm" />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input type="checkbox" id="is_active" checked={formData.is_active} onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })} className="w-4 h-4 accent-emerald-500" />
                <label htmlFor="is_active" className="text-sm text-gray-300">Active</label>
              </div>

              {/* Lesson selector (only for create) */}
              {!editingTest && (
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">
                    Lessons to include <span className="text-gray-500">(select which lessons questions can come from)</span>
                  </label>
                  {loadingLessons ? (
                    <p className="text-xs text-gray-500">Loading lessons...</p>
                  ) : (
                    <div className="max-h-40 overflow-y-auto bg-gray-700 border border-gray-600 rounded-lg p-2 space-y-1">
                      {flatLessons.length === 0 ? (
                        <p className="text-xs text-gray-500 p-2">No lessons found</p>
                      ) : flatLessons.map((l) => (
                        <label key={l.id} className="flex items-center gap-2 cursor-pointer hover:bg-gray-600 px-2 py-1 rounded">
                          <input type="checkbox" checked={formData.lesson_ids.includes(l.id)} onChange={() => toggleLesson(l.id)} className="w-3.5 h-3.5 accent-emerald-500" />
                          <span className="text-xs text-gray-300">{l.label}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowModal(false)} disabled={submitting} className="flex-1 py-2.5 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 transition-colors disabled:opacity-50 text-sm">Cancel</button>
                <button type="submit" disabled={submitting} className="flex-1 py-2.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors disabled:opacity-50 text-sm font-medium">
                  {submitting ? 'Saving...' : editingTest ? 'Update' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete confirmation */}
      {deleteConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-gray-800 rounded-xl max-w-sm w-full p-6 border border-gray-700">
            <h3 className="text-lg font-semibold text-white mb-2">Delete Test?</h3>
            <p className="text-gray-400 text-sm mb-6">This will permanently delete the test and all its questions.</p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteConfirm(null)} disabled={deleting} className="flex-1 py-2.5 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 transition-colors text-sm">Cancel</button>
              <button onClick={() => handleDelete(deleteConfirm)} disabled={deleting} className="flex-1 py-2.5 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors text-sm disabled:opacity-50">
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
