import type { GradingBand, UserRole } from './db/schema.ts';

export type { GradingBand, UserRole };

export interface SchoolSettings {
  id: number;
  schoolName: string;
  shortName: string;
  motto: string;
  location: string;
  address: string;
  email: string;
  phone: string;
  foundedYear: number;
  principalName: string;
  logoUrl: string | null;
  caWeight: number;
  examWeight: number;
  gradingScale: GradingBand[];
}

export interface AcademicSession {
  id: number;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  status: string;
}

export interface AcademicTerm {
  id: number;
  sessionId: number;
  termNumber: number;
  name: string;
  startDate: string;
  endDate: string;
  nextTermBegins: string | null;
  isCurrent: boolean;
  status: string;
}

export interface ClassItem {
  id: number;
  name: string;
  level: string;
  levelOrder: number;
  section: string;
  stream: string;
  capacity: number;
  formTeacherId: number | null;
  studentCount?: number;
}

export interface SubjectItem {
  id: number;
  code: string;
  name: string;
  department: string;
  section: string;
  isCore: boolean;
}

export interface StaffItem {
  id: number;
  profileId?: number | null;
  staffNumber: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  gender: string;
  dateOfBirth: string | null;
  phone: string;
  email: string;
  stateOfOrigin: string;
  lga: string;
  address: string | null;
  qualification: string;
  department: string;
  designation: string;
  employmentDate: string;
  passportUrl: string | null;
  status: string;
}

export interface StudentItem {
  id: number;
  admissionNumber: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  gender: string;
  dateOfBirth: string;
  passportUrl: string | null;
  stateOfOrigin: string;
  lga: string;
  address: string;
  guardianName: string;
  guardianPhone: string;
  guardianEmail: string | null;
  guardianRelationship: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
  admissionDate: string;
  admissionSessionId: number;
  currentClassId: number | null;
  currentSessionId: number;
  status: string;
  graduationYear: string | null;
  email: string | null;
  className?: string | null;
  classLevel?: string | null;
  levelOrder?: number | null;
  sessionName?: string | null;
}

export interface CurrentUserState {
  profile: {
    id: number;
    uid: string;
    email: string;
    fullName: string;
    phone: string | null;
    avatarUrl: string | null;
    isActive: boolean;
  };
  role: UserRole;
  staff: StaffItem | null;
  student: {
    id: number;
    admissionNumber: string;
    firstName: string;
    middleName: string | null;
    lastName: string;
    gender: string;
    passportUrl: string | null;
    currentClassId: number | null;
    status: string;
    className: string | null;
  } | null;
  parent: {
    id: number;
    firstName: string;
    lastName: string;
    phone: string;
    email: string;
    occupation: string | null;
    address: string | null;
  } | null;
  settings: SchoolSettings | null;
  currentSession: AcademicSession | null;
  currentTerm: AcademicTerm | null;
}

export type PortalTab =
  | 'dashboard'
  | 'my-portal'
  | 'students'
  | 'admissions'
  | 'promotion'
  | 'alumni'
  | 'staff'
  | 'results'
  | 'attendance'
  | 'timetable'
  | 'finance'
  | 'library'
  | 'discipline'
  | 'inventory'
  | 'announcements'
  | 'documents'
  | 'settings';
