'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  getCourses, getLessons, createLesson, updateLesson, deleteLesson,
  addLessonVideos, addLessonResources, deleteVideo, deleteResource, updateVideoTitle,
  reorderLessons,
  Course, Lesson, getPlaybackUrl, getStaticUrl,
} from '@/lib/api';

function LessonsPageContent() {
  const searchParams = useSearchParams();
  const courseId = searchParams.get('id') ?? '';

  const [course, setCourse] = useState<Course | null>(null);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // ── Modal state ──────────────────────────────────────────────────────────
  const [showModal, setShowModal] = useState(false);
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null);
  // When non-null we're creating a sub-lesson under this parent
  const [parentForCreate, setParentForCreate] = useState<Lesson | null>(null);
  const [formData, setFormData] = useState({ title: '', description: '' });

  // video files + per-file title inputs
  const [videoFiles, setVideoFiles] = useState<File[]>([]);
  const [videoTitles, setVideoTitles] = useState<string[]>([]);
  const [resourceFiles, setResourceFiles] = useState<File[]>([]);

  const [deletingVideoId, setDeletingVideoId] = useState<string | null>(null);
  const [deletingResourceId, setDeletingResourceId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);

  // ── Editable video titles in edit mode ───────────────────────────────────
  const [editedVideoTitles, setEditedVideoTitles] = useState<Record<string, string>>({});

  // ── Preview modal ────────────────────────────────────────────────────────
  const [previewLesson, setPreviewLesson] = useState<Lesson | null>(null);
  const [previewVideoIndex, setPreviewVideoIndex] = useState(0);
  // Playback URLs are signed server-side and short-lived, so the preview has to
  // fetch one rather than building it from a library ID.
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewUrlError, setPreviewUrlError] = useState<string | null>(null);

  useEffect(() => {
    const video = previewLesson?.videos?.[previewVideoIndex] ?? previewLesson?.videos?.[0];
    if (!video) {
      setPreviewUrl(null);
      return;
    }
    let cancelled = false;
    setPreviewUrl(null);
    setPreviewUrlError(null);
    getPlaybackUrl(video.id)
      .then(({ url }) => { if (!cancelled) setPreviewUrl(url); })
      .catch((e: unknown) => {
        if (!cancelled) {
          setPreviewUrlError(e instanceof Error ? e.message : 'Could not load preview.');
        }
      });
    return () => { cancelled = true; };
  }, [previewLesson, previewVideoIndex]);

  // ── Delete confirmation ──────────────────────────────────────────────────
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // ── Sub-lesson section expanded state ────────────────────────────────────
  const [expandedParents, setExpandedParents] = useState<Set<string>>(new Set());

  // ── Drag-and-drop reorder state ───────────────────────────────────────────
  // fromIndex: which sub-lesson is being dragged
  const [draggedSub, setDraggedSub] = useState<{ parentId: string; fromIndex: number } | null>(null);
  // insertBefore: the index the item will be inserted *before* when dropped (0 … n)
  const [dragInsert, setDragInsert] = useState<{ parentId: string; insertBefore: number } | null>(null);
  const [reorderingParentId, setReorderingParentId] = useState<string | null>(null);

  useEffect(() => { fetchData(); }, [courseId]);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [coursesRes, lessonsRes] = await Promise.all([
        getCourses(),
        getLessons(courseId),
      ]);
      const found = Array.isArray(coursesRes?.data)
        ? coursesRes.data.find((c) => c.id === courseId)
        : null;
      setCourse(found || null);
      const list: Lesson[] = Array.isArray(lessonsRes?.data?.lessons)
        ? lessonsRes.data.lessons
        : [];
      setLessons(list);
      // Auto-expand parents that already have sub-lessons
      setExpandedParents(
        new Set(
          list
            .filter((l) => Array.isArray(l.sub_lessons) && l.sub_lessons.length > 0)
            .map((l) => l.id),
        ),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  // ── Modal helpers ────────────────────────────────────────────────────────
  const resetFiles = () => {
    setVideoFiles([]);
    setVideoTitles([]);
    setResourceFiles([]);
  };

  const openCreateModal = () => {
    setEditingLesson(null);
    setParentForCreate(null);
    setFormData({ title: '', description: '' });
    resetFiles();
    setError('');
    setShowModal(true);
  };

  const openCreateSubLessonModal = (parent: Lesson) => {
    setEditingLesson(null);
    setParentForCreate(parent);
    setFormData({ title: '', description: '' });
    resetFiles();
    setError('');
    setShowModal(true);
  };

  const openEditModal = (lesson: Lesson) => {
    setEditingLesson(lesson);
    setParentForCreate(null);
    setFormData({ title: lesson.title, description: lesson.description || '' });
    resetFiles();
    // Initialise editable title map from existing videos
    const titlesMap: Record<string, string> = {};
    lesson.videos.forEach((v) => { titlesMap[v.id] = v.title || ''; });
    setEditedVideoTitles(titlesMap);
    setError('');
    setShowModal(true);
  };

  // ── Video file selection: auto-populate titles from filenames ─────────────
  const handleVideoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const files = Array.from(e.target.files);
      setVideoFiles(files);
      setVideoTitles(files.map((f) => f.name.replace(/\.[^/.]+$/, '')));
    }
  };

  const handleResourceFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) setResourceFiles(Array.from(e.target.files));
  };

  // ── Submit ────────────────────────────────────────────────────────────────
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setUploadProgress(0);

    try {
      if (editingLesson) {
        await updateLesson(editingLesson.id, formData);
        // Save any renamed video titles
        const titleUpdates = editingLesson.videos
          .filter((v) => editedVideoTitles[v.id] !== undefined && editedVideoTitles[v.id].trim() !== (v.title || ''))
          .map((v) => updateVideoTitle(v.id, editedVideoTitles[v.id].trim()));
        if (titleUpdates.length > 0) await Promise.all(titleUpdates);
        if (videoFiles.length > 0) {
          await addLessonVideos(editingLesson.id, videoFiles, videoTitles, (p) => setUploadProgress(p));
        }
        if (resourceFiles.length > 0) {
          await addLessonResources(editingLesson.id, resourceFiles);
        }
      } else {
        await createLesson(
          courseId,
          {
            ...formData,
            ...(parentForCreate ? { parent_id: parentForCreate.id } : {}),
          },
          videoFiles.length > 0 ? videoFiles : undefined,
          resourceFiles.length > 0 ? resourceFiles : undefined,
          (p) => setUploadProgress(p),
          videoTitles.length > 0 ? videoTitles : undefined,
        );
        // Auto-expand the parent so the new sub-lesson is visible
        if (parentForCreate) {
          setExpandedParents((prev) => new Set([...prev, parentForCreate.id]));
        }
      }
      setShowModal(false);
      fetchData();
    } catch (err) {
      if (err instanceof Error) {
        if (err.message.includes('Network')) setError('Network error – check your connection and try again');
        else if (err.message.includes('413')) setError('File too large – reduce video file size');
        else if (err.message.includes('timeout')) setError('Upload timed out – try a smaller file');
        else setError(err.message);
      } else {
        setError('Operation failed');
      }
    } finally {
      setSubmitting(false);
      setUploadProgress(0);
    }
  };

  // ── Delete lesson ─────────────────────────────────────────────────────────
  const handleDelete = async (lessonId: string) => {
    setDeleting(true);
    try {
      await deleteLesson(lessonId);
      setDeleteConfirm(null);
      fetchData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete lesson');
    } finally {
      setDeleting(false);
    }
  };

  // ── In-modal video / resource deletion ───────────────────────────────────
  const handleDeleteVideoInModal = async (videoId: string) => {
    setDeletingVideoId(videoId);
    try {
      await deleteVideo(videoId);
      setEditingLesson((prev) =>
        prev ? { ...prev, videos: prev.videos.filter((v) => v.id !== videoId) } : prev,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete video');
    } finally {
      setDeletingVideoId(null);
    }
  };

  const handleDeleteResourceInModal = async (resourceId: string) => {
    setDeletingResourceId(resourceId);
    try {
      await deleteResource(resourceId);
      setEditingLesson((prev) =>
        prev ? { ...prev, resources: prev.resources.filter((r) => r.id !== resourceId) } : prev,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete resource');
    } finally {
      setDeletingResourceId(null);
    }
  };

  // ── Sub-lesson drag-and-drop reorder ─────────────────────────────────────
  const handleSubDragStart = (parentId: string, fromIndex: number) => {
    setDraggedSub({ parentId, fromIndex });
  };

  // Called on each row — detects upper/lower half to pick the insertion point
  const handleSubRowDragOver = (e: React.DragEvent<HTMLDivElement>, parentId: string, rowIndex: number) => {
    e.preventDefault();
    e.stopPropagation();
    if (!draggedSub || draggedSub.parentId !== parentId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const insertBefore = e.clientY < rect.top + rect.height / 2 ? rowIndex : rowIndex + 1;
    setDragInsert((prev) =>
      prev?.parentId === parentId && prev.insertBefore === insertBefore ? prev : { parentId, insertBefore },
    );
  };

  // Called on the container so dragging into blank space below last item works
  const handleContainerDragOver = (e: React.DragEvent<HTMLDivElement>, parentId: string, total: number) => {
    e.preventDefault();
    if (!draggedSub || draggedSub.parentId !== parentId) return;
    setDragInsert((prev) =>
      prev?.parentId === parentId && prev.insertBefore === total ? prev : { parentId, insertBefore: total },
    );
  };

  const handleSubDrop = async (e: React.DragEvent, parentId: string) => {
    e.preventDefault();
    if (!draggedSub || draggedSub.parentId !== parentId || dragInsert === null) return;

    const fromIndex = draggedSub.fromIndex;
    // insertBefore is the index BEFORE which we place the item in the original array;
    // after removing the dragged item, we need to adjust the target index.
    let toIndex = dragInsert.insertBefore;
    if (toIndex > fromIndex) toIndex--;

    setDraggedSub(null);
    setDragInsert(null);
    if (fromIndex === toIndex) return;

    const parentLesson = lessons.find((l) => l.id === parentId);
    if (!parentLesson) return;

    // Reorder locally (optimistic)
    const newSubs = [...parentLesson.sub_lessons];
    const [moved] = newSubs.splice(fromIndex, 1);
    newSubs.splice(toIndex, 0, moved);
    setLessons((prev) => prev.map((l) => l.id === parentId ? { ...l, sub_lessons: newSubs } : l));

    // Persist
    setReorderingParentId(parentId);
    try {
      await reorderLessons(newSubs.map((s, i) => ({ id: s.id, sort_order: i })));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save reorder');
      fetchData(); // rollback
    } finally {
      setReorderingParentId(null);
    }
  };

  const handleSubDragEnd = () => {
    setDraggedSub(null);
    setDragInsert(null);
  };

  // ── Total lesson count (parents + sub-lessons) ────────────────────────────
  const totalLessons = lessons.reduce(
    (acc, l) => acc + 1 + (Array.isArray(l.sub_lessons) ? l.sub_lessons.length : 0),
    0,
  );

  // ── Shared icon paths ─────────────────────────────────────────────────────
  const IconVideo = () => (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  );
  const IconFile = () => (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
    </svg>
  );
  const IconTrash = () => (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
    </svg>
  );
  const IconSpin = () => (
    <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );

  // ── Sub-lesson row (compact) ───────────────────────────────────────────────
  // NOTE: intentionally NOT a React component — keeping it as a plain render
  // helper avoids React unmounting the dragged element on every state update.
  const renderSubLessonRow = (
    sub: Lesson, parentIndex: number, subIndex: number, parentId: string, isDragging: boolean,
  ) => (
    <div
      key={sub.id}
      draggable
      onDragStart={() => handleSubDragStart(parentId, subIndex)}
      onDragOver={(e) => handleSubRowDragOver(e, parentId, subIndex)}
      onDragEnd={handleSubDragEnd}
      className={`flex items-center gap-3 pl-4 pr-3 py-3 border-t border-gray-700 transition-colors group cursor-grab active:cursor-grabbing select-none hover:bg-gray-700/50
        ${isDragging ? 'opacity-30' : ''}`}
    >
      {/* drag handle */}
      <div className="flex-shrink-0 text-gray-600 group-hover:text-gray-400 transition-colors">
        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
          <path d="M8 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm0 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm0 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm8-12a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm0 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm0 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0z" />
        </svg>
      </div>

      <div className="text-xs font-mono text-gray-500 flex-shrink-0 w-8">
        {parentIndex + 1}.{subIndex + 1}
      </div>

      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-gray-200 truncate">{sub.title}</p>
        {sub.description && (
          <p className="text-xs text-gray-500 truncate mt-0.5">{sub.description}</p>
        )}
        <div className="flex items-center gap-3 mt-1 text-xs text-gray-500">
          <span className="flex items-center gap-1">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            {sub.videos.length} video{sub.videos.length !== 1 ? 's' : ''}
          </span>
          <span className="flex items-center gap-1">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
            {sub.resources.length} resource{sub.resources.length !== 1 ? 's' : ''}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
        <button
          onClick={() => { setPreviewLesson(sub); setPreviewVideoIndex(0); }}
          className="p-1.5 bg-gray-600 text-gray-300 rounded hover:bg-gray-500 transition-colors"
          title="Preview"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
          </svg>
        </button>
        <button
          onClick={() => openEditModal(sub)}
          className="p-1.5 bg-gray-600 text-gray-300 rounded hover:bg-gray-500 transition-colors"
          title="Edit"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
          </svg>
        </button>
        <button
          onClick={() => setDeleteConfirm(sub.id)}
          className="p-1.5 bg-red-500/20 text-red-400 rounded hover:bg-red-500/30 transition-colors"
          title="Delete"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
          </svg>
        </button>
      </div>
    </div>
  );

  // ── File-upload drop zone ──────────────────────────────────────────────────
  const DropZone = ({
    id, accept, label, selectedCount, onChange, children,
  }: {
    id: string; accept: string; label: string; selectedCount: number;
    onChange: React.ChangeEventHandler<HTMLInputElement>;
    children?: React.ReactNode;
  }) => (
    <div>
      <label className="block text-sm font-medium text-gray-300 mb-2">{label}</label>
      <div className="border-2 border-dashed border-gray-600 rounded-lg p-4 hover:border-gray-500 transition-colors">
        <div className="text-center mb-2">
          <input type="file" accept={accept} multiple onChange={onChange} className="hidden" id={id} />
          <label htmlFor={id} className="cursor-pointer text-gray-400 text-sm">
            {selectedCount > 0 ? `${selectedCount} file(s) selected — click to change` : 'Click to upload files'}
          </label>
        </div>
        {children}
      </div>
    </div>
  );

  return (
    <div>
      {/* Breadcrumb */}
      <div className="mb-4 sm:mb-6">
        <Link href="/dashboard/courses" className="text-gray-400 hover:text-white transition-colors inline-flex items-center gap-2 text-sm">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          Back to Courses
        </Link>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white">{course?.title || 'Course'} — Lessons</h1>
          <p className="text-gray-400 mt-1 text-sm">
            {lessons.length} topic{lessons.length !== 1 ? 's' : ''} · {totalLessons} total lesson{totalLessons !== 1 ? 's' : ''}
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors flex items-center justify-center gap-2 w-full sm:w-auto"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Add Topic
        </button>
      </div>

      {/* Error */}
      {error && (
        <div className="mb-6 bg-red-500/10 border border-red-500 text-red-500 px-4 py-3 rounded-lg text-sm">
          {error}
        </div>
      )}

      {/* Lesson list */}
      {loading ? (
        <div className="flex justify-center py-12">
          <svg className="animate-spin w-8 h-8 text-emerald-500" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
          </svg>
        </div>
      ) : lessons.length === 0 ? (
        <div className="bg-gray-800 rounded-xl p-8 sm:p-12 text-center">
          <div className="w-16 h-16 bg-gray-700 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
          </div>
          <h3 className="text-lg font-semibold text-white mb-2">No topics yet</h3>
          <p className="text-gray-400 mb-4 text-sm">Create a topic (e.g. "Embryology"), then add sub-lessons under it.</p>
          <button onClick={openCreateModal} className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors text-sm">
            Create First Topic
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {lessons.map((lesson, index) => {
            const isExpanded = expandedParents.has(lesson.id);
            return (
              <div key={lesson.id} className="bg-gray-800 rounded-xl border border-gray-700 hover:border-gray-600 transition-colors overflow-hidden">
                {/* ── Parent lesson header ── */}
                <div className="p-4 sm:p-5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      {/* Index badge */}
                      <div className="w-9 h-9 bg-emerald-600 rounded-lg flex items-center justify-center text-white font-bold flex-shrink-0 text-sm">
                        {index + 1}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="text-base sm:text-lg font-semibold text-white break-words">{lesson.title}</h3>
                        {lesson.description && (
                          <p className="text-gray-400 mt-0.5 text-sm line-clamp-2">{lesson.description}</p>
                        )}
                        <div className="flex flex-wrap items-center gap-3 mt-2 text-xs text-gray-500">
                          <span className="flex items-center gap-1"><IconVideo />{lesson.videos.length} video{lesson.videos.length !== 1 ? 's' : ''}</span>
                          <span className="flex items-center gap-1"><IconFile />{lesson.resources.length} resource{lesson.resources.length !== 1 ? 's' : ''}</span>
                          {(lesson.sub_lessons?.length ?? 0) > 0 && (
                            <span className="flex items-center gap-1 text-emerald-400">
                              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h8" />
                              </svg>
                              {lesson.sub_lessons.length} sub-lesson{lesson.sub_lessons.length !== 1 ? 's' : ''}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Action buttons */}
                    <div className="flex items-center gap-1.5 self-end sm:self-start flex-shrink-0">
                      {(lesson.sub_lessons?.length ?? 0) > 0 && (
                        <button
                          onClick={() => setExpandedParents((prev) => {
                            const next = new Set(prev);
                            isExpanded ? next.delete(lesson.id) : next.add(lesson.id);
                            return next;
                          })}
                          className="p-2 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 transition-colors"
                          title={isExpanded ? 'Collapse' : 'Expand'}
                        >
                          <svg className={`w-4 h-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                          </svg>
                        </button>
                      )}
                      <button onClick={() => { setPreviewLesson(lesson); setPreviewVideoIndex(0); }} className="p-2 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 transition-colors" title="Preview">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                        </svg>
                      </button>
                      <button onClick={() => openEditModal(lesson)} className="p-2 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 transition-colors" title="Edit">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                        </svg>
                      </button>
                      <button onClick={() => setDeleteConfirm(lesson.id)} className="p-2 bg-red-500/20 text-red-400 rounded-lg hover:bg-red-500/30 transition-colors" title="Delete">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>
                  </div>
                </div>

                {/* ── Sub-lessons ── */}
                {isExpanded && (lesson.sub_lessons?.length ?? 0) > 0 && (
                  <div
                    onDragOver={(e) => handleContainerDragOver(e, lesson.id, lesson.sub_lessons?.length ?? 0)}
                    onDrop={(e) => handleSubDrop(e, lesson.id)}
                  >
                    {reorderingParentId === lesson.id && (
                      <div className="flex items-center gap-2 px-4 py-1.5 bg-emerald-900/20 border-t border-gray-700">
                        <IconSpin />
                        <span className="text-xs text-emerald-400">Saving order…</span>
                      </div>
                    )}
                    {(lesson.sub_lessons ?? []).map((sub, si) => (
                      <div key={sub.id}>
                        {/* Insertion line ABOVE this item */}
                        {dragInsert?.parentId === lesson.id && dragInsert.insertBefore === si && (
                          <div className="h-0.5 bg-emerald-500 mx-3 rounded-full" />
                        )}
                        {renderSubLessonRow(
                          sub, index, si, lesson.id,
                          draggedSub?.parentId === lesson.id && draggedSub?.fromIndex === si,
                        )}
                      </div>
                    ))}
                    {/* Insertion line AFTER last item */}
                    {dragInsert?.parentId === lesson.id && dragInsert.insertBefore === (lesson.sub_lessons?.length ?? 0) && (
                      <div className="h-0.5 bg-emerald-500 mx-3 rounded-full" />
                    )}
                  </div>
                )}

                {/* ── Add sub-lesson footer ── */}
                <div className="px-4 sm:px-5 py-2.5 border-t border-gray-700 bg-gray-800/60 flex items-center justify-between">
                  <span className="text-xs text-gray-500 flex items-center gap-2">
                    {(lesson.sub_lessons?.length ?? 0) === 0
                      ? 'No sub-lessons yet'
                      : `${lesson.sub_lessons!.length} sub-lesson${lesson.sub_lessons!.length !== 1 ? 's' : ''}`}
                    {(lesson.sub_lessons?.length ?? 0) > 1 && (
                      <span className="flex items-center gap-1 text-gray-600">
                        <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24">
                          <path d="M8 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm0 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm0 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm8-12a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm0 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0zm0 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0z" />
                        </svg>
                        drag to reorder
                      </span>
                    )}
                  </span>
                  <button
                    onClick={() => openCreateSubLessonModal(lesson)}
                    className="flex items-center gap-1 text-xs text-emerald-400 hover:text-emerald-300 transition-colors font-medium"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                    </svg>
                    Add Sub-lesson
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ════════════════════ Create / Edit Modal ════════════════════ */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-2 sm:p-4 overflow-y-auto">
          <div className="bg-gray-800 rounded-xl max-w-lg w-full p-4 sm:p-6 my-4 sm:my-8">
            {/* Header */}
            <h2 className="text-lg sm:text-xl font-semibold text-white mb-1">
              {editingLesson ? 'Edit Lesson' : parentForCreate ? 'Add Sub-lesson' : 'Add Topic'}
            </h2>
            {parentForCreate && (
              <p className="text-sm text-emerald-400 mb-4">
                Under: <span className="font-medium">{parentForCreate.title}</span>
              </p>
            )}
            {!parentForCreate && !editingLesson && (
              <p className="text-xs text-gray-500 mb-4">
                Topics are top-level groupings (e.g. "Embryology"). Add sub-lessons under each topic.
              </p>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Title */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1.5">Title</label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  required
                  className="w-full px-4 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none text-sm"
                  placeholder={parentForCreate ? `e.g. ${parentForCreate.title}-1` : 'e.g. Embryology'}
                />
              </div>

              {/* Description */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1.5">Description</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  rows={2}
                  className="w-full px-4 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none resize-none text-sm"
                  placeholder="Optional description"
                />
              </div>

              {/* ── Video upload (sub-lesson create only) ── */}
              {!editingLesson && parentForCreate && (
                <DropZone
                  id="video-upload"
                  accept="video/*"
                  label="Videos"
                  selectedCount={videoFiles.length}
                  onChange={handleVideoFileChange}
                >
                  {/* Per-file title inputs */}
                  {videoFiles.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {videoFiles.map((file, i) => (
                        <div key={i} className="flex items-center gap-2">
                          <svg className="w-4 h-4 text-emerald-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                          <span className="text-xs text-gray-500 truncate w-28 flex-shrink-0">{file.name}</span>
                          <input
                            type="text"
                            value={videoTitles[i] ?? ''}
                            onChange={(e) => {
                              const next = [...videoTitles];
                              next[i] = e.target.value;
                              setVideoTitles(next);
                            }}
                            placeholder="Video title"
                            className="flex-1 px-2.5 py-1 bg-gray-600 border border-gray-500 rounded text-white text-xs placeholder-gray-400 focus:ring-1 focus:ring-emerald-500 outline-none"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </DropZone>
              )}

              {/* ── Resource upload (create, topics and sub-lessons) ── */}
              {!editingLesson && parentForCreate && (
                <DropZone
                  id="resource-upload"
                  accept=".pdf,.doc,.docx,.ppt,.pptx"
                  label="Resources (PDF, DOC, etc.)"
                  selectedCount={resourceFiles.length}
                  onChange={handleResourceFileChange}
                />
              )}

              {/* ── Edit mode: manage existing + add new ── */}
              {editingLesson && (
                <div className="space-y-4">
                  {/* Existing videos */}
                  {editingLesson.videos.length > 0 && (
                    <div>
                      <p className="text-sm font-medium text-gray-300 mb-2">Existing Videos</p>
                      <div className="space-y-1.5">
                        {editingLesson.videos.map((video) => (
                          <div key={video.id} className="flex items-center gap-2 p-2 bg-gray-700 rounded-lg">
                            <svg className="w-4 h-4 text-emerald-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                            <input
                              type="text"
                              value={editedVideoTitles[video.id] ?? (video.title || '')}
                              onChange={(e) =>
                                setEditedVideoTitles((prev) => ({ ...prev, [video.id]: e.target.value }))
                              }
                              placeholder="Video title"
                              className="flex-1 px-2 py-1 bg-gray-600 border border-gray-500 rounded text-white text-sm placeholder-gray-400 focus:ring-1 focus:ring-emerald-500 outline-none min-w-0"
                            />
                            <button type="button" onClick={() => handleDeleteVideoInModal(video.id)} disabled={deletingVideoId === video.id} className="p-1 text-red-400 hover:text-red-300 disabled:opacity-50 flex-shrink-0">
                              {deletingVideoId === video.id ? <IconSpin /> : <IconTrash />}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Existing resources */}
                  {editingLesson.resources.length > 0 && (
                    <div>
                      <p className="text-sm font-medium text-gray-300 mb-2">Existing Resources</p>
                      <div className="space-y-1.5">
                        {editingLesson.resources.map((resource) => (
                          <div key={resource.id} className="flex items-center gap-2 p-2 bg-gray-700 rounded-lg">
                            <svg className="w-4 h-4 text-blue-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                            <span className="text-gray-200 text-sm truncate flex-1">{resource.title || 'Resource'}</span>
                            <button type="button" onClick={() => handleDeleteResourceInModal(resource.id)} disabled={deletingResourceId === resource.id} className="p-1 text-red-400 hover:text-red-300 disabled:opacity-50 flex-shrink-0">
                              {deletingResourceId === resource.id ? <IconSpin /> : <IconTrash />}
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Add more videos */}
                  <DropZone
                    id="edit-video-upload"
                    accept="video/*"
                    label="Add Videos"
                    selectedCount={videoFiles.length}
                    onChange={handleVideoFileChange}
                  >
                    {videoFiles.length > 0 && (
                      <div className="mt-3 space-y-2">
                        {videoFiles.map((file, i) => (
                          <div key={i} className="flex items-center gap-2">
                            <svg className="w-4 h-4 text-emerald-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                            <span className="text-xs text-gray-500 truncate w-28 flex-shrink-0">{file.name}</span>
                            <input
                              type="text"
                              value={videoTitles[i] ?? ''}
                              onChange={(e) => {
                                const next = [...videoTitles];
                                next[i] = e.target.value;
                                setVideoTitles(next);
                              }}
                              placeholder="Video title"
                              className="flex-1 px-2.5 py-1 bg-gray-600 border border-gray-500 rounded text-white text-xs placeholder-gray-400 focus:ring-1 focus:ring-emerald-500 outline-none"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </DropZone>

                  {/* Add more resources */}
                  <DropZone
                    id="edit-resource-upload"
                    accept=".pdf,.doc,.docx,.ppt,.pptx"
                    label="Add Resources"
                    selectedCount={resourceFiles.length}
                    onChange={handleResourceFileChange}
                  />
                </div>
              )}

              {/* Footer buttons */}
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowModal(false)} disabled={submitting} className="flex-1 py-2.5 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 transition-colors disabled:opacity-50 text-sm">
                  Cancel
                </button>
                <button type="submit" disabled={submitting} className="flex-1 py-2.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors disabled:opacity-50 text-sm font-medium">
                  {submitting ? 'Saving…' : editingLesson ? 'Update' : 'Create'}
                </button>
              </div>

              {/* Upload progress */}
              {submitting && uploadProgress > 0 && (
                <div className="mt-2">
                  <div className="flex justify-between text-xs text-gray-400 mb-1">
                    <span>Uploading…</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="w-full bg-gray-700 rounded-full h-1.5">
                    <div className="bg-emerald-500 h-1.5 rounded-full transition-all duration-300" style={{ width: `${uploadProgress}%` }} />
                  </div>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* ════════════════════ Preview Modal ════════════════════ */}
      {previewLesson && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-2 sm:p-4 overflow-y-auto">
          <div className="bg-gray-800 rounded-xl max-w-4xl w-full my-4 sm:my-8">
            <div className="p-4 sm:p-6 border-b border-gray-700 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-lg sm:text-xl font-semibold text-white line-clamp-1">{previewLesson.title}</h2>
                {previewLesson.parent_id && <p className="text-xs text-gray-500 mt-0.5">Sub-lesson</p>}
              </div>
              <button onClick={() => setPreviewLesson(null)} className="text-gray-400 hover:text-white transition-colors flex-shrink-0">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="p-4 sm:p-6 space-y-6">
              {previewLesson.description && (
                <p className="text-gray-400 text-sm sm:text-base">{previewLesson.description}</p>
              )}

              {/* Videos */}
              {previewLesson.videos.length > 0 && (
                <div>
                  <h3 className="text-base font-medium text-white mb-3">Videos</h3>
                  {/* Tab bar for multiple videos */}
                  {previewLesson.videos.length > 1 && (
                    <div className="flex flex-wrap gap-2 mb-3">
                      {previewLesson.videos.map((v, i) => (
                        <button
                          key={v.id}
                          onClick={() => setPreviewVideoIndex(i)}
                          className={`px-3 py-1 rounded-lg text-sm transition-colors ${previewVideoIndex === i ? 'bg-emerald-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}`}
                        >
                          {v.title || `Part ${i + 1}`}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="aspect-video bg-black rounded-lg overflow-hidden">
                    {previewUrl ? (
                      <iframe
                        src={previewUrl}
                        className="w-full h-full"
                        allowFullScreen
                        referrerPolicy="strict-origin-when-cross-origin"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-sm text-gray-400">
                        {previewUrlError ?? 'Loading preview…'}
                      </div>
                    )}
                  </div>
                  {previewLesson.videos[previewVideoIndex] && (
                    <p className="text-xs text-gray-500 mt-2">
                      {previewLesson.videos[previewVideoIndex].title || `Part ${previewVideoIndex + 1}`}
                    </p>
                  )}
                </div>
              )}

              {/* Resources */}
              {previewLesson.resources.length > 0 && (
                <div>
                  <h3 className="text-base font-medium text-white mb-3">Resources</h3>
                  <div className="space-y-2">
                    {previewLesson.resources.map((resource) => (
                      <a
                        key={resource.id}
                        href={getStaticUrl(resource.file_path)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-3 p-3 bg-gray-700 rounded-lg hover:bg-gray-600 transition-colors"
                      >
                        <svg className="w-5 h-5 text-emerald-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                        </svg>
                        <span className="text-gray-300 text-sm truncate">{resource.title || 'Resource'}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {previewLesson.videos.length === 0 && previewLesson.resources.length === 0 && (
                <p className="text-gray-500 text-center py-8 text-sm">No content added to this lesson yet.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════ Delete Confirmation ════════════════════ */}
      {deleteConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-gray-800 rounded-xl max-w-sm w-full p-5 sm:p-6 text-center">
            <div className="w-14 h-14 bg-red-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-7 h-7 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <h3 className="text-lg font-semibold text-white mb-2">Delete Lesson?</h3>
            <p className="text-gray-400 mb-5 text-sm">
              This will permanently delete this lesson, all its sub-lessons, videos, and resources. This cannot be undone.
            </p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteConfirm(null)} className="flex-1 py-2.5 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 transition-colors text-sm">
                Cancel
              </button>
              <button onClick={() => handleDelete(deleteConfirm)} disabled={deleting} className="flex-1 py-2.5 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 text-sm font-medium">
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function LessonsPage() {
  return (
    <Suspense>
      <LessonsPageContent />
    </Suspense>
  );
}
