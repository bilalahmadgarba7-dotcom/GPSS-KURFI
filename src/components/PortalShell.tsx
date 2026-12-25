import { useState, type ReactNode } from 'react';
import {
  ArrowUpRight,
  Award,
  BookMarked,
  BookOpen,
  Calendar,
  ChevronRight,
  ClipboardCheck,
  FileText,
  Globe,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Package,
  Settings,
  ShieldAlert,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { SchoolCrest } from './SchoolCrest.tsx';
import { ROLE_LABELS } from '../lib/constants.ts';
import type { CurrentUserState, PortalTab, UserRole } from '../types.ts';

interface NavItem {
  id: PortalTab;
  label: string;
  icon: typeof LayoutDashboard;
  roles: UserRole[];
  section: string;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    roles: [
      'super_admin',
      'school_admin',
      'principal',
      'vice_principal',
      'exam_officer',
      'teacher',
      'accountant',
      'student',
      'parent',
    ],
    section: 'Overview',
  },
  {
    id: 'my-portal',
    label: 'My Profile & Wards',
    icon: UserCheck,
    roles: ['student', 'parent'],
    section: 'Overview',
  },
  {
    id: 'students',
    label: 'Students',
    icon: Users,
    roles: [
      'super_admin',
      'school_admin',
      'principal',
      'vice_principal',
      'exam_officer',
      'teacher',
      'accountant',
    ],
    section: 'People',
  },
  {
    id: 'admissions',
    label: 'Admissions',
    icon: ClipboardCheck,
    roles: ['super_admin', 'school_admin', 'principal', 'vice_principal'],
    section: 'People',
  },
  {
    id: 'promotion',
    label: 'Promotions',
    icon: ArrowUpRight,
    roles: ['super_admin', 'school_admin', 'principal', 'vice_principal'],
    section: 'People',
  },
  {
    id: 'alumni',
    label: 'Alumni',
    icon: GraduationCap,
    roles: ['super_admin', 'school_admin', 'principal', 'vice_principal'],
    section: 'People',
  },
  {
    id: 'staff',
    label: 'Staff & Assignments',
    icon: Award,
    roles: ['super_admin', 'school_admin', 'principal', 'vice_principal', 'teacher'],
    section: 'People',
  },
  {
    id: 'results',
    label: 'Results & Exams',
    icon: BookOpen,
    roles: [
      'super_admin',
      'school_admin',
      'principal',
      'vice_principal',
      'exam_officer',
      'teacher',
      'student',
      'parent',
    ],
    section: 'Academics',
  },
  {
    id: 'attendance',
    label: 'Attendance',
    icon: Calendar,
    roles: [
      'super_admin',
      'school_admin',
      'principal',
      'vice_principal',
      'teacher',
      'student',
      'parent',
    ],
    section: 'Academics',
  },
  {
    id: 'timetable',
    label: 'Timetable',
    icon: Calendar,
    roles: [
      'super_admin',
      'school_admin',
      'principal',
      'vice_principal',
      'exam_officer',
      'teacher',
      'student',
      'parent',
    ],
    section: 'Academics',
  },
  {
    id: 'finance',
    label: 'School Fees & Finance',
    icon: Wallet,
    roles: [
      'super_admin',
      'school_admin',
      'principal',
      'accountant',
      'student',
      'parent',
    ],
    section: 'Administration',
  },
  {
    id: 'library',
    label: 'Library',
    icon: BookMarked,
    roles: ['super_admin', 'school_admin', 'principal', 'teacher', 'student'],
    section: 'Operations',
  },
  {
    id: 'discipline',
    label: 'Discipline Records',
    icon: ShieldAlert,
    roles: ['super_admin', 'school_admin', 'principal', 'vice_principal', 'teacher'],
    section: 'Operations',
  },
  {
    id: 'inventory',
    label: 'Inventory',
    icon: Package,
    roles: ['super_admin', 'school_admin', 'principal', 'vice_principal', 'accountant'],
    section: 'Operations',
  },
  {
    id: 'announcements',
    label: 'News & Events',
    icon: Megaphone,
    roles: [
      'super_admin',
      'school_admin',
      'principal',
      'vice_principal',
      'exam_officer',
      'teacher',
      'accountant',
      'student',
      'parent',
    ],
    section: 'Communications',
  },
  {
    id: 'documents',
    label: 'Documents',
    icon: FileText,
    roles: [
      'super_admin',
      'school_admin',
      'principal',
      'vice_principal',
      'teacher',
      'student',
      'parent',
    ],
    section: 'Communications',
  },
  {
    id: 'settings',
    label: 'School Settings & Roles',
    icon: Settings,
    roles: ['super_admin', 'school_admin', 'principal'],
    section: 'Administration',
  },
];

interface PortalShellProps {
  userState: CurrentUserState;
  activeTab: PortalTab;
  onSelectTab: (tab: PortalTab) => void;
  onBackToWebsite: () => void;
  onSignOut: () => void;
  children: ReactNode;
}

export function PortalShell({
  userState,
  activeTab,
  onSelectTab,
  onBackToWebsite,
  onSignOut,
  children,
}: PortalShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const visibleItems = NAV_ITEMS.filter((item) =>
    item.roles.includes(userState.role),
  );
  const grouped = visibleItems.reduce<Record<string, NavItem[]>>((acc, item) => {
    if (!acc[item.section]) acc[item.section] = [];
    acc[item.section].push(item);
    return acc;
  }, {});

  const activeLabel =
    NAV_ITEMS.find((i) => i.id === activeTab)?.label ?? 'Dashboard';

  return (
    <div className="min-h-screen bg-[#F5F7FA] flex">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden no-print"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-64 bg-[#071731] text-slate-200 flex flex-col transition-transform duration-200 no-print ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 border-b border-white/10 flex items-center justify-between shrink-0">
          <button
            onClick={() => onSelectTab('dashboard')}
            className="flex items-center gap-2.5 text-left cursor-pointer"
          >
            <SchoolCrest src={userState.settings?.logoUrl} size="sm" />
            <div className="min-w-0">
              <p className="font-serif text-sm font-semibold text-white truncate">
                GPSS Kurfi
              </p>
              <p className="text-[11px] text-[#CFA847] truncate">
                {ROLE_LABELS[userState.role]}
              </p>
            </div>
          </button>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 text-slate-300 hover:text-white"
            aria-label="Close sidebar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {Object.entries(grouped).map(([section, items]) => (
            <div key={section}>
              <p className="px-3 mb-1.5 text-[11px] font-medium text-slate-400">
                {section}
              </p>
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        onSelectTab(item.id);
                        setSidebarOpen(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-md transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#B88F2D] text-[#071731] font-semibold'
                          : 'text-slate-300 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        <div className="p-3 border-t border-white/10 space-y-1 shrink-0">
          <button
            onClick={onBackToWebsite}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white rounded-md cursor-pointer"
          >
            <Globe className="w-4 h-4 shrink-0" />
            <span>Public Website</span>
          </button>
          <button
            onClick={onSignOut}
            className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-red-300 hover:bg-red-500/15 rounded-md cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-5 sm:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-700 hover:bg-slate-100 rounded-md"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-1.5 text-sm min-w-0">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">
                GPSS Kurfi
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400 hidden sm:inline shrink-0" />
              <h1 className="font-semibold text-[#0B2347] truncate">
                {activeLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            {userState.currentSession && (
              <span className="hidden md:inline text-xs font-mono text-slate-600 tabular-nums whitespace-nowrap">
                {userState.currentSession.name}
                <span className="mx-1.5 text-slate-300">·</span>
                {userState.currentTerm?.name || 'Term 1'}
              </span>
            )}
            <div className="flex items-center gap-2.5">
              {userState.profile.avatarUrl ? (
                <img
                  src={userState.profile.avatarUrl}
                  alt={userState.profile.fullName}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full border border-slate-200 object-cover"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-[#0B2347] text-white text-xs font-semibold flex items-center justify-center">
                  {userState.profile.fullName[0]?.toUpperCase() || 'U'}
                </div>
              )}
              <div className="hidden sm:block text-left leading-tight">
                <p className="text-xs font-semibold text-slate-900 max-w-[140px] truncate">
                  {userState.profile.fullName}
                </p>
                <p className="text-[11px] text-slate-500">
                  {ROLE_LABELS[userState.role]}
                </p>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-5 sm:p-8 max-w-[1400px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
