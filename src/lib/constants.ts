import type { GradingBand, UserRole } from '../db/schema.ts';

export const SCHOOL_ASSETS = {
  campusHero: '/src/assets/images/campus_hero_1798191200378.jpg',
  scienceLab: '/src/assets/images/science_lab_1798191200769.jpg',
  library: '/src/assets/images/school_library_1798191200742.jpg',
  courtyard: '/src/assets/images/sports_courtyard_1798191201500.jpg',
  crest: '/src/assets/images/school_crest_1798191199801.jpg',
} as const;

export const DEFAULT_GRADING_SCALE: GradingBand[] = [
  { grade: 'A1', min: 75, max: 100, remark: 'Excellent' },
  { grade: 'B2', min: 70, max: 74, remark: 'Very Good' },
  { grade: 'B3', min: 65, max: 69, remark: 'Good' },
  { grade: 'C4', min: 60, max: 64, remark: 'Credit' },
  { grade: 'C5', min: 55, max: 59, remark: 'Credit' },
  { grade: 'C6', min: 50, max: 54, remark: 'Credit' },
  { grade: 'D7', min: 45, max: 49, remark: 'Pass' },
  { grade: 'E8', min: 40, max: 44, remark: 'Pass' },
  { grade: 'F9', min: 0, max: 39, remark: 'Fail' },
];

export const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: 'Super Admin',
  school_admin: 'School Admin',
  principal: 'Principal',
  vice_principal: 'Vice Principal',
  exam_officer: 'Examination Officer',
  teacher: 'Teacher',
  accountant: 'Accountant',
  student: 'Student',
  parent: 'Parent / Guardian',
};

export const ADMIN_ROLES: UserRole[] = [
  'super_admin',
  'school_admin',
  'principal',
  'vice_principal',
];

export const NIGERIAN_STATES = [
  'Katsina',
  'Kano',
  'Kaduna',
  'Jigawa',
  'Zamfara',
  'Sokoto',
  'Kebbi',
  'Abia',
  'Adamawa',
  'Akwa Ibom',
  'Anambra',
  'Bauchi',
  'Bayelsa',
  'Benue',
  'Borno',
  'Cross River',
  'Delta',
  'Ebonyi',
  'Edo',
  'Ekiti',
  'Enugu',
  'FCT Abuja',
  'Gombe',
  'Imo',
  'Kogi',
  'Kwara',
  'Lagos',
  'Nasarawa',
  'Niger',
  'Ogun',
  'Ondo',
  'Osun',
  'Oyo',
  'Plateau',
  'Rivers',
  'Taraba',
  'Yobe',
] as const;

export const KATSINA_LGAS = [
  'Kurfi',
  'Katsina',
  'Batagarawa',
  'Batsari',
  'Baure',
  'Bindawa',
  'Charanchi',
  'Dandume',
  'Danja',
  'Dan Musa',
  'Daura',
  'Dutsi',
  'Dutsin Ma',
  'Faskari',
  'Funtua',
  'Ingawa',
  'Jibia',
  'Kafur',
  'Kaita',
  'Kankara',
  'Kankia',
  'Kusada',
  "Mai'Adua",
  'Malumfashi',
  'Mani',
  'Mashi',
  'Matazu',
  'Musawa',
  'Rimi',
  'Sabuwa',
  'Safana',
  'Sandamu',
  'Zango',
] as const;

export const CLASS_LEVELS = [
  'JSS 1',
  'JSS 2',
  'JSS 3',
  'SS 1',
  'SS 2',
  'SS 3',
] as const;

export const DEPARTMENTS = [
  'Sciences',
  'Mathematics & IT',
  'Languages',
  'Humanities',
  'Islamic & Civic Studies',
  'Vocational & Technical',
] as const;

export const DAYS_OF_WEEK = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
] as const;

export function calculateGrade(
  total: number,
  scale: GradingBand[] = DEFAULT_GRADING_SCALE,
): { grade: string; remark: string } {
  const rounded = Math.max(0, Math.min(100, Math.round(total)));
  for (const band of scale) {
    if (rounded >= band.min && rounded <= band.max) {
      return { grade: band.grade, remark: band.remark };
    }
  }
  return { grade: 'F9', remark: 'Fail' };
}

export function formatNaira(amount: number | string): string {
  const value = typeof amount === 'string' ? Number.parseFloat(amount) : amount;
  if (!Number.isFinite(value)) return '₦0.00';
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatDate(dateStr?: string | Date | null): string {
  if (!dateStr) return '—';
  const d = typeof dateStr === 'string' ? new Date(dateStr) : dateStr;
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString('en-NG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}
