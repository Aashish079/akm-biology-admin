'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { getCourses, getLessons, createLesson, updateLesson, deleteLesson, addLessonVideos, addLessonResources, deleteVideo, deleteResource, Course, Lesson, getBunnyEmbedUrl, getStaticUrl } from '@/lib/api';

export default function LessonsPage() {
  const params = useParams();
  const courseId = params.courseId as string;

  const [course, setCourse] = useState<Course | null>(null);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Modal states
  const [showModal, setShowModal] = useState(false);
  const [editingLesson, setEditingLesson] = useState<Lesson | null>(null);
  const [formData, setFormData] = useState({ title: '', description: '' });
  const [videoFiles, setVideoFiles] = useState<File[]>([]);
  const [resourceFiles, setResourceFiles] = useState<File[]>([]);
  const [deletingVideoId, setDeletingVideoId] = useState<string | null>(null);
  const [deletingResourceId, setDeletingResourceId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Preview modal
  const [previewLesson, setPreviewLesson] = useState<Lesson | null>(null);

  // Delete confirmation
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Upload progress
  const [uploadProgress, setUploadProgress] = useState(0);

  useEffect(() => {
    fetchData();
  }, [courseId]);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [coursesRes, lessonsRes] = await Promise.all([
        getCourses(),
        getLessons(courseId),
      ]);
      const found = coursesRes.data.find((c) => c.id === courseId);
      setCourse(found || null);
      setLessons(lessonsRes.data.lessons);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const openCreateModal = () => {
    setEditingLesson(null);
    setFormData({ title: '', description: '' });
    setVideoFiles([]);
    setResourceFiles([]);
    setShowModal(true);
  };

  const openEditModal = (lesson: Lesson) => {
    setEditingLesson(lesson);
    setFormData({
      title: lesson.title,
      description: lesson.description || '',
    });
    setVideoFiles([]);
    setResourceFiles([]);
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setUploadProgress(0);

    try {
      if (editingLesson) {
        await updateLesson(editingLesson.id, formData);
        if (videoFiles.length > 0) {
          await addLessonVideos(editingLesson.id, videoFiles, (percent) => setUploadProgress(percent));
        }
        if (resourceFiles.length > 0) {
          await addLessonResources(editingLesson.id, resourceFiles);
        }
      } else {
        await createLesson(
          courseId,
          formData,
          videoFiles.length > 0 ? videoFiles : undefined,
          resourceFiles.length > 0 ? resourceFiles : undefined,
          (percent) => setUploadProgress(percent)
        );
      }
      setShowModal(false);
      fetchData();
    } catch (err) {
      if (err instanceof Error) {
        if (err.message.includes('Network')) {
          setError('Network error - please check your connection and try again');
        } else if (err.message.includes('413')) {
          setError('File too large - please reduce video file size');
        } else if (err.message.includes('timeout')) {
          setError('Upload timed out - please try with a smaller file or check your connection');
        } else {
          setError(err.message);
        }
      } else {
        setError('Operation failed');
      }
    } finally {
      setSubmitting(false);
      setUploadProgress(0);
    }
  };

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

  const handleVideoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setVideoFiles(Array.from(e.target.files));
    }
  };

  const handleResourceFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setResourceFiles(Array.from(e.target.files));
    }
  };

  const handleDeleteVideoInModal = async (videoId: string) => {
    setDeletingVideoId(videoId);
    try {
      await deleteVideo(videoId);
      setEditingLesson((prev) =>
        prev ? { ...prev, videos: prev.videos.filter((v) => v.id !== videoId) } : prev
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
        prev ? { ...prev, resources: prev.resources.filter((r) => r.id !== resourceId) } : prev
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete resource');
    } finally {
      setDeletingResourceId(null);
    }
  };

  return (
    <div>
      {/* Breadcrumb */}
      <div className="mb-4 sm:mb-6">
        <Link href="/dashboard/courses" className="text-gray-400 hover:text-white transition-colors inline-flex items-center gap-2 text-sm sm:text-base">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          Back to Courses
        </Link>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white">
            {course?.title || 'Course'} - Lessons
          </h1>
          <p className="text-gray-400 mt-1 text-sm sm:text-base">
            {lessons.length} lesson{lessons.length !== 1 ? 's' : ''}
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors flex items-center justify-center gap-2 w-full sm:w-auto"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Add Lesson
        </button>
      </div>

      {/* Error Message */}
      {error && (
        <div className="mb-6 bg-red-500/10 border border-red-500 text-red-500 px-4 py-3 rounded-lg">
          {error}
        </div>
      )}

      {/* Lessons List */}
      {loading ? (
        <div className="flex justify-center py-12">
          <svg className="animate-spin w-8 h-8 text-emerald-500" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
          </svg>
        </div>
      ) : lessons.length === 0 ? (
        <div className="bg-gray-800 rounded-xl p-8 sm:p-12 text-center">
          <div className="w-14 h-14 sm:w-16 sm:h-16 bg-gray-700 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-7 h-7 sm:w-8 sm:h-8 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
          </div>
          <h3 className="text-base sm:text-lg font-semibold text-white mb-2">No lessons yet</h3>
          <p className="text-gray-400 mb-4 text-sm sm:text-base">Get started by creating your first lesson</p>
          <button
            onClick={openCreateModal}
            className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors"
          >
            Create Lesson
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {lessons.map((lesson, index) => (
            <div
              key={lesson.id}
              className="bg-gray-800 rounded-xl border border-gray-700 hover:border-gray-600 transition-colors overflow-hidden"
            >
              <div className="p-4 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="flex items-start gap-3 sm:gap-4">
                    <div className="w-8 h-8 sm:w-10 sm:h-10 bg-emerald-600 rounded-lg flex items-center justify-center text-white font-semibold flex-shrink-0 text-sm sm:text-base">
                      {index + 1}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-base sm:text-lg font-semibold text-white break-words">{lesson.title}</h3>
                      {lesson.description && (
                        <p className="text-gray-400 mt-1 text-sm sm:text-base line-clamp-2">{lesson.description}</p>
                      )}
                      <div className="flex items-center gap-3 sm:gap-4 mt-3 text-xs sm:text-sm text-gray-500">
                        <span className="flex items-center gap-1">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                          {lesson.videos.length} video{lesson.videos.length !== 1 ? 's' : ''}
                        </span>
                        <span className="flex items-center gap-1">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                          </svg>
                          {lesson.resources.length} resource{lesson.resources.length !== 1 ? 's' : ''}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 self-end sm:self-start">
                    <button
                      onClick={() => setPreviewLesson(lesson)}
                      className="p-2 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 transition-colors"
                      title="Preview"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      </svg>
                    </button>
                    <button
                      onClick={() => openEditModal(lesson)}
                      className="p-2 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 transition-colors"
                      title="Edit"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
                      </svg>
                    </button>
                    <button
                      onClick={() => setDeleteConfirm(lesson.id)}
                      className="p-2 bg-red-500/20 text-red-400 rounded-lg hover:bg-red-500/30 transition-colors"
                      title="Delete"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-2 sm:p-4 overflow-y-auto">
          <div className="bg-gray-800 rounded-xl max-w-lg w-full p-4 sm:p-6 my-4 sm:my-8">
            <h2 className="text-lg sm:text-xl font-semibold text-white mb-4 sm:mb-6">
              {editingLesson ? 'Edit Lesson' : 'Create Lesson'}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Title
                </label>
                <input
                  type="text"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  required
                  className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-lg text-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none"
                  placeholder="Lesson title"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Description
                </label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  rows={3}
                  className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-lg text-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none resize-none"
                  placeholder="Lesson description (optional)"
                />
              </div>

              {!editingLesson && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-2">
                      Video Files
                    </label>
                    <div className="border-2 border-dashed border-gray-600 rounded-lg p-4 sm:p-6 text-center hover:border-gray-500 transition-colors">
                      <input
                        type="file"
                        accept="video/*"
                        multiple
                        onChange={handleVideoFileChange}
                        className="hidden"
                        id="video-upload"
                      />
                      <label htmlFor="video-upload" className="cursor-pointer">
                        <svg className="w-8 h-8 sm:w-10 sm:h-10 text-gray-500 mx-auto mb-2 sm:mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                        </svg>
                        <p className="text-gray-400 text-sm sm:text-base">
                          {videoFiles.length > 0
                            ? `${videoFiles.length} video(s) selected`
                            : 'Click to upload videos'}
                        </p>
                      </label>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-2">
                      Resources (PDF, DOC, etc.)
                    </label>
                    <div className="border-2 border-dashed border-gray-600 rounded-lg p-4 sm:p-6 text-center hover:border-gray-500 transition-colors">
                      <input
                        type="file"
                        accept=".pdf,.doc,.docx,.ppt,.pptx"
                        multiple
                        onChange={handleResourceFileChange}
                        className="hidden"
                        id="resource-upload"
                      />
                      <label htmlFor="resource-upload" className="cursor-pointer">
                        <svg className="w-8 h-8 sm:w-10 sm:h-10 text-gray-500 mx-auto mb-2 sm:mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                        <p className="text-gray-400 text-sm sm:text-base">
                          {resourceFiles.length > 0
                            ? `${resourceFiles.length} file(s) selected`
                            : 'Click to upload resources'}
                        </p>
                      </label>
                    </div>
                  </div>
                </>
              )}

              {editingLesson && (
                <div className="space-y-4">
                  {/* Existing videos */}
                  {editingLesson.videos.length > 0 && (
                    <div>
                      <h4 className="text-sm font-medium text-gray-300 mb-2">Existing Videos</h4>
                      <div className="space-y-2">
                        {editingLesson.videos.map((video) => (
                          <div key={video.id} className="flex items-center justify-between p-2 bg-gray-700 rounded-lg">
                            <span className="text-gray-300 text-sm truncate flex-1">{video.title || video.video_id}</span>
                            <button
                              type="button"
                              onClick={() => handleDeleteVideoInModal(video.id)}
                              disabled={deletingVideoId === video.id}
                              className="ml-2 p-1 text-red-400 hover:text-red-300 disabled:opacity-50 flex-shrink-0"
                              title="Delete video"
                            >
                              {deletingVideoId === video.id ? (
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
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Existing resources */}
                  {editingLesson.resources.length > 0 && (
                    <div>
                      <h4 className="text-sm font-medium text-gray-300 mb-2">Existing Resources</h4>
                      <div className="space-y-2">
                        {editingLesson.resources.map((resource) => (
                          <div key={resource.id} className="flex items-center justify-between p-2 bg-gray-700 rounded-lg">
                            <span className="text-gray-300 text-sm truncate flex-1">{resource.title || 'Resource'}</span>
                            <button
                              type="button"
                              onClick={() => handleDeleteResourceInModal(resource.id)}
                              disabled={deletingResourceId === resource.id}
                              className="ml-2 p-1 text-red-400 hover:text-red-300 disabled:opacity-50 flex-shrink-0"
                              title="Delete resource"
                            >
                              {deletingResourceId === resource.id ? (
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
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Add more videos */}
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-2">Add Videos</label>
                    <div className="border-2 border-dashed border-gray-600 rounded-lg p-4 text-center hover:border-gray-500 transition-colors">
                      <input type="file" accept="video/*" multiple onChange={handleVideoFileChange} className="hidden" id="edit-video-upload" />
                      <label htmlFor="edit-video-upload" className="cursor-pointer text-gray-400 text-sm">
                        {videoFiles.length > 0 ? `${videoFiles.length} video(s) selected` : 'Click to add videos'}
                      </label>
                    </div>
                  </div>

                  {/* Add more resources */}
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-2">Add Resources</label>
                    <div className="border-2 border-dashed border-gray-600 rounded-lg p-4 text-center hover:border-gray-500 transition-colors">
                      <input type="file" accept=".pdf,.doc,.docx,.ppt,.pptx" multiple onChange={handleResourceFileChange} className="hidden" id="edit-resource-upload" />
                      <label htmlFor="edit-resource-upload" className="cursor-pointer text-gray-400 text-sm">
                        {resourceFiles.length > 0 ? `${resourceFiles.length} file(s) selected` : 'Click to add resources'}
                      </label>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  disabled={submitting}
                  className="flex-1 py-3 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-3 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition-colors disabled:opacity-50"
                >
                  {submitting ? 'Uploading...' : editingLesson ? 'Update' : 'Create'}
                </button>
              </div>

              {submitting && uploadProgress > 0 && (
                <div className="mt-4">
                  <div className="flex justify-between text-sm text-gray-400 mb-1">
                    <span>Uploading files...</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="w-full bg-gray-700 rounded-full h-2">
                    <div
                      className="bg-emerald-500 h-2 rounded-full transition-all duration-300"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewLesson && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-2 sm:p-4 overflow-y-auto">
          <div className="bg-gray-800 rounded-xl max-w-4xl w-full my-4 sm:my-8">
            <div className="p-4 sm:p-6 border-b border-gray-700 flex items-center justify-between gap-4">
              <h2 className="text-lg sm:text-xl font-semibold text-white line-clamp-1">{previewLesson.title}</h2>
              <button
                onClick={() => setPreviewLesson(null)}
                className="text-gray-400 hover:text-white transition-colors"
              >
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="p-4 sm:p-6">
              {previewLesson.description && (
                <p className="text-gray-400 mb-4 sm:mb-6 text-sm sm:text-base">{previewLesson.description}</p>
              )}

              {previewLesson.videos.length > 0 && (
                <div className="mb-4 sm:mb-6">
                  <h3 className="text-base sm:text-lg font-medium text-white mb-3 sm:mb-4">Videos</h3>
                  <div className="aspect-video bg-black rounded-lg overflow-hidden">
                    <iframe
                      src={getBunnyEmbedUrl(previewLesson.videos[0].video_id)}
                      className="w-full h-full"
                      allowFullScreen
                    />
                  </div>
                  {previewLesson.videos.length > 1 && (
                    <div className="mt-3 sm:mt-4 flex flex-wrap gap-2">
                      {previewLesson.videos.map((video, idx) => (
                        <span key={video.id} className="px-2 sm:px-3 py-1 bg-gray-700 text-gray-300 rounded-lg text-xs sm:text-sm">
                          {video.title || `Part ${idx + 1}`}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {previewLesson.resources.length > 0 && (
                <div>
                  <h3 className="text-base sm:text-lg font-medium text-white mb-3 sm:mb-4">Resources</h3>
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
                        <span className="text-gray-300 text-sm sm:text-base truncate">{resource.title || 'Resource'}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {previewLesson.videos.length === 0 && previewLesson.resources.length === 0 && (
                <p className="text-gray-500 text-center py-8">No content available for this lesson.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-2 sm:p-4">
          <div className="bg-gray-800 rounded-xl max-w-sm w-full p-4 sm:p-6 text-center">
            <div className="w-14 h-14 sm:w-16 sm:h-16 bg-red-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-7 h-7 sm:w-8 sm:h-8 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
              </svg>
            </div>
            <h3 className="text-lg sm:text-xl font-semibold text-white mb-2">Delete Lesson?</h3>
            <p className="text-gray-400 mb-4 sm:mb-6 text-sm sm:text-base">
              This will permanently delete this lesson and all its videos and notes. This action cannot be undone.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setDeleteConfirm(null)}
                className="flex-1 py-3 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => handleDelete(deleteConfirm)}
                disabled={deleting}
                className="flex-1 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
