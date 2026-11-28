export type UserRole = 'student' | 'lecturer' | 'admin';
export type UserStatus = 'pending' | 'active' | 'suspended' | 'rejected';

export type AcademicLevel = 100 | 200 | 300 | 400;
export type SemesterNumber = 1 | 2;

export type MaterialType =
  | 'notes'
  | 'outline'
  | 'assignment'
  | 'past_question'
  | 'marking_guide';

export type MaterialStatus = 'published' | 'hidden' | 'removed' | 'flagged';

export interface UserProfile {
  uid: string;
  role: UserRole;
  status: UserStatus;
  fullName: string;
  email: string;
  studentId?: string;
  staffId?: string;
  programmeId?: string;
  programmeName?: string;
  departmentNote?: string;
  level?: AcademicLevel;
  consentAccepted: boolean;
  consentAt: string | null;
  consentVersion?: string;
  deletionRequestedAt?: string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface Faculty {
  id: string;
  name: string;
  normalizedName?: string;
  active: boolean;
  createdBy?: string;
  createdByRole?: UserRole;
  createdAt?: string | null;
  updatedAt?: string | null;
  archivedAt?: string | null;
  archivedBy?: string | null;
}

export interface Department {
  id: string;
  facultyId: string;
  name: string;
  normalizedName?: string;
  active: boolean;
  createdBy?: string;
  createdByRole?: UserRole;
  createdAt?: string | null;
  updatedAt?: string | null;
  archivedAt?: string | null;
  archivedBy?: string | null;
  archivedByParentId?: string | null;
}

export interface Programme {
  id: string;
  departmentId: string;
  facultyId: string;
  name: string;
  normalizedName?: string;
  durationLevels: number;
  active: boolean;
  createdBy?: string;
  createdByRole?: UserRole;
  createdAt?: string | null;
  updatedAt?: string | null;
  archivedAt?: string | null;
  archivedBy?: string | null;
  archivedByParentId?: string | null;
  removalRequestedAt?: string | null;
  removalRequestedBy?: string | null;
  removalRequestReason?: string | null;
}

export interface Course {
  id: string;
  programmeId: string;
  departmentId: string;
  facultyId: string;
  code: string;
  normalizedCode: string;
  title: string;
  normalizedTitle?: string;
  level: AcademicLevel;
  semester: SemesterNumber;
  lecturerIds: string[];
  active: boolean;
  createdBy?: string;
  createdByRole?: UserRole;
  createdAt?: string | null;
  updatedAt?: string | null;
  archivedAt?: string | null;
  archivedBy?: string | null;
  archivedByParentId?: string | null;
  removalRequestedAt?: string | null;
  removalRequestedBy?: string | null;
  removalRequestReason?: string | null;
}

export interface Material {
  id: string;
  courseId: string;
  type: MaterialType;
  title: string;
  storagePath: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  fileHash: string;
  uploadedBy: string;
  uploadedByName?: string;
  status: MaterialStatus;
  archivedByParentId?: string | null;
  year?: number;
  semester?: SemesterNumber;
  verified?: boolean;
  downloadCount: number;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface DownloadRecord {
  id: string;
  materialId: string;
  userId: string;
  createdAt: string;
}

export interface AiTextChunk {
  page: number;
  text: string;
}

export interface AiIndexDoc {
  materialId: string;
  courseId: string;
  materialTitle: string;
  chunks: AiTextChunk[];
  updatedAt: string;
}

export interface AdminLog {
  id: string;
  actorUid: string;
  action:
    | 'approve_user'
    | 'reject_user'
    | 'suspend_user'
    | 'reactivate_user'
    | 'remove_material'
    | 'approve_material'
    | 'create_structure'
    | 'update_structure'
    | 'archive_structure'
    | 'restore_structure'
    | 'assign_lecturer';
  targetId: string;
  details?: string;
  createdAt: string;
}
