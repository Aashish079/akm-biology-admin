const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';

interface ApiOptions extends RequestInit {
  skipAuth?: boolean;
}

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
  const deviceId = typeof window !== 'undefined'
    ? (localStorage.getItem('device_id') || (() => {
        const id = crypto.randomUUID();
        localStorage.setItem('device_id', id);
        return id;
      })())
    : 'dev';

  const response = await fetch(`${API_URL}/auth/login`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Device-ID': deviceId,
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

export interface LessonNote {
  id: string;
  title: string | null;
  lecture_note_path: string;
  created_at: string;
}

export interface Lesson {
  id: string;
  course_id: string;
  title: string;
  description: string | null;
  videos: LessonVideo[];
  notes: LessonNote[];
  created_at: string;
}

export interface LessonsResponse {
  message: string;
  data: Lesson[];
}

export interface LessonResponse {
  message: string;
  data: Lesson;
}

export const getLessons = (courseId: string): Promise<LessonsResponse> =>
  apiClient(`/lessons/course/${courseId}`);

export const getLesson = (lessonId: string): Promise<LessonResponse> =>
  apiClient(`/lessons/${lessonId}`);

export const createLesson = async (
  courseId: string,
  data: { title: string; description?: string },
  videoFiles?: File[],
  noteFiles?: File[]
): Promise<LessonResponse> => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;

  const formData = new FormData();
  formData.append('title', data.title);
  if (data.description) {
    formData.append('description', data.description);
  }

  if (videoFiles) {
    videoFiles.forEach((file) => {
      formData.append('video_files', file);
    });
  }

  if (noteFiles) {
    noteFiles.forEach((file) => {
      formData.append('lecture_notes', file);
    });
  }

  const response = await fetch(`${API_URL}/lessons/course/${courseId}`, {
    method: 'POST',
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: formData,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ detail: 'Failed to create lesson' }));
    throw new Error(error.detail || 'Failed to create lesson');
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

export const getEnrollments = (page: number = 1, pageSize: number = 10, status?: string, courseId?: string): Promise<EnrollmentListResponse> => {
  let url = `/enrollments?page=${page}&page_size=${pageSize}`;
  if (status) {
    url += `&status=${status}`;
  }
  if (courseId) {
    url += `&course_id=${courseId}`;
  }
  return apiClient(url);
};

export const approveEnrollment = (enrollmentId: string, approved: boolean, remarks?: string): Promise<{ message: string }> =>
  apiClient(`/enrollments/${enrollmentId}`, {
    method: 'PUT',
    body: JSON.stringify({ approved, remarks }),
  });

// Static file URL helper
export const getStaticUrl = (path: string): string => {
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
