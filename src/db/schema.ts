import {
  boolean,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const USER_ROLE_VALUES = [
  'super_admin',
  'school_admin',
  'principal',
  'vice_principal',
  'exam_officer',
  'teacher',
  'accountant',
  'student',
  'parent',
] as const;

export type UserRole = (typeof USER_ROLE_VALUES)[number];

export interface GradingBand {
  grade: string;
  min: number;
  max: number;
  remark: string;
}

export const schoolSettings = pgTable('school_settings', {
  id: serial('id').primaryKey(),
  schoolName: text('school_name').notNull(),
  shortName: text('short_name').notNull(),
  motto: text('motto').notNull(),
  location: text('location').notNull(),
  address: text('address').notNull(),
  email: text('email').notNull(),
  phone: text('phone').notNull(),
  foundedYear: integer('founded_year').notNull().default(1976),
  principalName: text('principal_name').notNull(),
  logoUrl: text('logo_url'),
  caWeight: integer('ca_weight').notNull().default(40),
  examWeight: integer('exam_weight').notNull().default(60),
  gradingScale: jsonb('grading_scale').$type<GradingBand[]>().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const profiles = pgTable('profiles', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  fullName: text('full_name').notNull(),
  phone: text('phone'),
  avatarUrl: text('avatar_url'),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const userRoles = pgTable('user_roles', {
  id: serial('id').primaryKey(),
  profileId: integer('profile_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  role: text('role').$type<UserRole>().notNull(),
  assignedBy: integer('assigned_by').references(() => profiles.id, {
    onDelete: 'set null',
  }),
  assignedAt: timestamp('assigned_at').defaultNow().notNull(),
});

export const academicSessions = pgTable('academic_sessions', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  isCurrent: boolean('is_current').notNull().default(false),
  status: text('status').notNull().default('active'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const academicTerms = pgTable(
  'academic_terms',
  {
    id: serial('id').primaryKey(),
    sessionId: integer('session_id')
      .references(() => academicSessions.id, { onDelete: 'cascade' })
      .notNull(),
    termNumber: integer('term_number').notNull(),
    name: text('name').notNull(),
    startDate: text('start_date').notNull(),
    endDate: text('end_date').notNull(),
    nextTermBegins: text('next_term_begins'),
    isCurrent: boolean('is_current').notNull().default(false),
    status: text('status').notNull().default('active'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('academic_terms_session_num_idx').on(t.sessionId, t.termNumber)],
);

export const classes = pgTable('classes', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  level: text('level').notNull(),
  levelOrder: integer('level_order').notNull(),
  section: text('section').notNull(),
  stream: text('stream').notNull().default('A'),
  capacity: integer('capacity').notNull().default(45),
  formTeacherId: integer('form_teacher_id'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const subjects = pgTable('subjects', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  department: text('department').notNull(),
  section: text('section').notNull().default('Both'),
  isCore: boolean('is_core').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const classSubjects = pgTable(
  'class_subjects',
  {
    id: serial('id').primaryKey(),
    classId: integer('class_id')
      .references(() => classes.id, { onDelete: 'cascade' })
      .notNull(),
    subjectId: integer('subject_id')
      .references(() => subjects.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('class_subjects_unique_idx').on(t.classId, t.subjectId)],
);

export const staff = pgTable('staff', {
  id: serial('id').primaryKey(),
  profileId: integer('profile_id')
    .references(() => profiles.id, { onDelete: 'set null' })
    .unique(),
  staffNumber: text('staff_number').notNull().unique(),
  firstName: text('first_name').notNull(),
  middleName: text('middle_name'),
  lastName: text('last_name').notNull(),
  gender: text('gender').notNull(),
  dateOfBirth: text('date_of_birth'),
  phone: text('phone').notNull(),
  email: text('email').notNull().unique(),
  stateOfOrigin: text('state_of_origin').notNull().default('Katsina'),
  lga: text('lga').notNull().default('Kurfi'),
  address: text('address'),
  qualification: text('qualification').notNull(),
  department: text('department').notNull(),
  designation: text('designation').notNull(),
  employmentDate: text('employment_date').notNull(),
  passportUrl: text('passport_url'),
  status: text('status').notNull().default('active'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const teacherAssignments = pgTable(
  'teacher_assignments',
  {
    id: serial('id').primaryKey(),
    staffId: integer('staff_id')
      .references(() => staff.id, { onDelete: 'cascade' })
      .notNull(),
    classId: integer('class_id')
      .references(() => classes.id, { onDelete: 'cascade' })
      .notNull(),
    subjectId: integer('subject_id')
      .references(() => subjects.id, { onDelete: 'cascade' })
      .notNull(),
    sessionId: integer('session_id')
      .references(() => academicSessions.id, { onDelete: 'cascade' })
      .notNull(),
    isFormTeacher: boolean('is_form_teacher').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('teacher_assign_unique_idx').on(
      t.staffId,
      t.classId,
      t.subjectId,
      t.sessionId,
    ),
  ],
);

export const students = pgTable('students', {
  id: serial('id').primaryKey(),
  profileId: integer('profile_id')
    .references(() => profiles.id, { onDelete: 'set null' })
    .unique(),
  admissionNumber: text('admission_number').notNull().unique(),
  firstName: text('first_name').notNull(),
  middleName: text('middle_name'),
  lastName: text('last_name').notNull(),
  gender: text('gender').notNull(),
  dateOfBirth: text('date_of_birth').notNull(),
  passportUrl: text('passport_url'),
  stateOfOrigin: text('state_of_origin').notNull(),
  lga: text('lga').notNull(),
  address: text('address').notNull(),
  guardianName: text('guardian_name').notNull(),
  guardianPhone: text('guardian_phone').notNull(),
  guardianEmail: text('guardian_email'),
  guardianRelationship: text('guardian_relationship').notNull().default('Parent'),
  emergencyContactName: text('emergency_contact_name').notNull(),
  emergencyContactPhone: text('emergency_contact_phone').notNull(),
  admissionDate: text('admission_date').notNull(),
  admissionSessionId: integer('admission_session_id')
    .references(() => academicSessions.id, { onDelete: 'restrict' })
    .notNull(),
  currentClassId: integer('current_class_id').references(() => classes.id, {
    onDelete: 'set null',
  }),
  currentSessionId: integer('current_session_id')
    .references(() => academicSessions.id, { onDelete: 'restrict' })
    .notNull(),
  status: text('status').notNull().default('active'),
  graduationYear: text('graduation_year'),
  email: text('email'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const parents = pgTable('parents', {
  id: serial('id').primaryKey(),
  profileId: integer('profile_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  firstName: text('first_name').notNull(),
  lastName: text('last_name').notNull(),
  phone: text('phone').notNull(),
  email: text('email').notNull().unique(),
  occupation: text('occupation'),
  address: text('address'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const parentStudents = pgTable(
  'parent_students',
  {
    id: serial('id').primaryKey(),
    parentId: integer('parent_id')
      .references(() => parents.id, { onDelete: 'cascade' })
      .notNull(),
    studentId: integer('student_id')
      .references(() => students.id, { onDelete: 'cascade' })
      .notNull(),
    relationship: text('relationship').notNull().default('Parent'),
    isVerified: boolean('is_verified').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('parent_students_unique_idx').on(t.parentId, t.studentId)],
);

export const studentEnrollments = pgTable(
  'student_enrollments',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => students.id, { onDelete: 'cascade' })
      .notNull(),
    classId: integer('class_id')
      .references(() => classes.id, { onDelete: 'restrict' })
      .notNull(),
    sessionId: integer('session_id')
      .references(() => academicSessions.id, { onDelete: 'restrict' })
      .notNull(),
    status: text('status').notNull().default('enrolled'),
    enrolledAt: timestamp('enrolled_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('student_enroll_unique_idx').on(t.studentId, t.sessionId)],
);

export const studentAcademicHistory = pgTable('student_academic_history', {
  id: serial('id').primaryKey(),
  studentId: integer('student_id')
    .references(() => students.id, { onDelete: 'cascade' })
    .notNull(),
  sessionId: integer('session_id')
    .references(() => academicSessions.id, { onDelete: 'restrict' })
    .notNull(),
  fromClassId: integer('from_class_id').references(() => classes.id, {
    onDelete: 'set null',
  }),
  toClassId: integer('to_class_id').references(() => classes.id, {
    onDelete: 'set null',
  }),
  action: text('action').notNull(),
  remarks: text('remarks'),
  performedBy: integer('performed_by').references(() => profiles.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const assessments = pgTable('assessments', {
  id: serial('id').primaryKey(),
  classId: integer('class_id')
    .references(() => classes.id, { onDelete: 'cascade' })
    .notNull(),
  subjectId: integer('subject_id')
    .references(() => subjects.id, { onDelete: 'cascade' })
    .notNull(),
  sessionId: integer('session_id')
    .references(() => academicSessions.id, { onDelete: 'cascade' })
    .notNull(),
  termId: integer('term_id')
    .references(() => academicTerms.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  maxCaScore: integer('max_ca_score').notNull().default(40),
  maxExamScore: integer('max_exam_score').notNull().default(60),
  examDate: text('exam_date'),
  status: text('status').notNull().default('scheduled'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const studentResults = pgTable(
  'student_results',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id')
      .references(() => students.id, { onDelete: 'cascade' })
      .notNull(),
    classId: integer('class_id')
      .references(() => classes.id, { onDelete: 'restrict' })
      .notNull(),
    subjectId: integer('subject_id')
      .references(() => subjects.id, { onDelete: 'restrict' })
      .notNull(),
    sessionId: integer('session_id')
      .references(() => academicSessions.id, { onDelete: 'restrict' })
      .notNull(),
    termId: integer('term_id')
      .references(() => academicTerms.id, { onDelete: 'restrict' })
      .notNull(),
    ca1: numeric('ca1', { precision: 5, scale: 2 }).notNull().default('0'),
    ca2: numeric('ca2', { precision: 5, scale: 2 }).notNull().default('0'),
    exam: numeric('exam', { precision: 5, scale: 2 }).notNull().default('0'),
    total: numeric('total', { precision: 5, scale: 2 }).notNull().default('0'),
    grade: text('grade').notNull().default('F9'),
    remark: text('remark').notNull().default('Fail'),
    enteredBy: integer('entered_by').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('student_results_unique_idx').on(
      t.studentId,
      t.subjectId,
      t.sessionId,
      t.termId,
    ),
  ],
);

export const resultApprovals = pgTable(
  'result_approvals',
  {
    id: serial('id').primaryKey(),
    studentId: integer('student_id').references(() => students.id, {
      onDelete: 'cascade',
    }),
    classId: integer('class_id')
      .references(() => classes.id, { onDelete: 'cascade' })
      .notNull(),
    sessionId: integer('session_id')
      .references(() => academicSessions.id, { onDelete: 'cascade' })
      .notNull(),
    termId: integer('term_id')
      .references(() => academicTerms.id, { onDelete: 'cascade' })
      .notNull(),
    status: text('status').notNull().default('draft'),
    teacherRemark: text('teacher_remark'),
    principalRemark: text('principal_remark'),
    submittedBy: integer('submitted_by').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    approvedBy: integer('approved_by').references(() => profiles.id, {
      onDelete: 'set null',
    }),
    publishedAt: timestamp('published_at'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('result_approvals_student_term_idx').on(
      t.studentId,
      t.classId,
      t.sessionId,
      t.termId,
    ),
  ],
);

export const attendance = pgTable('attendance', {
  id: serial('id').primaryKey(),
  entityType: text('entity_type').notNull(),
  studentId: integer('student_id').references(() => students.id, {
    onDelete: 'cascade',
  }),
  staffId: integer('staff_id').references(() => staff.id, {
    onDelete: 'cascade',
  }),
  classId: integer('class_id').references(() => classes.id, {
    onDelete: 'set null',
  }),
  sessionId: integer('session_id')
    .references(() => academicSessions.id, { onDelete: 'cascade' })
    .notNull(),
  termId: integer('term_id')
    .references(() => academicTerms.id, { onDelete: 'cascade' })
    .notNull(),
  date: text('date').notNull(),
  status: text('status').notNull(),
  note: text('note'),
  recordedBy: integer('recorded_by').references(() => profiles.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const feeStructures = pgTable('fee_structures', {
  id: serial('id').primaryKey(),
  sessionId: integer('session_id')
    .references(() => academicSessions.id, { onDelete: 'cascade' })
    .notNull(),
  termId: integer('term_id')
    .references(() => academicTerms.id, { onDelete: 'cascade' })
    .notNull(),
  classLevel: text('class_level').notNull().default('ALL'),
  name: text('name').notNull(),
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
  isMandatory: boolean('is_mandatory').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const payments = pgTable('payments', {
  id: serial('id').primaryKey(),
  receiptNumber: text('receipt_number').notNull().unique(),
  studentId: integer('student_id')
    .references(() => students.id, { onDelete: 'restrict' })
    .notNull(),
  feeStructureId: integer('fee_structure_id').references(() => feeStructures.id, {
    onDelete: 'set null',
  }),
  sessionId: integer('session_id')
    .references(() => academicSessions.id, { onDelete: 'restrict' })
    .notNull(),
  termId: integer('term_id')
    .references(() => academicTerms.id, { onDelete: 'restrict' })
    .notNull(),
  amountPaid: numeric('amount_paid', { precision: 12, scale: 2 }).notNull(),
  paymentMethod: text('payment_method').notNull(),
  reference: text('reference'),
  paymentDate: text('payment_date').notNull(),
  status: text('status').notNull().default('confirmed'),
  recordedBy: integer('recorded_by').references(() => profiles.id, {
    onDelete: 'set null',
  }),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const announcements = pgTable('announcements', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  content: text('content').notNull(),
  category: text('category').notNull().default('General'),
  audience: text('audience').notNull().default('all'),
  isPublished: boolean('is_published').notNull().default(true),
  authorId: integer('author_id').references(() => profiles.id, {
    onDelete: 'set null',
  }),
  publishedAt: timestamp('published_at').defaultNow().notNull(),
});

export const events = pgTable('events', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description'),
  eventDate: text('event_date').notNull(),
  startTime: text('start_time'),
  location: text('location'),
  category: text('category').notNull().default('Academic'),
  isPublic: boolean('is_public').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const timetable = pgTable('timetable', {
  id: serial('id').primaryKey(),
  classId: integer('class_id')
    .references(() => classes.id, { onDelete: 'cascade' })
    .notNull(),
  subjectId: integer('subject_id')
    .references(() => subjects.id, { onDelete: 'cascade' })
    .notNull(),
  staffId: integer('staff_id').references(() => staff.id, {
    onDelete: 'set null',
  }),
  sessionId: integer('session_id')
    .references(() => academicSessions.id, { onDelete: 'cascade' })
    .notNull(),
  termId: integer('term_id')
    .references(() => academicTerms.id, { onDelete: 'cascade' })
    .notNull(),
  dayOfWeek: text('day_of_week').notNull(),
  startTime: text('start_time').notNull(),
  endTime: text('end_time').notNull(),
  room: text('room'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const libraryBooks = pgTable('library_books', {
  id: serial('id').primaryKey(),
  isbn: text('isbn'),
  title: text('title').notNull(),
  author: text('author').notNull(),
  category: text('category').notNull(),
  publisher: text('publisher'),
  totalCopies: integer('total_copies').notNull().default(1),
  availableCopies: integer('available_copies').notNull().default(1),
  shelfLocation: text('shelf_location'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const libraryTransactions = pgTable('library_transactions', {
  id: serial('id').primaryKey(),
  bookId: integer('book_id')
    .references(() => libraryBooks.id, { onDelete: 'cascade' })
    .notNull(),
  studentId: integer('student_id').references(() => students.id, {
    onDelete: 'set null',
  }),
  staffId: integer('staff_id').references(() => staff.id, {
    onDelete: 'set null',
  }),
  issuedDate: text('issued_date').notNull(),
  dueDate: text('due_date').notNull(),
  returnedDate: text('returned_date'),
  status: text('status').notNull().default('borrowed'),
  handledBy: integer('handled_by').references(() => profiles.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const disciplineRecords = pgTable('discipline_records', {
  id: serial('id').primaryKey(),
  studentId: integer('student_id')
    .references(() => students.id, { onDelete: 'cascade' })
    .notNull(),
  incidentDate: text('incident_date').notNull(),
  category: text('category').notNull(),
  severity: text('severity').notNull().default('minor'),
  description: text('description').notNull(),
  actionTaken: text('action_taken'),
  status: text('status').notNull().default('open'),
  reportedBy: integer('reported_by').references(() => profiles.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const inventory = pgTable('inventory', {
  id: serial('id').primaryKey(),
  itemCode: text('item_code').notNull().unique(),
  name: text('name').notNull(),
  category: text('category').notNull(),
  quantity: integer('quantity').notNull().default(0),
  unit: text('unit').notNull().default('pcs'),
  condition: text('condition').notNull().default('good'),
  location: text('location'),
  unitValue: numeric('unit_value', { precision: 12, scale: 2 }).notNull().default('0'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const documents = pgTable('documents', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  category: text('category').notNull(),
  fileName: text('file_name').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull().default(0),
  dataUrl: text('data_url'),
  isPublic: boolean('is_public').notNull().default(false),
  relatedStudentId: integer('related_student_id').references(() => students.id, {
    onDelete: 'set null',
  }),
  uploadedBy: integer('uploaded_by').references(() => profiles.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const admissionApplications = pgTable('admission_applications', {
  id: serial('id').primaryKey(),
  applicationNumber: text('application_number').notNull().unique(),
  firstName: text('first_name').notNull(),
  middleName: text('middle_name'),
  lastName: text('last_name').notNull(),
  gender: text('gender').notNull(),
  dateOfBirth: text('date_of_birth').notNull(),
  stateOfOrigin: text('state_of_origin').notNull(),
  lga: text('lga').notNull(),
  address: text('address').notNull(),
  previousSchool: text('previous_school'),
  targetLevel: text('target_level').notNull(),
  guardianName: text('guardian_name').notNull(),
  guardianPhone: text('guardian_phone').notNull(),
  guardianEmail: text('guardian_email'),
  status: text('status').notNull().default('pending'),
  submittedAt: timestamp('submitted_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorProfileId: integer('actor_profile_id').references(() => profiles.id, {
    onDelete: 'set null',
  }),
  actorEmail: text('actor_email'),
  actorRole: text('actor_role'),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id'),
  details: jsonb('details'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
