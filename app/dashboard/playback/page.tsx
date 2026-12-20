'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Course,
  Pagination,
  PlaybackGrant,
  PlaybackSummary,
  StudentActivity,
  getCourses,
  getPlaybackGrants,
  getPlaybackSummary,
  restoreUserAccess,
} from '@/lib/api';
import { FlagChips, RevokeAccessModal, formatDateTime, reviewFlagCount } from './SuspiciousActivity';

const PAGE_SIZE = 25;

// Dates are Nepal calendar days, matching how the backend buckets them.
const nepalToday = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kathmandu' });
const daysAgo = (n: number) => {
  const d = new Date(`${nepalToday()}T00:00:00`);
  d.setDate(d.getDate() - n);
  return d.toLocaleDateString('en-CA');
};

/** "Chrome · macOS" style summary, so the table doesn't show a raw UA string. */
const shortUserAgent = (ua: string | null) => {
  if (!ua) return '—';
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome'
    : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : /curl|python|wget|yt-dlp/i.test(ua) ? 'Script' : 'Other';
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows'
    : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
  return os ? `${browser} · ${os}` : browser;
};

function PlaybackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedUserId = searchParams.get('user') ?? '';

  const [tab, setTab] = useState<'students' | 'log'>(selectedUserId ? 'log' : 'students');
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseId, setCourseId] = useState('');
  const [dateFrom, setDateFrom] = useState(daysAgo(6));
  const [dateTo, setDateTo] = useState(nepalToday());
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [onlyFlagged, setOnlyFlagged] = useState(false);

  const [summary, setSummary] = useState<PlaybackSummary | null>(null);
  const [grants, setGrants] = useState<PlaybackGrant[]>([]);
  const [pagination, setPagination] = useState<Pagination | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [revoking, setRevoking] = useState<StudentActivity | null>(null);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  useEffect(() => {
    getCourses().then((r) => setCourses(r.data)).catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [courseId, dateFrom, dateTo, debouncedSearch, selectedUserId]);

  const loadSummary = useCallback(async () => {
    const data = await getPlaybackSummary({ courseId, dateFrom, dateTo });
    setSummary(data);
  }, [courseId, dateFrom, dateTo]);

  const loadGrants = useCallback(async () => {
    const res = await getPlaybackGrants(page, PAGE_SIZE, {
      userId: selectedUserId || undefined,
      search: selectedUserId ? undefined : debouncedSearch,
      courseId,
      dateFrom,
      dateTo,
    });
    setGrants(res.data);
    setPagination(res.pagination);
  }, [page, selectedUserId, debouncedSearch, courseId, dateFrom, dateTo]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    // The summary also backs the student header on the log tab, so load both.
    Promise.all([loadSummary(), loadGrants()])
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : 'Failed to load playback activity'))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [loadSummary, loadGrants]);

  const students = useMemo(() => {
    const term = debouncedSearch.toLowerCase();
    return (summary?.students ?? []).filter(
      (s) =>
        (!onlyFlagged || reviewFlagCount(s) > 0) &&
        (!term || s.student_name.toLowerCase().includes(term) || s.student_email.toLowerCase().includes(term))
    );
  }, [summary, debouncedSearch, onlyFlagged]);

  const selectedStudent = summary?.students.find((s) => s.user_id === selectedUserId) ?? null;
  const flaggedCount = summary?.students.filter((s) => reviewFlagCount(s) > 0).length ?? 0;

  const viewStudentLog = (userId: string) => {
    setTab('log');
    router.push(`/dashboard/playback?user=${userId}`);
  };
  const clearStudent = () => router.push('/dashboard/playback');

  const markActive = (userId: string, isActive: boolean) =>
    setSummary((d) =>
      d ? { ...d, students: d.students.map((s) => (s.user_id === userId ? { ...s, is_active: isActive } : s)) } : d
    );

  const handleRestore = async (s: StudentActivity) => {
    setRestoringId(s.user_id);
    try {
      await restoreUserAccess(s.user_id);
      markActive(s.user_id, true);
      setNotice(`Access restored for ${s.student_name}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to restore access');
    } finally {
      setRestoringId(null);
    }
  };

  const accessButton = (s: StudentActivity) =>
    s.is_active ? (
      <button
        onClick={() => setRevoking(s)}
        className="px-3 py-1.5 bg-red-600/90 text-white rounded-lg hover:bg-red-700 transition text-xs font-medium"
      >
        Revoke
      </button>
    ) : (
      <button
        onClick={() => handleRestore(s)}
        disabled={restoringId === s.user_id}
        className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 transition text-xs font-medium disabled:opacity-50"
      >
        {restoringId === s.user_id ? 'Restoring...' : 'Restore'}
      </button>
    );

  const t = summary?.thresholds;

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-white">Playback Activity</h1>
        <p className="text-gray-400 mt-2">
          Every time a student opens a video, the backend issues a short-lived embed link and logs it here.
        </p>
      </div>

      {/* Filters */}
      <div className="bg-gray-800 rounded-xl p-4 mb-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          disabled={!!selectedUserId}
          placeholder={selectedUserId ? 'Showing one student' : 'Search student name or email'}
          className="px-4 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white placeholder-gray-400 text-sm focus:ring-2 focus:ring-emerald-500 focus:border-transparent disabled:opacity-50"
        />
        <select
          value={courseId}
          onChange={(e) => setCourseId(e.target.value)}
          className="px-4 py-2.5 bg-gray-700 border border-gray-600 rounded-lg text-white text-sm focus:ring-2 focus:ring-emerald-500"
        >
          <option value="">All courses</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm text-gray-400">
          From
          <input
            type="date"
            value={dateFrom}
            max={dateTo}
            onChange={(e) => e.target.value && setDateFrom(e.target.value)}
            className="flex-1 px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white text-sm [color-scheme:dark]"
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-400">
          To
          <input
            type="date"
            value={dateTo}
            min={dateFrom}
            max={nepalToday()}
            onChange={(e) => e.target.value && setDateTo(e.target.value)}
            className="flex-1 px-3 py-2 bg-gray-700 border border-gray-600 rounded-lg text-white text-sm [color-scheme:dark]"
          />
        </label>
      </div>

      {/* Tabs */}
      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <div className="flex gap-2">
          {(['students', 'log'] as const).map((key) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition ${
                tab === key ? 'bg-emerald-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-white'
              }`}
            >
              {key === 'students' ? `Students${summary ? ` (${summary.students.length})` : ''}` : 'Playback log'}
              {key === 'students' && flaggedCount > 0 && (
                <span className="ml-2 px-1.5 py-0.5 rounded bg-red-500 text-white text-xs">{flaggedCount} to review</span>
              )}
            </button>
          ))}
        </div>
        {tab === 'students' && (
          <label className="flex items-center gap-2 text-sm text-gray-400 cursor-pointer">
            <input
              type="checkbox"
              checked={onlyFlagged}
              onChange={(e) => setOnlyFlagged(e.target.checked)}
              className="accent-red-500"
            />
            Only students to review
          </label>
        )}
      </div>

      {notice && (
        <div className="bg-emerald-500/10 border border-emerald-500/40 text-emerald-300 px-4 py-2.5 rounded-lg mb-4 text-sm">
          {notice}
        </div>
      )}
      {error && (
        <div className="bg-red-500/10 border border-red-500 text-red-400 px-4 py-3 rounded-lg mb-4 text-sm">{error}</div>
      )}

      {loading && !summary ? (
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-emerald-500"></div>
        </div>
      ) : tab === 'students' ? (
        <>
          {students.length === 0 ? (
            <div className="bg-gray-800 rounded-lg p-8 text-center text-gray-400">
              No playback in this period{onlyFlagged || debouncedSearch ? ' matching your filters' : ''}.
            </div>
          ) : (
            <div className="bg-gray-800 rounded-xl overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-700">
                  <tr>
                    {['Student', 'Plays', 'New / videos', 'IPs', 'Devices', 'Last played', 'Flags', ''].map((h) => (
                      <th key={h} className="px-4 py-3 text-left text-sm font-medium text-gray-300 whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-700">
                  {students.map((s) => (
                    <tr key={s.user_id} className={reviewFlagCount(s) ? 'bg-red-500/5' : ''}>
                      <td className="px-4 py-3">
                        <p className="text-white font-medium">{s.student_name}</p>
                        {s.student_name !== s.student_email && (
                          <p className="text-gray-400 text-xs">{s.student_email}</p>
                        )}
                        {!s.is_active && (
                          <span className="inline-block mt-1 px-2 py-0.5 rounded bg-gray-600 text-gray-200 text-xs">
                            Access revoked
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-gray-300">{s.total_grants}</td>
                      <td className="px-4 py-3 text-gray-300">
                        {s.new_videos} <span className="text-gray-500">/ {s.distinct_videos}</span>
                      </td>
                      <td className="px-4 py-3 text-gray-300">{s.distinct_ips}</td>
                      <td className="px-4 py-3 text-gray-300">{s.distinct_devices}</td>
                      <td className="px-4 py-3 text-gray-400 text-sm whitespace-nowrap">{formatDateTime(s.last_played)}</td>
                      <td className="px-4 py-3 max-w-xs">
                        {s.flags.length ? <FlagChips student={s} /> : <span className="text-gray-500 text-sm">—</span>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex gap-2 justify-end">
                          <button
                            onClick={() => viewStudentLog(s.user_id)}
                            className="px-3 py-1.5 bg-gray-700 text-gray-200 rounded-lg hover:bg-gray-600 transition text-xs"
                          >
                            View log
                          </button>
                          {accessButton(s)}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {t && (
            <div className="text-gray-500 text-xs mt-4 space-y-1">
              <p>
                <span className="text-red-300">Needs review</span> (shown on the dashboard): ⚡ {t.skims_per_day}+ new
                videos each left within {Math.max(1, Math.round(t.skim_seconds / 60))} min in one day · 📥{' '}
                {t.new_videos_per_day}+ new videos in one day · 🔁 switched devices {t.device_switches_per_day}+ times in
                one day.
              </p>
              <p>
                <span className="text-gray-400">Info only</span>: 📱 {t.devices_total}+ devices in the period · ⛔ reached
                the {t.grants_per_hour}-per-hour playback limit. &quot;New&quot; means the student had never opened that
                video before, so rewatching and revision never count. IP changes are normal on mobile data and never flag
                anyone. Days are Nepal time; admin previews are excluded.
              </p>
            </div>
          )}
        </>
      ) : (
        <>
          {selectedUserId && (
            <div className="bg-gray-800 rounded-xl p-4 mb-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <p className="text-white font-medium">
                  {selectedStudent?.student_name ?? grants[0]?.student_name ?? 'Selected student'}
                  {selectedStudent && !selectedStudent.is_active && (
                    <span className="ml-2 px-2 py-0.5 rounded bg-gray-600 text-gray-200 text-xs">Access revoked</span>
                  )}
                </p>
                {selectedStudent && (
                  <>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm mt-1 mb-2">
                      {selectedStudent.student_phone ? (
                        <a
                          href={`tel:${selectedStudent.student_phone}`}
                          className="inline-flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300"
                          title="Call student"
                        >
                          <span>📞</span>
                          {selectedStudent.student_phone}
                        </a>
                      ) : (
                        <span className="text-gray-500">📞 No phone number on file</span>
                      )}
                      <a
                        href={`mailto:${selectedStudent.student_email}`}
                        className="inline-flex items-center gap-1.5 text-gray-300 hover:text-white"
                      >
                        <span>✉️</span>
                        {selectedStudent.student_email}
                      </a>
                    </div>
                    <p className="text-gray-400 text-xs mb-2">
                      {selectedStudent.total_grants} plays ·{' '}
                      {selectedStudent.distinct_videos} videos · {selectedStudent.distinct_ips} IPs ·{' '}
                      {selectedStudent.distinct_devices} devices
                    </p>
                    <FlagChips student={selectedStudent} />
                  </>
                )}
              </div>
              <div className="flex gap-2 shrink-0">
                {selectedStudent && accessButton(selectedStudent)}
                <button
                  onClick={clearStudent}
                  className="px-3 py-1.5 bg-gray-700 text-gray-200 rounded-lg hover:bg-gray-600 transition text-xs"
                >
                  Show all students
                </button>
              </div>
            </div>
          )}

          {grants.length === 0 ? (
            <div className="bg-gray-800 rounded-lg p-8 text-center text-gray-400">No playback in this period.</div>
          ) : (
            <div className="bg-gray-800 rounded-xl overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-700">
                  <tr>
                    {['Time (NPT)', 'Student', 'Video', 'Course', 'IP address', 'Device', 'Browser'].map((h) => (
                      <th key={h} className="px-4 py-3 text-left text-sm font-medium text-gray-300 whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-700">
                  {grants.map((g) => (
                    <tr key={g.id} className={loading ? 'opacity-50' : ''}>
                      <td className="px-4 py-3 text-gray-300 text-sm whitespace-nowrap">{formatDateTime(g.issued_at)}</td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => viewStudentLog(g.user_id)}
                          className="text-left text-white hover:text-emerald-400 text-sm"
                        >
                          {g.student_name}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-sm">
                        <p className="text-gray-200">{g.video_title ?? 'Untitled video'}</p>
                        {g.lesson_title && <p className="text-gray-500 text-xs">{g.lesson_title}</p>}
                      </td>
                      <td className="px-4 py-3 text-gray-400 text-sm">{g.course_title ?? '—'}</td>
                      <td className="px-4 py-3 text-gray-400 text-xs font-mono">{g.ip_address ?? '—'}</td>
                      <td className="px-4 py-3 text-gray-400 text-xs font-mono" title={g.device_id ?? ''}>
                        {g.device_id ? `${g.device_id.slice(0, 8)}…` : '—'}
                      </td>
                      <td className="px-4 py-3 text-gray-400 text-xs whitespace-nowrap" title={g.user_agent ?? ''}>
                        {shortUserAgent(g.user_agent)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between mt-4 text-sm text-gray-400">
              <span>
                {pagination.totalItems} plays · page {pagination.currentPage} of {pagination.totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  onClick={() => setPage((p) => p - 1)}
                  disabled={!pagination.hasPrevPage || loading}
                  className="px-4 py-2 bg-gray-800 rounded-lg hover:bg-gray-700 disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  onClick={() => setPage((p) => p + 1)}
                  disabled={!pagination.hasNextPage || loading}
                  className="px-4 py-2 bg-gray-800 rounded-lg hover:bg-gray-700 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {revoking && (
        <RevokeAccessModal
          student={revoking}
          onClose={() => setRevoking(null)}
          onRevoked={(id) => {
            markActive(id, false);
            setNotice(`Access revoked for ${revoking.student_name}. They have been signed out of all devices.`);
            setRevoking(null);
          }}
        />
      )}
    </div>
  );
}

export default function PlaybackPage() {
  return (
    <Suspense>
      <PlaybackContent />
    </Suspense>
  );
}
