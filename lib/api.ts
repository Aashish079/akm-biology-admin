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
      ...fetchOptions.headers,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'An error occurred' }));
    throw new Error(error.detail || `API Error: ${response.status}`);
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

export const addLessonVideos = (
  lessonId: string,
  videoFiles: File[],
  videoTitles?: string[],
  onProgress?: (percent: number) => void
): Promise<{ message: string; data: LessonVideo[] }> => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
  const formData = new FormData();
  videoFiles.forEach((file) => formData.append('video_files', file));
  videoTitles?.forEach((title) => formData.append('video_titles', title));

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    let simulationInterval: ReturnType<typeof setInterval> | null = null;
    let currentProgress = 0;

    // Phase 1: Browser → Backend upload (0-70%)
    xhr.upload.addEventListener('progress', (e) => {
      if (e.lengthComputable && onProgress) {
        currentProgress = Math.round((e.loaded / e.total) * 70);
        onProgress(currentProgress);
      }
    });

    // Phase 2: Simulate 70-95% while backend processes to Bunny.net
    xhr.upload.addEventListener('load', () => {
      if (onProgress && currentProgress < 70) {
        currentProgress = 70;
        onProgress(70);
      }
      simulationInterval = setInterval(() => {
        if (currentProgress < 95) {
          currentProgress += 1;
          onProgress?.(currentProgress);
        }
      }, 500);
    });

    xhr.addEventListener('load', () => {
      if (simulationInterval) clearInterval(simulationInterval);
      onProgress?.(100);

      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          resolve(JSON.parse(xhr.responseText));
        } catch {
          reject(new Error('Invalid response from server'));
        }
      } else {
        try {
          const error = JSON.parse(xhr.responseText);
          reject(new Error(error.detail || 'Failed to upload videos'));
        } catch {
          reject(new Error(`Failed to upload videos (${xhr.status})`));
        }
      }
    });

    xhr.addEventListener('error', () => {
      if (simulationInterval) clearInterval(simulationInterval);
      reject(new Error('Network error - please check your connection'));
    });
    xhr.addEventListener('timeout', () => {
      if (simulationInterval) clearInterval(simulationInterval);
      reject(new Error('Upload timed out - please try again'));
    });

    xhr.open('POST', `${API_URL}/lessons/${lessonId}/videos`);
    xhr.timeout = 600000;
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.send(formData);
  });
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

// Bunny.net video embed URL helper
export const getBunnyEmbedUrl = (videoId: string): string => {
  const libraryId = process.env.NEXT_PUBLIC_BUNNY_LIBRARY_ID || '';
  return `https://iframe.mediadelivery.net/embed/${libraryId}/${videoId}`;
};
