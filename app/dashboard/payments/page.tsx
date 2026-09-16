'use client';

import { useEffect, useState } from 'react';
import { getEnrollments, approveEnrollment, Enrollment, Pagination } from '@/lib/api';
import Image from 'next/image';

export default function PaymentsPage() {
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedEnrollment, setSelectedEnrollment] = useState<Enrollment | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectModal, setShowRejectModal] = useState(false);

  useEffect(() => {
    fetchPendingPayments();
  }, [currentPage]);

  const fetchPendingPayments = async () => {
    setLoading(true);
    try {
      const data = await getEnrollments(currentPage, 10, 'pending');
      setEnrollments(data.data.enrollments);
      setPagination(data.data.pagination);
    } catch (error) {
      console.error('Failed to fetch payments:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (enrollment: Enrollment) => {
    setActionLoading(true);
    try {
      await approveEnrollment(enrollment.id, true);
      fetchPendingPayments();
      setSelectedEnrollment(null);
    } catch (error) {
      console.error('Failed to approve:', error);
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async () => {
    if (!selectedEnrollment) return;
    setActionLoading(true);
    try {
      await approveEnrollment(selectedEnrollment.id, false, rejectReason);
      fetchPendingPayments();
      setSelectedEnrollment(null);
      setShowRejectModal(false);
      setRejectReason('');
    } catch (error) {
      console.error('Failed to reject:', error);
    } finally {
      setActionLoading(false);
    }
  };

  const getImageUrl = (filePath: string | null) => {
    if (!filePath) return null;
    if (filePath.startsWith('http')) return filePath;
    return `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'}${filePath}`;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-emerald-500"></div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-white">Payment Approvals</h1>
        <p className="text-gray-400 mt-1">
          {pagination?.totalItems || 0} pending payment proofs
        </p>
      </div>

      {enrollments.length === 0 ? (
        <div className="bg-gray-800 rounded-xl p-12 text-center">
          <div className="text-5xl mb-4">🎉</div>
          <h2 className="text-xl font-semibold text-white mb-2">All Caught Up!</h2>
          <p className="text-gray-400">No pending payment proofs to review.</p>
        </div>
      ) : (
        <div className="grid gap-6">
          {enrollments.map((enrollment) => (
            <div
              key={enrollment.id}
              className="bg-gray-800 rounded-xl p-6 flex flex-col lg:flex-row gap-6"
            >
              {/* Payment Proof Image */}
              <div className="lg:w-80 flex-shrink-0">
                {enrollment.payment_proof_file ? (
                  <Image
                    src={getImageUrl(enrollment.payment_proof_file) || ''}
                    alt="Payment proof"
                    width={320}
                    height={240}
                    className="w-full h-48 object-cover rounded-lg cursor-pointer hover:opacity-90 transition"
                    onClick={() => setSelectedEnrollment(enrollment)}
                  />
                ) : (
                  <div className="w-full h-48 bg-gray-700 rounded-lg flex items-center justify-center">
                    <span className="text-gray-500">No image</span>
                  </div>
                )}
              </div>

              {/* Student Info */}
              <div className="flex-1">
                <div className="flex justify-between items-start mb-4">
                  <div>
                    <h3 className="text-lg font-semibold text-white">
                      {enrollment.user?.full_name || 'Unknown User'}
                    </h3>
                    <p className="text-gray-400">{enrollment.user?.email || 'No email'}</p>
                  </div>
                  <span className="px-3 py-1 bg-yellow-500/20 text-yellow-400 text-sm rounded-full">
                    Pending Review
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4 mb-6">
                  <div>
                    <p className="text-gray-500 text-sm">Course</p>
                    <p className="text-gray-300">
                      {enrollment.course?.title || 'Unknown Course'}
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-500 text-sm">Price</p>
                    <p className="text-gray-300">
                      {enrollment.course?.price ? `Rs. ${enrollment.course.price}` : '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-500 text-sm">Submitted</p>
                    <p className="text-gray-300">
                      {enrollment.created_at
                        ? new Date(enrollment.created_at).toLocaleString()
                        : '-'}
                    </p>
                  </div>
                  <div>
                    <p className="text-gray-500 text-sm">Status</p>
                    <p className="text-gray-300 capitalize">
                      {enrollment.status}
                    </p>
                  </div>
                </div>

                <div className="flex gap-3">
                  <button
                    onClick={() => setSelectedEnrollment(enrollment)}
                    className="px-4 py-2 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 transition"
                  >
                    View Full Image
                  </button>
                  <button
                    onClick={() => handleApprove(enrollment)}
                    disabled={actionLoading}
                    className="px-6 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition disabled:opacity-50"
                  >
                    Approve
                  </button>
                  <button
                    onClick={() => {
                      setSelectedEnrollment(enrollment);
                      setShowRejectModal(true);
                    }}
                    disabled={actionLoading}
                    className="px-6 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition disabled:opacity-50"
                  >
                    Reject
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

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

      {/* Image Preview Modal */}
      {selectedEnrollment && !showRejectModal && (
        <div
          className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4"
          onClick={() => setSelectedEnrollment(null)}
        >
          <div
            className="max-w-4xl w-full max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-center gap-4 mb-4 flex-shrink-0">
              <div className="min-w-0">
                <h2 className="text-lg sm:text-xl font-bold text-white truncate">
                  {selectedEnrollment.user?.full_name || 'Unknown User'}
                </h2>
                <p className="text-sm sm:text-base text-gray-400 truncate">
                  {selectedEnrollment.user?.email || 'No email'}
                </p>
              </div>
              <button
                onClick={() => setSelectedEnrollment(null)}
                className="text-gray-400 hover:text-white flex-shrink-0"
                aria-label="Close image preview"
              >
                <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>

            {selectedEnrollment.payment_proof_file && (
              <div className="flex-1 min-h-0 flex items-center justify-center overflow-auto">
                <Image
                  src={getImageUrl(selectedEnrollment.payment_proof_file) || ''}
                  alt="Payment proof"
                  width={1200}
                  height={800}
                  sizes="(max-width: 896px) 100vw, 896px"
                  className="max-h-full max-w-full w-auto h-auto object-contain rounded-lg"
                />
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3 mt-4 flex-shrink-0">
              <button
                onClick={() => handleApprove(selectedEnrollment)}
                disabled={actionLoading}
                className="flex-1 py-3 bg-emerald-600 text-white font-medium rounded-lg hover:bg-emerald-700 transition disabled:opacity-50"
              >
                {actionLoading ? 'Processing...' : 'Approve'}
              </button>
              <button
                onClick={() => setShowRejectModal(true)}
                disabled={actionLoading}
                className="flex-1 py-3 bg-red-600 text-white font-medium rounded-lg hover:bg-red-700 transition disabled:opacity-50"
              >
                Reject
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {showRejectModal && selectedEnrollment && (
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
            <h2 className="text-xl font-bold text-white mb-4">Reject Payment</h2>
            <p className="text-gray-400 mb-4">
              Provide a reason for rejecting {selectedEnrollment.user?.full_name || 'this user'}&apos;s payment.
            </p>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Reason for rejection (e.g., unclear screenshot, incorrect amount)"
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
