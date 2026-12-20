'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ActivityFlagType,
  PlaybackSummary,
  StudentActivity,
  getSuspiciousActivity,
  revokeUserAccess,
} from '@/lib/api';

export const FLAG_STYLES: Record<ActivityFlagType, { icon: string; className: string }> = {
  skimming: { icon: '⚡', className: 'bg-red-500/15 text-red-300 border-red-500/40' },
  new_videos: { icon: '📥', className: 'bg-orange-500/15 text-orange-300 border-orange-500/40' },
  device_switching: { icon: '🔁', className: 'bg-purple-500/15 text-purple-300 border-purple-500/40' },
  // Info-only flags: context, never a reason to revoke on their own.
  many_devices: { icon: '📱', className: 'bg-gray-700/60 text-gray-400 border-gray-600' },
  rate_cap: { icon: '⛔', className: 'bg-gray-700/60 text-gray-400 border-gray-600' },
};

export const reviewFlagCount = (s: StudentActivity) => s.flags.filter((f) => f.severity === 'review').length;

export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', {
    timeZone: 'Asia/Kathmandu',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });

export function FlagChips({ student, reviewOnly = false }: { student: StudentActivity; reviewOnly?: boolean }) {
  const flags = reviewOnly ? student.flags.filter((f) => f.severity === 'review') : student.flags;
  return (
    <div className="flex flex-wrap gap-2">
      {flags.map((f) => (
        <span
          key={f.type}
          title={`${f.severity === 'review' ? 'Needs review' : 'Info only'} · around ${formatDateTime(f.at)} (Nepal time)`}
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-xs ${FLAG_STYLES[f.type].className}`}
        >
          <span>{FLAG_STYLES[f.type].icon}</span>
          {f.label}
        </span>
      ))}
    </div>
  );
}

/** Confirmation modal shared by the dashboard alert and the playback page. */
export function RevokeAccessModal({
  student,
  onClose,
  onRevoked,
}: {
  student: StudentActivity;
  onClose: () => void;
  onRevoked: (userId: string) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleRevoke = async () => {
    setLoading(true);
    setError('');
    try {
      await revokeUserAccess(student.user_id);
      onRevoked(student.user_id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke access');
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-[60] p-4" onClick={onClose}>
      <div className="bg-gray-800 rounded-xl max-w-md w-full p-6" onClick={(e) => e.stopPropagation()}>
        <div className="w-14 h-14 bg-red-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
          <svg className="w-7 h-7 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
          </svg>
        </div>
        <h3 className="text-lg font-semibold text-white text-center mb-1">Revoke access?</h3>
        <p className="text-gray-400 text-sm text-center mb-4">
          <span className="text-white font-medium">{student.student_name}</span>
          {student.student_name !== student.student_email && <> ({student.student_email})</>}
        </p>
        <div className="bg-gray-900/60 rounded-lg p-3 mb-4">
          <FlagChips student={student} />
        </div>
        <ul className="text-gray-400 text-xs space-y-1 mb-5 list-disc pl-5">
          <li>Signs the student out of every device immediately.</li>
          <li>Blocks logging in again until you restore access.</li>
          <li>Enrollments and progress are kept, so restoring is lossless.</li>
        </ul>
        {error && <p className="text-red-400 text-sm mb-3 text-center">{error}</p>}
        <div className="flex gap-3">
          <button
            onClick={onClose}
            disabled={loading}
            className="flex-1 py-2.5 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 transition disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={handleRevoke}
            disabled={loading}
            className="flex-1 py-2.5 bg-red-600 text-white rounded-lg hover:bg-red-700 transition disabled:opacity-50 font-medium"
          >
            {loading ? 'Revoking...' : 'Revoke access'}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Dashboard alert: lists active students flagged in the last few days and
 * prompts the admin to review or revoke. Renders nothing when all is clear.
 */
export default function SuspiciousActivityAlert({
  onChange,
  className = '',
}: {
  onChange?: () => void;
  className?: string;
}) {
  const [data, setData] = useState<PlaybackSummary | null>(null);
  const [error, setError] = useState('');
  const [revoking, setRevoking] = useState<StudentActivity | null>(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let cancelled = false;
    getSuspiciousActivity()
      .then((d) => !cancelled && setData(d))
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : 'Failed to load suspicious activity'));
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) {
    return (
      <div className="bg-red-500/10 border border-red-500/50 text-red-400 px-4 py-3 rounded-lg mb-8 text-sm">
        Couldn&apos;t check playback activity: {error}
      </div>
    );
  }
  if (!data) return null;

  const flagged = data.students;
  if (flagged.length === 0) {
    return (
      <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-5 py-4 mb-8 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="text-2xl">🛡️</span>
          <div>
            <p className="text-emerald-300 font-medium">No suspicious video activity</p>
            <p className="text-gray-400 text-sm">
              Checked {data.date_from} to {data.date_to}.{notice && ` ${notice}`}
            </p>
          </div>
        </div>
        <Link href="/dashboard/playback" className="text-sm text-emerald-400 hover:text-emerald-300 whitespace-nowrap">
          View playback activity →
        </Link>
      </div>
    );
  }

  return (
    // Fills the space it is given; only the student list scrolls, so the heading
    // and "All activity" link stay visible. min-h keeps it usable on short screens.
    <div className={`bg-red-500/10 border border-red-500/50 rounded-xl p-6 flex flex-col min-h-[18rem] ${className}`}>
      <div className="flex items-start justify-between gap-4 mb-4 shrink-0">
        <div className="flex items-start gap-3">
          <span className="text-2xl">🚨</span>
          <div>
            <h2 className="text-lg font-semibold text-white">
              Suspicious video activity: {flagged.length} student{flagged.length > 1 ? 's' : ''} need
              {flagged.length > 1 ? '' : 's'} review
            </h2>
            <p className="text-gray-400 text-sm mt-1">
              These patterns usually mean videos are being downloaded or an account is shared. Review the
              activity, then revoke access if it isn&apos;t legitimate. ({data.date_from} to {data.date_to})
            </p>
          </div>
        </div>
        <Link
          href="/dashboard/playback"
          className="text-sm text-red-300 hover:text-red-200 whitespace-nowrap"
        >
          All activity →
        </Link>
      </div>

      {notice && <p className="text-emerald-400 text-sm mb-3 shrink-0">{notice}</p>}

      <div className="flex-1 min-h-0 space-y-3 overflow-y-auto pr-1 -mr-1 [scrollbar-color:#4b5563_transparent]">
        {flagged.map((s) => (
          <div
            key={s.user_id}
            className="bg-gray-800 rounded-lg p-4 flex flex-col md:flex-row md:items-center gap-4 justify-between"
          >
            <div className="min-w-0">
              <p className="text-white font-medium truncate">{s.student_name}</p>
              <p className="text-gray-400 text-xs truncate mb-2">
                {s.student_name !== s.student_email && `${s.student_email} · `}
                {s.new_videos} new of {s.distinct_videos} videos · {s.distinct_ips} IPs · {s.distinct_devices} devices ·
                last played {formatDateTime(s.last_played)}
              </p>
              <FlagChips student={s} reviewOnly />
            </div>
            <div className="flex gap-2 shrink-0">
              <Link
                href={`/dashboard/playback?user=${s.user_id}`}
                className="px-4 py-2 bg-gray-700 text-gray-200 rounded-lg hover:bg-gray-600 transition text-sm"
              >
                Review
              </Link>
              <button
                onClick={() => setRevoking(s)}
                className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition text-sm font-medium"
              >
                Revoke access
              </button>
            </div>
          </div>
        ))}
      </div>

      {revoking && (
        <RevokeAccessModal
          student={revoking}
          onClose={() => setRevoking(null)}
          onRevoked={(id) => {
            setRevoking(null);
            setNotice(`Access revoked for ${revoking.student_name}.`);
            setData((d) => (d ? { ...d, students: d.students.filter((x) => x.user_id !== id) } : d));
            onChange?.();
          }}
        />
      )}
    </div>
  );
}
