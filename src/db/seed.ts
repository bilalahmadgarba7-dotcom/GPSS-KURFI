import { eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  academicSessions,
  academicTerms,
  announcements,
  classes,
  classSubjects,
  events,
  schoolSettings,
  subjects,
} from './schema.ts';
import { DEFAULT_GRADING_SCALE } from '../lib/constants.ts';

let seedPromise: Promise<void> | null = null;

/**
 * Seeds ONLY institutional reference configuration (settings, current session/terms,
 * standard class streams JSS 1A–SS 3B, core Nigerian secondary curriculum subjects,
 * and school welcome notice). Never fabricates students, staff, results, or payments.
 */
export async function ensureInstitutionalConfig(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

async function runSeed(): Promise<void> {
  try {
    const existingSettings = await db.select().from(schoolSettings).limit(1);
    if (existingSettings.length === 0) {
      await db.insert(schoolSettings).values({
        schoolName: 'Government Pilot Secondary School Kurfi',
        shortName: 'GPSS Kurfi',
        motto: 'Knowledge, Discipline & Service',
        location: 'Kurfi, Katsina State, Nigeria',
        address: 'Along Dutsin-Ma Road, Kurfi LGA, Katsina State, Nigeria',
        email: 'info@gpsskurfi.edu.ng',
        phone: '+234 (0) 803 000 0000',
        foundedYear: 1976,
        principalName: 'To be assigned in School Settings',
        logoUrl: '/src/assets/images/school_crest_1798191199801.jpg',
        caWeight: 40,
        examWeight: 60,
        gradingScale: DEFAULT_GRADING_SCALE,
      });
    }

    const existingSessions = await db.select().from(academicSessions).limit(1);
    let currentSessionId: number;
    if (existingSessions.length === 0) {
      const [inserted] = await db
        .insert(academicSessions)
        .values({
          name: '2025/2026',
          startDate: '2025-09-15',
          endDate: '2026-07-24',
          isCurrent: true,
          status: 'active',
        })
        .returning();
      currentSessionId = inserted.id;

      await db.insert(academicTerms).values([
        {
          sessionId: currentSessionId,
          termNumber: 1,
          name: 'First Term',
          startDate: '2025-09-15',
          endDate: '2025-12-19',
          nextTermBegins: '2026-01-12',
          isCurrent: true,
          status: 'active',
        },
        {
          sessionId: currentSessionId,
          termNumber: 2,
          name: 'Second Term',
          startDate: '2026-01-12',
          endDate: '2026-04-03',
          nextTermBegins: '2026-04-27',
          isCurrent: false,
          status: 'upcoming',
        },
        {
          sessionId: currentSessionId,
          termNumber: 3,
          name: 'Third Term',
          startDate: '2026-04-27',
          endDate: '2026-07-24',
          nextTermBegins: '2026-09-14',
          isCurrent: false,
          status: 'upcoming',
        },
      ]);
    }

    const existingClasses = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(classes);
    if ((existingClasses[0]?.count ?? 0) === 0) {
      await db.insert(classes).values([
        { name: 'JSS 1A', level: 'JSS 1', levelOrder: 1, section: 'Junior', stream: 'A', capacity: 45 },
        { name: 'JSS 1B', level: 'JSS 1', levelOrder: 1, section: 'Junior', stream: 'B', capacity: 45 },
        { name: 'JSS 2A', level: 'JSS 2', levelOrder: 2, section: 'Junior', stream: 'A', capacity: 45 },
        { name: 'JSS 2B', level: 'JSS 2', levelOrder: 2, section: 'Junior', stream: 'B', capacity: 45 },
        { name: 'JSS 3A', level: 'JSS 3', levelOrder: 3, section: 'Junior', stream: 'A', capacity: 45 },
        { name: 'JSS 3B', level: 'JSS 3', levelOrder: 3, section: 'Junior', stream: 'B', capacity: 45 },
        { name: 'SS 1 Science', level: 'SS 1', levelOrder: 4, section: 'Senior', stream: 'Science', capacity: 45 },
        { name: 'SS 1 Arts', level: 'SS 1', levelOrder: 4, section: 'Senior', stream: 'Arts', capacity: 45 },
        { name: 'SS 2 Science', level: 'SS 2', levelOrder: 5, section: 'Senior', stream: 'Science', capacity: 45 },
        { name: 'SS 2 Arts', level: 'SS 2', levelOrder: 5, section: 'Senior', stream: 'Arts', capacity: 45 },
        { name: 'SS 3 Science', level: 'SS 3', levelOrder: 6, section: 'Senior', stream: 'Science', capacity: 45 },
        { name: 'SS 3 Arts', level: 'SS 3', levelOrder: 6, section: 'Senior', stream: 'Arts', capacity: 45 },
      ]);
    }

    const existingSubjects = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(subjects);
    if ((existingSubjects[0]?.count ?? 0) === 0) {
      await db.insert(subjects).values([
        { code: 'ENG', name: 'English Language', department: 'Languages', section: 'Both', isCore: true },
        { code: 'MTH', name: 'Mathematics', department: 'Mathematics & IT', section: 'Both', isCore: true },
        { code: 'HAU', name: 'Hausa Language', department: 'Languages', section: 'Both', isCore: true },
        { code: 'IRS', name: 'Islamic Religious Studies', department: 'Islamic & Civic Studies', section: 'Both', isCore: true },
        { code: 'CIV', name: 'Civic Education', department: 'Islamic & Civic Studies', section: 'Both', isCore: true },
        { code: 'BSC', name: 'Basic Science', department: 'Sciences', section: 'Junior', isCore: true },
        { code: 'BTC', name: 'Basic Technology', department: 'Vocational & Technical', section: 'Junior', isCore: true },
        { code: 'SOS', name: 'Social Studies', department: 'Humanities', section: 'Junior', isCore: true },
        { code: 'CSC', name: 'Computer Studies', department: 'Mathematics & IT', section: 'Both', isCore: true },
        { code: 'AGR', name: 'Agricultural Science', department: 'Vocational & Technical', section: 'Both', isCore: false },
        { code: 'PHY', name: 'Physics', department: 'Sciences', section: 'Senior', isCore: true },
        { code: 'CHM', name: 'Chemistry', department: 'Sciences', section: 'Senior', isCore: true },
        { code: 'BIO', name: 'Biology', department: 'Sciences', section: 'Senior', isCore: true },
        { code: 'FMT', name: 'Further Mathematics', department: 'Mathematics & IT', section: 'Senior', isCore: false },
        { code: 'GEO', name: 'Geography', department: 'Humanities', section: 'Senior', isCore: false },
        { code: 'ECO', name: 'Economics', department: 'Humanities', section: 'Senior', isCore: false },
        { code: 'GOV', name: 'Government', department: 'Humanities', section: 'Senior', isCore: false },
        { code: 'LIT', name: 'Literature in English', department: 'Languages', section: 'Senior', isCore: false },
        { code: 'ARA', name: 'Arabic Language', department: 'Languages', section: 'Both', isCore: false },
        { code: 'ACC', name: 'Financial Accounting', department: 'Vocational & Technical', section: 'Senior', isCore: false },
      ]);

      const allClasses = await db.select().from(classes);
      const allSubjects = await db.select().from(subjects);
      const mappings: Array<{ classId: number; subjectId: number }> = [];
      for (const cls of allClasses) {
        for (const sub of allSubjects) {
          if (sub.section === 'Both' || sub.section === cls.section) {
            mappings.push({ classId: cls.id, subjectId: sub.id });
          }
        }
      }
      if (mappings.length > 0) {
        await db.insert(classSubjects).values(mappings).onConflictDoNothing();
      }
    }

    const existingAnnouncements = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(announcements);
    if ((existingAnnouncements[0]?.count ?? 0) === 0) {
      await db.insert(announcements).values([
        {
          title: 'Welcome to the 2025/2026 Academic Session',
          content:
            'Management welcomes all returning and newly admitted students, parents, and staff to the digital school portal of Government Pilot Secondary School Kurfi. Parents and students can track attendance, academic results, and termly notices once accounts are verified.',
          category: 'Notice',
          audience: 'all',
          isPublished: true,
        },
        {
          title: 'Admissions Open for 2025/2026 JSS 1 & SS 1 Intake',
          content:
            'Prospective families in Kurfi Local Government and across Katsina State may now submit online admission applications through the Admissions section. Entrance screening dates will be communicated by the Admissions Office.',
          category: 'Admissions',
          audience: 'public',
          isPublished: true,
        },
      ]);
    }

    const existingEvents = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(events);
    if ((existingEvents[0]?.count ?? 0) === 0) {
      await db.insert(events).values([
        {
          title: 'First Term Resumption & Morning Assembly',
          description:
            'Formal resumption of academic activities for Junior and Senior Secondary classes.',
          eventDate: '2025-09-15',
          startTime: '07:45',
          location: 'Main Assembly Courtyard',
          category: 'Academic',
          isPublic: true,
        },
        {
          title: 'Parents-Teachers Association (PTA) General Meeting',
          description:
            'Termly stakeholder briefing on academic standards, infrastructure, and student welfare.',
          eventDate: '2025-11-08',
          startTime: '10:00',
          location: 'School Multipurpose Hall',
          category: 'Community',
          isPublic: true,
        },
      ]);
    }

    // Ensure at least one term is marked current if session exists
    const currentTerms = await db
      .select()
      .from(academicTerms)
      .where(eq(academicTerms.isCurrent, true))
      .limit(1);
    if (currentTerms.length === 0) {
      const firstTerm = await db.select().from(academicTerms).limit(1);
      if (firstTerm[0]) {
        await db
          .update(academicTerms)
          .set({ isCurrent: true })
          .where(eq(academicTerms.id, firstTerm[0].id));
      }
    }
  } catch (error) {
    console.error('Failed to ensure institutional config:', error);
    throw new Error('Database initialization failed. Please try again later.', {
      cause: error,
    });
  }
}
