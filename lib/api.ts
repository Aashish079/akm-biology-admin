const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://localhost:8000/api/v1';

// Debug: Log the API URL on client side (only once)
if (typeof window !== 'undefined') {
  const win = window as any;
  if (!win.__API_URL_LOGGED__) {
    console.log('🔧 API_URL:', API_URL);
    console.log('🔧 NEXT_PUBLIC_API_URL env:', process.env.NEXT_PUBLIC_API_URL);
    win.__API_URL_LOGGED__ = true;
  }
}

interface ApiOptions extends RequestInit {
  skipAuth?: boolean;
}

// Get or create device ID
export const getDeviceId = (): string => {
  if (typeof window === 'undefined') return 'server';
  let deviceId = localStorage.getItem('device_id');
  if (!deviceId) {
    deviceId = crypto.randomUUID();
    localStorage.setItem('device_id', deviceId);
  }
  return deviceId;
};

export async function apiClient<T = unknown>(endpoint: string, options: ApiOptions = {}): Promise<T> {
  const { skipAuth = false, ...fetchOptions } = options;
  const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;

  const response = await fetch(`${API_URL}${endpoint}`, {
    ...fetchOptions,
    headers: {
      'Content-Type': 'application/json',
      ...(!skipAuth && token && { Authorization: `Bearer ${token}` }),
      // Sent on every authenticated call, not just login/logout. The backend is
      // moving to requiring this header on all authenticated requests; without it
      // here the entire admin console would start 401ing.
      ...(!skipAuth && { 'X-Device-ID': getDeviceId() }),
      ...fetchOptions.headers,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'An error occurred' }));
    // FastAPI validation errors (422) send detail as a list of {msg, loc} objects.
    const detail = Array.isArray(error.detail)
      ? error.detail.map((d: { msg?: string }) => d.msg).filter(Boolean).join('; ')
      : error.detail;
    throw new Error(detail || `API Error: ${response.status}`);
  }

  return response.json();
}

// Auth
export interface LoginResponse {
  access_token: string;
  token_type: string;
  message?: string;
  user?: UserInfo;
}

export interface UserInfo {
  id: string;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
}

export const adminLogin = async (email: string, password: string): Promise<{ access_token: string; user: UserInfo }> => {
  const response = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Device-ID': getDeviceId(),
      'User-Agent': typeof navigator !== 'undefined' ? navigator.userAgent : 'node',
    },
    body: JSON.stringify({ email, password }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Invalid credentials' }));
    throw new Error(error.detail || 'Login failed');
  }

  const result:{ data: LoginResponse} = await response.json();
  if (!result.data||!result.data.user) {
    throw new Error('User info not found in response');
  }
  return {
    access_token: result.data.access_token,
    user: result.data.user,
  };
};

export const adminLogout = async (): Promise<void> => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;

  try {
    await fetch(`${API_URL}/auth/logout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Device-ID': getDeviceId(),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify({}),
    });
  } catch {
    // Ignore errors - we still want to clear local data
  } finally {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('admin_token');
      localStorage.removeItem('admin_user');
    }
  }
};

export const changePassword = async (oldPassword: string, newPassword: string): Promise<{ message: string }> => {
  const response = await fetch(`${API_URL}/auth/change-password`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${typeof window !== 'undefined' ? localStorage.getItem('admin_token') : ''}`,
    },
    body: JSON.stringify({
      old_password: oldPassword,
      new_password: newPassword,
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Password change failed' }));
    throw new Error(error.detail || 'Password change failed');
  }

  return response.json();
};

// Students/Users
export interface StudentProfile {
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  location: string | null;
}

export interface PaymentProof {
  id: string;
  file_path: string;
  status: 'pending' | 'approved' | 'rejected';
  submitted_at: string;
}

export interface Student {
  id: string;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
  created_at: string;
  student_profile: StudentProfile | null;
  payment_proof: PaymentProof | null;
}

export interface Pagination {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface StudentsResponse {
  message: string;
  data: Student[];
  pagination: Pagination;
}

export const getStudents = (page: number = 1, limit: number = 10, status: string = 'all') =>
  apiClient<StudentsResponse>(`/admin/students?page=${page}&limit=${limit}&status=${status}`);

export const verifyStudent = (userId: string, action: 'approve' | 'reject', reason: string = '') =>
  apiClient(`/admin/verify/${userId}?action=${action}&reason=${encodeURIComponent(reason)}`, {
    method: 'POST',
  });

// Dashboard Stats
export interface DashboardStats {
  totalStudents: number;
  pendingApprovals: number;
  approvedStudents: number;
  rejectedStudents: number;
}

export const getDashboardStats = async (): Promise<DashboardStats> => {
  const [all, pending, approved, rejected] = await Promise.all([
    getStudents(1, 1, 'all'),
    getStudents(1, 1, 'pending'),
    getStudents(1, 1, 'approved'),
    getStudents(1, 1, 'rejected'),
  ]);

  return {
    totalStudents: all.pagination.totalItems,
    pendingApprovals: pending.pagination.totalItems,
    approvedStudents: approved.pagination.totalItems,
    rejectedStudents: rejected.pagination.totalItems,
  };
};

// Courses
export interface Course {
  id: string;
  title: string;
  description: string | null;
  price: number;
  is_active: boolean;
  created_at: string;
}

export interface CoursesResponse {
  message: string;
  data: Course[];
}

export interface CourseResponse {
  message: string;
  data: Course;
}

export const getCourses = (skip: number = 0, limit: number = 100): Promise<CoursesResponse> =>
  apiClient(`/courses?skip=${skip}&limit=${limit}`);

export const createCourse = (data: { title: string; description?: string; price: number; is_active?: boolean }): Promise<CourseResponse> =>
  apiClient('/courses', {
    method: 'POST',
    body: JSON.stringify(data),
  });

export const updateCourse = (courseId: string, data: { title?: string; description?: string; price?: number; is_active?: boolean }): Promise<CourseResponse> =>
  apiClient(`/courses/${courseId}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });

export const deleteCourse = (courseId: string): Promise<{ message: string }> =>
  apiClient(`/courses/${courseId}`, {
    method: 'DELETE',
  });

// Lessons
export interface LessonVideo {
  id: string;
  title: string | null;
  video_id: string;
  created_at: string;
}

export interface TusCredentials {
  video_id: string;
  tus_endpoint: string;
  expiration_time: number;
  signature: string;
  library_id: string;
}

export interface LessonResource {
  id: string;
  title: string | null;
  file_path: string;
  created_at: string;
}

export interface Lesson {
  id: string;
  course_id: string;
  parent_id: string | null;
  title: string;
  description: string | null;
  sort_order: number;
  videos: LessonVideo[];
  resources: LessonResource[];
  sub_lessons: Lesson[];
  created_at: string;
}

export interface LessonsResponse {
  message: string;
  data: {
    lessons: Lesson[];
    pagination: Pagination;
  };
}

export interface LessonResponse {
  message: string;
  data: Lesson;
}

export const getLessons = (courseId: string, page: number = 1, limit: number = 100): Promise<LessonsResponse> =>
  apiClient(`/lessons/course/${courseId}?page=${page}&limit=${limit}`);

export const getLesson = (lessonId: string): Promise<LessonResponse> =>
  apiClient(`/lessons/${lessonId}`);

export const createLesson = async (
  courseId: string,
  data: { title: string; description?: string; parent_id?: string },
  videoFiles?: File[],
  resourceFiles?: File[],
  onProgress?: (percent: number) => void,
  videoTitles?: string[]
): Promise<LessonResponse> => {
  // Step 1: Create lesson with JSON body
  onProgress?.(5);
  const lessonRes = await apiClient<LessonResponse>(`/lessons/course/${courseId}`, {
    method: 'POST',
    body: JSON.stringify(data),
  });

  const lessonId = (lessonRes.data as any).id as string;

  // Step 2: Upload videos if provided (5-90%)
  if (videoFiles && videoFiles.length > 0) {
    await addLessonVideos(lessonId, videoFiles, videoTitles, (p) => onProgress?.(5 + Math.round(p * 0.85)));
  }

  // Step 3: Upload resources if provided (90-100%)
  if (resourceFiles && resourceFiles.length > 0) {
    onProgress?.(90);
    await addLessonResources(lessonId, resourceFiles);
  }

  onProgress?.(100);
  return lessonRes;
};

export const addLessonVideos = async (
  lessonId: string,
  videoFiles: File[],
  videoTitles?: string[],
  onProgress?: (percent: number) => void
): Promise<{ message: string; data: LessonVideo[] }> => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
  // tus-js-client is loaded dynamically so it doesn't affect SSR bundle size.
  const { Upload } = await import('tus-js-client');
  const results: LessonVideo[] = [];
  const totalFiles = videoFiles.length;

  for (let i = 0; i < totalFiles; i++) {
    const file = videoFiles[i];
    const title = videoTitles?.[i]?.trim() || file.name;

    // ── Step 1: Get presigned TUS credentials from backend ─────────────────
    const credRes = await fetch(`${API_URL}/lessons/${lessonId}/videos/tus-credentials`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify({ title }),
    });
    if (!credRes.ok) {
      const err = await credRes.json().catch(() => ({ detail: 'Failed to get upload credentials' }));
      throw new Error(err.detail || 'Failed to get upload credentials');
    }
    const credJson = await credRes.json();
    const creds: TusCredentials = credJson.data;

    // ── Step 2: Upload file directly from browser → Bunny.net via TUS ──────
    await new Promise<void>((resolve, reject) => {
      const upload = new Upload(file, {
        endpoint: creds.tus_endpoint,
        // Retry on transient failures: exponential back-off up to 60 s
        retryDelays: [0, 3000, 5000, 10000, 20000, 60000, 60000],
        headers: {
          AuthorizationSignature: creds.signature,
          AuthorizationExpire: String(creds.expiration_time),
          VideoId: creds.video_id,
          LibraryId: String(creds.library_id),
        },
        metadata: {
          filetype: file.type,
          title,
        },
        onProgress: (bytesUploaded, bytesTotal) => {
          if (onProgress && bytesTotal > 0) {
            // Split overall progress evenly across all files
            const base = (i / totalFiles) * 100;
            const share = (bytesUploaded / bytesTotal) * (100 / totalFiles);
            onProgress(Math.min(99, Math.round(base + share)));
          }
        },
        onSuccess: () => resolve(),
        onError: (error) => reject(error),
        onShouldRetry: (error, _retryAttempt) => {
          const status = (error as any).originalResponse?.getStatus?.() ?? 0;
          // Don't retry on 4xx client errors
          if (status >= 400 && status < 500) return false;
          return true;
        },
      });

      // Resume any previous incomplete upload automatically
      upload.findPreviousUploads().then((previousUploads) => {
        if (previousUploads.length) {
          upload.resumeFromPreviousUpload(previousUploads[0]);
        }
        upload.start();
      });
    });

    // ── Step 3: Confirm with backend → saves LessonVideo DB record ──────────
    const confirmRes = await fetch(`${API_URL}/lessons/${lessonId}/videos/confirm`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify({ video_id: creds.video_id, title }),
    });
    if (!confirmRes.ok) {
      const err = await confirmRes.json().catch(() => ({ detail: 'Failed to confirm video upload' }));
      throw new Error(err.detail || 'Failed to confirm video upload');
    }
    const confirmJson = await confirmRes.json();
    results.push(confirmJson.data);
  }

  onProgress?.(100);
  return { message: 'Videos added successfully', data: results };
};

export const addLessonResources = async (
  lessonId: string,
  resourceFiles: File[]
): Promise<{ message: string; data: LessonResource[] }> => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
  const formData = new FormData();
  resourceFiles.forEach((file) => formData.append('resource_files', file));

  const response = await fetch(`${API_URL}/lessons/${lessonId}/resources`, {
    method: 'POST',
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: formData,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Failed to upload resources' }));
    throw new Error(error.detail || `Failed to upload resources (${response.status})`);
  }

  return response.json();
};

export const updateLesson = (lessonId: string, data: { title?: string; description?: string }): Promise<LessonResponse> =>
  apiClient(`/lessons/${lessonId}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });

export const deleteLesson = (lessonId: string): Promise<{ message: string }> =>
  apiClient(`/lessons/${lessonId}`, {
    method: 'DELETE',
  });

export const updateVideoTitle = (videoId: string, title: string): Promise<{ message: string; data: LessonVideo }> =>
  apiClient(`/lessons/videos/${videoId}`, {
    method: 'PATCH',
    body: JSON.stringify({ title }),
  });

export const deleteVideo = (videoId: string): Promise<{ message: string }> =>
  apiClient(`/lessons/videos/${videoId}`, { method: 'DELETE' });

export const deleteResource = (resourceId: string): Promise<{ message: string }> =>
  apiClient(`/lessons/resources/${resourceId}`, { method: 'DELETE' });

export const reorderLessons = (items: { id: string; sort_order: number }[]): Promise<{ message: string; data: null }> =>
  apiClient('/lessons/reorder', {
    method: 'PUT',
    body: JSON.stringify({ items }),
  });

// Enrollments
export interface EnrollmentUser {
  id: string;
  email: string;
  full_name: string;
}

export interface EnrollmentCourse {
  id: string;
  title: string;
  price: number;
}

export interface Enrollment {
  id: string;
  user_id: string;
  course_id: string;
  status: 'pending' | 'approved' | 'rejected';
  payment_proof_file: string | null;
  remarks: string | null;
  created_at: string;
  user: EnrollmentUser | null;
  course: EnrollmentCourse | null;
}

export interface EnrollmentListResponse {
  message: string;
  data: {
    enrollments: Enrollment[];
    pagination: Pagination;
  };
}

export const getEnrollments = (page: number = 1, pageSize: number = 10, status?: string, courseId?: string, userId?: string): Promise<EnrollmentListResponse> => {
  let url = `/enrollments?page=${page}&page_size=${pageSize}`;
  if (status) {
    url += `&status=${status}`;
  }
  if (courseId) {
    url += `&course_id=${courseId}`;
  }
  if (userId) {
    url += `&user_id=${userId}`;
  }
  return apiClient(url);
};

export const approveEnrollment = (enrollmentId: string, approved: boolean, remarks?: string): Promise<{ message: string }> =>
  apiClient(`/enrollments/${enrollmentId}`, {
    method: 'PUT',
    body: JSON.stringify({ approved, remarks }),
  });

export const deleteEnrollment = (enrollmentId: string): Promise<{ message: string }> =>
  apiClient(`/enrollments/${enrollmentId}`, { method: 'DELETE' });

// Static file URL helper
export const getStaticUrl = (path: string): string => {
  // If it's already a full URL (CloudFront/S3), return as-is
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }
  // Local static files
  if (path.startsWith('/static/')) {
    return `${API_URL}${path}`;
  }
  return `${API_URL}/static/${path}`;
};

export interface PlaybackUrl {
  url: string;
  expires_at: number;   // unix seconds
  ttl_seconds: number;
}

/**
 * Fetch a short-lived signed Bunny embed URL for one video.
 *
 * Replaces the old getBunnyEmbedUrl, which built an unsigned, never-expiring URL
 * from a publicly-inlined library ID. Once Bunny token authentication is enabled,
 * unsigned URLs 403 — so the admin preview must go through this too.
 *
 * Admins pass the course-access check automatically, so no extra handling here.
 * `lessonVideoId` is LessonVideo.id (our UUID), not the Bunny GUID.
 */
export const getPlaybackUrl = async (lessonVideoId: string): Promise<PlaybackUrl> => {
  const res = await apiClient<{ message: string; data: PlaybackUrl }>(
    `/lessons/videos/${lessonVideoId}/playback`,
    { method: 'POST' }
  );
  return res.data;
};

// Playback activity (one row per embed URL handed to a student)
export interface PlaybackGrant {
  id: string;
  issued_at: string;
  user_id: string;
  student_name: string;
  student_email: string;
  lesson_video_id: string;
  video_title: string | null;
  lesson_title: string | null;
  course_id: string | null;
  course_title: string | null;
  device_id: string | null;
  ip_address: string | null;
  user_agent: string | null;
}

export interface PlaybackGrantsResponse {
  message: string;
  data: PlaybackGrant[];
  pagination: Pagination;
}

export type ActivityFlagType = 'skimming' | 'new_videos' | 'device_switching' | 'many_devices' | 'rate_cap';

export interface ActivityFlag {
  type: ActivityFlagType;
  /** review: strong enough to consider revoking. info: context only. */
  severity: 'review' | 'info';
  label: string;
  count: number;
  at: string;
}

export interface StudentActivity {
  user_id: string;
  student_name: string;
  student_email: string;
  student_phone: string | null;
  is_active: boolean;
  total_grants: number;
  distinct_videos: number;
  new_videos: number;
  distinct_ips: number;
  distinct_devices: number;
  first_played: string;
  last_played: string;
  flags: ActivityFlag[];
}

export interface PlaybackSummary {
  date_from: string;
  date_to: string;
  thresholds: {
    skims_per_day: number;
    skim_seconds: number;
    new_videos_per_day: number;
    device_switches_per_day: number;
    devices_total: number;
    grants_per_hour: number;
  };
  students: StudentActivity[];
}

export interface PlaybackFilters {
  userId?: string;
  search?: string;
  courseId?: string;
  dateFrom?: string; // YYYY-MM-DD, Nepal date
  dateTo?: string;
}

const toQuery = (params: Record<string, string | number | boolean | undefined>) => {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== '') q.set(k, String(v));
  });
  return q.toString();
};

export const getPlaybackGrants = (page: number, limit: number, f: PlaybackFilters = {}) =>
  apiClient<PlaybackGrantsResponse>(
    `/admin/playback/grants?${toQuery({
      page,
      limit,
      user_id: f.userId,
      search: f.search,
      course_id: f.courseId,
      date_from: f.dateFrom,
      date_to: f.dateTo,
    })}`
  );

export const getPlaybackSummary = async (f: PlaybackFilters = {}): Promise<PlaybackSummary> => {
  const res = await apiClient<{ message: string; data: PlaybackSummary }>(
    `/admin/playback/summary?${toQuery({ course_id: f.courseId, date_from: f.dateFrom, date_to: f.dateTo })}`
  );
  return res.data;
};

export const getSuspiciousActivity = async (): Promise<PlaybackSummary> => {
  const res = await apiClient<{ message: string; data: PlaybackSummary }>('/admin/playback/suspicious');
  return res.data;
};

export const revokeUserAccess = (userId: string) =>
  apiClient<{ message: string }>(`/admin/users/${userId}/revoke-access`, { method: 'POST' });

export const restoreUserAccess = (userId: string) =>
  apiClient<{ message: string }>(`/admin/users/${userId}/restore-access`, { method: 'POST' });

// Tests
export interface TestLesson {
  id: string;
  title: string;
  course_id: string;
  parent_id: string | null;
}

export interface TestOption {
  id: string;
  option_text: string;
  is_correct: boolean;
  sort_order: number;
}

export interface TestQuestion {
  id: string;
  question_text: string;
  hint: string | null;
  marks: number;
  is_multiple_choice: boolean;
  difficulty_level: string | null;
  lesson_id: string;
  sort_order: number;
  options: TestOption[];
}

export interface Test {
  id: string;
  name: string;
  description: string | null;
  full_marks: number;
  pass_marks: number;
  no_of_questions: number;
  time_minutes: number;
  is_active: boolean;
  is_published: boolean;
  current_questions_count: number;
  current_total_marks: number;
  lessons: TestLesson[];
  created_at: string;
}

export interface TestDetail extends Test {
  questions: TestQuestion[];
}

export interface TestsResponse {
  message: string;
  data: { tests: Test[]; pagination: Pagination };
}

export interface TestResponse {
  message: string;
  data: Test;
}

export interface TestDetailResponse {
  message: string;
  data: TestDetail;
}

export const getTests = (): Promise<TestsResponse> =>
  apiClient('/tests?page=1&page_size=100');

export const getTestDetail = (id: string): Promise<TestDetailResponse> =>
  apiClient(`/tests/${id}`);

export const createTest = (data: {
  name: string;
  description?: string;
  full_marks: number;
  pass_marks: number;
  no_of_questions: number;
  time_minutes: number;
  is_active?: boolean;
  lesson_ids?: string[];
}): Promise<TestResponse> =>
  apiClient('/tests', { method: 'POST', body: JSON.stringify(data) });

export const updateTest = (
  id: string,
  data: Partial<{
    name: string;
    description: string;
    full_marks: number;
    pass_marks: number;
    no_of_questions: number;
    time_minutes: number;
    is_active: boolean;
  }>
): Promise<TestResponse> =>
  apiClient(`/tests/${id}`, { method: 'PUT', body: JSON.stringify(data) });

export const deleteTest = (id: string): Promise<{ message: string }> =>
  apiClient(`/tests/${id}`, { method: 'DELETE' });

export const publishTest = (id: string): Promise<TestResponse> =>
  apiClient(`/tests/${id}/publish`, { method: 'POST' });

export const unpublishTest = (id: string): Promise<TestResponse> =>
  apiClient(`/tests/${id}/unpublish`, { method: 'POST' });

export const addQuestion = (
  testId: string,
  data: {
    question_text: string;
    hint?: string;
    marks: number;
    lesson_id: string;
    no_of_options: number;
    is_multiple_choice?: boolean;
    difficulty_level?: string;
    options: { option_text: string; is_correct: boolean }[];
  }
): Promise<{ message: string; data: TestQuestion }> =>
  apiClient(`/tests/${testId}/questions`, { method: 'POST', body: JSON.stringify(data) });

export const deleteQuestion = (
  testId: string,
  questionId: string
): Promise<{ message: string }> =>
  apiClient(`/tests/${testId}/questions/${questionId}`, { method: 'DELETE' });
