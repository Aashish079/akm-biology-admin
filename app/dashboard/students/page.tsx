'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { getStudents, verifyStudent, getEnrollments, deleteEnrollment, Student, Enrollment, Pagination } from '@/lib/api';
import Image from 'next/image';

type StatusFilter = 'all' | 'pending' | 'approved' | 'rejected';

function StudentsPageContent() {
  const searchParams = useSearchParams();
  const initialStatus = (searchParams.get('status') as StatusFilter) || 'all';

  const [students, setStudents] = useState<Student[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<StatusFilter>(initialStatus);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectModal, setShowRejectModal] = useState(false);

  const [studentEnrollments, setStudentEnrollments] = useState<Enrollment[]>([]);
  const [enrollmentsLoading, setEnrollmentsLoading] = useState(false);
  const [unenrollConfirm, setUnenrollConfirm] = useState<Enrollment | null>(null);
  const [unenrollLoading, setUnenrollLoading] = useState(false);

  useEffect(() => {
    fetchStudents();
  }, [filter, currentPage]);

  const fetchStudents = async () => {
    setLoading(true);
    try {
      const data = await getStudents(currentPage, 10, filter);
      setStudents(data.data);
      setPagination(data.pagination);
    } catch (error) {
      console.error('Failed to fetch students:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (student: Student) => {
    setActionLoading(true);
    try {
      await verifyStudent(student.id, 'approve');
      fetchStudents();
      setSelectedStudent(null);
    } catch (error) {
      console.error('Failed to approve student:', error);
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async () => {
    if (!selectedStudent) return;
    setActionLoading(true);
    try {
      await verifyStudent(selectedStudent.id, 'reject', rejectReason);
      fetchStudents();
      setSelectedStudent(null);
      setShowRejectModal(false);
      setRejectReason('');
    } catch (error) {
      console.error('Failed to reject student:', error);
    } finally {
      setActionLoading(false);
    }
  };

  const openStudentModal = async (student: Student) => {
    setSelectedStudent(student);
    setStudentEnrollments([]);
    setEnrollmentsLoading(true);
    try {
      const res = await getEnrollments(1, 100, undefined, undefined, student.id);
      setStudentEnrollments(res.data.enrollments);
    } catch {
      // non-critical – modal still works without enrollment list
    } finally {
      setEnrollmentsLoading(false);
    }
  };

  const handleUnenroll = async () => {
    if (!unenrollConfirm) return;
    setUnenrollLoading(true);
    try {
      await deleteEnrollment(unenrollConfirm.id);
      setStudentEnrollments((prev) => prev.filter((e) => e.id !== unenrollConfirm.id));
      setUnenrollConfirm(null);
    } catch (error) {
      console.error('Failed to unenroll student:', error);
    } finally {
      setUnenrollLoading(false);
    }
  };

  const getStatusBadge = (student: Student) => {
    const status = student.payment_proof?.status || 'pending';
    const styles = {
      pending: 'bg-yellow-500/20 text-yellow-400',
      approved: 'bg-emerald-500/20 text-emerald-400',
      rejected: 'bg-red-500/20 text-red-400',
    };
    return (
      <span className={`px-2 py-1 rounded text-xs font-medium ${styles[status]}`}>
        {status.charAt(0).toUpperCase() + status.slice(1)}
      </span>
    );
  };

  const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';

  // Helper to construct proper image URL for both CloudFront and local files
  const getImageUrl = (filePath: string | null | undefined): string | null => {
    if (!filePath) return null;
    // If it's already a full URL (CloudFront/S3), return as-is
    if (filePath.startsWith('http://') || filePath.startsWith('https://')) {
      return filePath;
    }
    // Local static files
    if (filePath.startsWith('/static/')) {
      return `${API_URL}${filePath}`;
    }
    return `${API_URL}/static/${filePath}`;
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-2xl font-bold text-white">Student Management</h1>
          <p className="text-gray-400 mt-1">
            {pagination?.totalItems || 0} total students
          </p>
        </div>

        <div className="flex gap-2">
          {(['all', 'pending', 'approved', 'rejected'] as const).map((status) => (
            <button
              key={status}
              onClick={() => {
                setFilter(status);
                setCurrentPage(1);
              }}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
                filter === status
                  ? 'bg-emerald-600 text-white'
                  : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
              }`}
            >
              {status.charAt(0).toUpperCase() + status.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-emerald-500"></div>
        </div>
      ) : students.length === 0 ? (
        <div className="bg-gray-800 rounded-lg p-8 text-center">
          <p className="text-gray-400">No students found</p>
        </div>
      ) : (
        <>
          <div className="bg-gray-800 rounded-xl overflow-hidden">
            <table className="w-full">
              <thead className="bg-gray-700">
                <tr>
                  <th className="px-6 py-4 text-left text-sm font-medium text-gray-300">
                    Student
                  </th>
                  <th className="px-6 py-4 text-left text-sm font-medium text-gray-300">
                    Contact
                  </th>
                  <th className="px-6 py-4 text-left text-sm font-medium text-gray-300">
                    Status
                  </th>
                  <th className="px-6 py-4 text-left text-sm font-medium text-gray-300">
                    Submitted
                  </th>
                  <th className="px-6 py-4 text-left text-sm font-medium text-gray-300">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-700">
                {students.map((student) => (
                  <tr key={student.id} className="hover:bg-gray-750">
                    <td className="px-6 py-4">
                      <div>
                        <p className="text-white font-medium">{student.full_name}</p>
                        <p className="text-gray-400 text-sm">{student.email}</p>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-gray-300">
                        {student.student_profile?.phone || '-'}
                      </p>
                      <p className="text-gray-500 text-sm">
                        {student.student_profile?.location || '-'}
                      </p>
                    </td>
                    <td className="px-6 py-4">{getStatusBadge(student)}</td>
                    <td className="px-6 py-4 text-gray-400 text-sm">
                      {student.payment_proof?.submitted_at
                        ? new Date(student.payment_proof.submitted_at).toLocaleDateString()
                        : '-'}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex gap-2">
                        <button
                          onClick={() => openStudentModal(student)}
                          className="px-3 py-1.5 bg-gray-700 text-gray-300 text-sm rounded hover:bg-gray-600 transition"
                        >
                          View
                        </button>
                        {student.payment_proof?.status === 'pending' && (
                          <>
                            <button
                              onClick={() => handleApprove(student)}
                              className="px-3 py-1.5 bg-emerald-600 text-white text-sm rounded hover:bg-emerald-700 transition"
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => {
                                setSelectedStudent(student);
                                setShowRejectModal(true);
                              }}
                              className="px-3 py-1.5 bg-red-600 text-white text-sm rounded hover:bg-red-700 transition"
                            >
                              Reject
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {pagination && pagination.totalPages > 1 && (
            <div className="flex justify-center gap-2 mt-6">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={!pagination.hasPrevPage}
                className="px-4 py-2 bg-gray-700 text-gray-300 rounded disabled:opacity-50"
              >
                Previous
              </button>
              <span className="px-4 py-2 text-gray-400">
                Page {pagination.currentPage} of {pagination.totalPages}
              </span>
              <button
                onClick={() => setCurrentPage((p) => p + 1)}
                disabled={!pagination.hasNextPage}
                className="px-4 py-2 bg-gray-700 text-gray-300 rounded disabled:opacity-50"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}

      {/* Student Detail Modal */}
      {selectedStudent && !showRejectModal && (
        <div
          className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4"
          onClick={() => setSelectedStudent(null)}
        >
          <div
            className="bg-gray-800 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-6 border-b border-gray-700">
              <div className="flex justify-between items-start">
                <div>
                  <h2 className="text-xl font-bold text-white">
                    {selectedStudent.full_name}
                  </h2>
                  <p className="text-gray-400">{selectedStudent.email}</p>
                </div>
                <button
                  onClick={() => setSelectedStudent(null)}
                  className="text-gray-400 hover:text-white"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M6 18L18 6M6 6l12 12"
                    />
                  </svg>
                </button>
              </div>
            </div>

            <div className="p-6 space-y-6">
              {/* Student Info */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-gray-400 text-sm">Phone</p>
                  <p className="text-white">
                    {selectedStudent.student_profile?.phone || 'Not provided'}
                  </p>
                </div>
                <div>
                  <p className="text-gray-400 text-sm">Location</p>
                  <p className="text-white">
                    {selectedStudent.student_profile?.location || 'Not provided'}
                  </p>
                </div>
                <div>
                  <p className="text-gray-400 text-sm">Status</p>
                  {getStatusBadge(selectedStudent)}
                </div>
                <div>
                  <p className="text-gray-400 text-sm">Registered</p>
                  <p className="text-white">
                    {new Date(selectedStudent.created_at).toLocaleDateString()}
                  </p>
                </div>
              </div>

              {/* Enrollments */}
              <div>
                <p className="text-gray-400 text-sm mb-2">Course Enrollments</p>
                {enrollmentsLoading ? (
                  <div className="flex items-center gap-2 text-gray-500 text-sm py-2">
                    <div className="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-emerald-500" />
                    Loading enrollments...
                  </div>
                ) : studentEnrollments.length === 0 ? (
                  <p className="text-gray-500 text-sm py-2">No enrollments found.</p>
                ) : (
                  <div className="space-y-2">
                    {studentEnrollments.map((enrollment) => (
                      <div
                        key={enrollment.id}
                        className="flex items-center justify-between gap-3 bg-gray-700 rounded-lg px-4 py-3"
                      >
                        <div className="min-w-0">
                          <p className="text-white text-sm font-medium truncate">
                            {enrollment.course?.title ?? 'Unknown Course'}
                          </p>
                          <span
                            className={`text-xs font-medium ${
                              enrollment.status === 'approved'
                                ? 'text-emerald-400'
                                : enrollment.status === 'rejected'
                                ? 'text-red-400'
                                : 'text-yellow-400'
                            }`}
                          >
                            {enrollment.status.charAt(0).toUpperCase() + enrollment.status.slice(1)}
                          </span>
                        </div>
                        <button
                          onClick={() => setUnenrollConfirm(enrollment)}
                          className="flex-shrink-0 px-3 py-1.5 text-xs font-medium bg-red-500/20 text-red-400 rounded-lg hover:bg-red-500/30 transition"
                        >
                          Unenroll
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Payment Proof */}
              {selectedStudent.payment_proof && (
                <div>
                  <p className="text-gray-400 text-sm mb-2">Payment Proof</p>
                  <div className="bg-gray-700 rounded-lg p-4">
                    {getImageUrl(selectedStudent.payment_proof.file_path) && (
                      <Image
                        src={getImageUrl(selectedStudent.payment_proof.file_path)!}
                        alt="Payment proof"
                        width={600}
                        height={400}
                        className="w-full rounded-lg"
                      />
                    )}
                  </div>
                </div>
              )}

              {/* Actions */}
              {selectedStudent.payment_proof?.status === 'pending' && (
                <div className="flex gap-3 pt-4 border-t border-gray-700">
                  <button
                    onClick={() => handleApprove(selectedStudent)}
                    disabled={actionLoading}
                    className="flex-1 py-3 bg-emerald-600 text-white font-medium rounded-lg hover:bg-emerald-700 transition disabled:opacity-50"
                  >
                    {actionLoading ? 'Processing...' : 'Approve Student'}
                  </button>
                  <button
                    onClick={() => setShowRejectModal(true)}
                    disabled={actionLoading}
                    className="flex-1 py-3 bg-red-600 text-white font-medium rounded-lg hover:bg-red-700 transition disabled:opacity-50"
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Unenroll Confirmation Modal */}
      {unenrollConfirm && (
        <div
          className="fixed inset-0 bg-black/70 flex items-center justify-center z-[60] p-4"
          onClick={() => setUnenrollConfirm(null)}
        >
          <div
            className="bg-gray-800 rounded-xl max-w-sm w-full p-6 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-14 h-14 bg-red-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg className="w-7 h-7 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7a4 4 0 11-8 0 4 4 0 018 0zM9 14a6 6 0 00-6 6v1h12v-1a6 6 0 00-6-6zM21 12h-6" />
              </svg>
            </div>
            <h3 className="text-lg font-semibold text-white mb-1">Unenroll Student?</h3>
            <p className="text-gray-400 text-sm mb-1">
              Remove <span className="text-white font-medium">{selectedStudent?.full_name}</span> from
            </p>
            <p className="text-emerald-400 font-medium text-sm mb-5">
              {unenrollConfirm.course?.title ?? 'this course'}
            </p>
            <p className="text-gray-500 text-xs mb-6">
              This will permanently delete the enrollment record. The student will need to re-enroll to regain access.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setUnenrollConfirm(null)}
                disabled={unenrollLoading}
                className="flex-1 py-2.5 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 transition disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleUnenroll}
                disabled={unenrollLoading}
                className="flex-1 py-2.5 bg-red-600 text-white rounded-lg hover:bg-red-700 transition disabled:opacity-50 font-medium"
              >
                {unenrollLoading ? 'Removing...' : 'Unenroll'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {showRejectModal && selectedStudent && (
        <div
          className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4"
          onClick={() => {
            setShowRejectModal(false);
            setRejectReason('');
          }}
        >
          <div
            className="bg-gray-800 rounded-xl max-w-md w-full p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-xl font-bold text-white mb-4">Reject Student</h2>
            <p className="text-gray-400 mb-4">
              Provide a reason for rejecting {selectedStudent.full_name}&apos;s application.
            </p>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Reason for rejection (optional)"
              className="w-full px-4 py-3 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-400 focus:ring-2 focus:ring-red-500 focus:border-transparent resize-none"
              rows={4}
            />
            <div className="flex gap-3 mt-4">
              <button
                onClick={() => {
                  setShowRejectModal(false);
                  setRejectReason('');
                }}
                className="flex-1 py-2 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 transition"
              >
                Cancel
              </button>
              <button
                onClick={handleReject}
                disabled={actionLoading}
                className="flex-1 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition disabled:opacity-50"
              >
                {actionLoading ? 'Rejecting...' : 'Confirm Reject'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function StudentsPage() {
  return (
    <Suspense>
      <StudentsPageContent />
    </Suspense>
  );
}
