import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Calendar } from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import { ROLE_LABELS, formatDate, formatNaira } from '../../lib/constants.ts';
import type { CurrentUserState, PortalTab } from '../../types.ts';

interface DashboardData {
  role: string;
  currentSession: { id: number; name: string } | null;
  currentTerm: { id: number; name: string } | null;
  metrics: {
    activeStudents: number;
    alumni: number;
    activeStaff: number;
    classes: number;
    subjects: number;
    pendingApplications: number;
    todayPresent: number;
    todayRecorded: number;
    totalRevenue: number;
    termRevenue: number;
    libraryTotalCopies: number;
    libraryAvailableCopies: number;
    libraryBorrowed: number;
    feeStructuresCount: number;
    teacherAssignedCount: number;
    linkedChildrenCount: number;
    myResultCount: number;
  };
  classDistribution: Array<{ className: string; level: string; count: number }>;
  recentAnnouncements: Array<{
    id: number;
    title: string;
    content: string;
    category: string;
    publishedAt: string;
  }>;
  upcomingEvents: Array<{
    id: number;
    title: string;
    eventDate: string;
    location: string | null;
  }>;
  recentPayments: Array<{
    id: number;
    receiptNumber: string;
    amountPaid: string;
    paymentMethod: string;
    paymentDate: string;
    studentName: string;
    admissionNumber: string;
  }>;
}

export function DashboardView({
  userState,
  onNavigate,
}: {
  userState: CurrentUserState;
  onNavigate: (tab: PortalTab) => void;
}) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    authFetch('/api/dashboard')
      .then(async (r) => {
        if (!r.ok) throw new Error('Unable to load dashboard metrics.');
        return r.json();
      })
      .then((json: DashboardData) => {
        if (active) setData(json);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Load failed');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-24 bg-white border border-slate-200 rounded-md animate-pulse" />
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-md animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 bg-red-50 border border-red-200 rounded-md text-sm text-red-900">
        {error || 'Failed to load dashboard.'}
      </div>
    );
  }

  const m = data.metrics;
  const isFinanceViewer = ['super_admin', 'school_admin', 'principal', 'accountant'].includes(
    userState.role,
  );
  const isAdmin = ['super_admin', 'school_admin', 'principal', 'vice_principal'].includes(
    userState.role,
  );

  const cards =
    userState.role === 'student'
      ? [
          {
            label: 'Current Class',
            value: userState.student?.className || 'Not Linked',
            sub: userState.student?.admissionNumber || 'Contact admin to link account',
          },
          {
            label: 'Recorded Subject Results',
            value: String(m.myResultCount),
            sub: 'Across all terms',
          },
          {
            label: 'Active Session',
            value: data.currentSession?.name || '—',
            sub: data.currentTerm?.name || '—',
          },
          {
            label: 'Library Books Available',
            value: String(m.libraryAvailableCopies),
            sub: `Of ${m.libraryTotalCopies} total copies`,
          },
        ]
      : userState.role === 'parent'
        ? [
            {
              label: 'Linked Children',
              value: String(m.linkedChildrenCount),
              sub: 'Verified student wards',
            },
            {
              label: 'Active Session',
              value: data.currentSession?.name || '—',
              sub: data.currentTerm?.name || '—',
            },
            {
              label: 'School Announcements',
              value: String(data.recentAnnouncements.length),
              sub: 'Latest management notices',
            },
            {
              label: 'Upcoming Events',
              value: String(data.upcomingEvents.length),
              sub: 'School calendar',
            },
          ]
        : [
            {
              label: 'Active Students',
              value: String(m.activeStudents),
              sub: `${m.alumni} graduated alumni`,
            },
            {
              label: 'Active Staff',
              value: String(m.activeStaff),
              sub:
                userState.role === 'teacher'
                  ? `${m.teacherAssignedCount} class assignments`
                  : `${m.classes} classes · ${m.subjects} subjects`,
            },
            {
              label: 'Today Attendance',
              value: m.todayRecorded > 0 ? `${m.todayPresent}/${m.todayRecorded}` : '0/0',
              sub:
                m.todayRecorded > 0
                  ? `${Math.round((m.todayPresent / m.todayRecorded) * 100)}% marked present`
                  : 'Not yet recorded today',
            },
            isFinanceViewer
              ? {
                  label: 'Term Revenue Collected',
                  value: formatNaira(m.termRevenue),
                  sub: `${formatNaira(m.totalRevenue)} cumulative`,
                }
              : {
                  label: 'Pending Admissions',
                  value: String(m.pendingApplications),
                  sub: `${m.libraryBorrowed} books currently borrowed`,
                },
          ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-[#9E7823]">
            {ROLE_LABELS[userState.role]} Workspace
            <span className="mx-1.5 text-slate-300">·</span>
            {data.currentSession?.name || 'Session not set'}
            <span className="mx-1.5 text-slate-300">·</span>
            {data.currentTerm?.name || 'Term not set'}
          </p>
          <h2 className="mt-1 font-serif text-2xl sm:text-3xl font-semibold text-[#0B2347]">
            Welcome, {userState.profile.fullName}
          </h2>
        </div>

        <div className="flex flex-wrap gap-2">
          {isAdmin && (
            <button
              onClick={() => onNavigate('students')}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0B2347] rounded-md hover:bg-[#123363] cursor-pointer whitespace-nowrap"
            >
              Manage Students
            </button>
          )}
          {['student', 'parent'].includes(userState.role) && (
            <button
              onClick={() => onNavigate('my-portal')}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0B2347] rounded-md hover:bg-[#123363] cursor-pointer whitespace-nowrap"
            >
              Open My Portal
            </button>
          )}
          {['super_admin', 'school_admin', 'principal', 'vice_principal', 'exam_officer', 'teacher'].includes(
            userState.role,
          ) && (
            <button
              onClick={() => onNavigate('results')}
              className="px-4 py-2 text-xs font-medium text-[#0B2347] bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              Results &amp; Broadsheets
            </button>
          )}
        </div>
      </div>

      {/* Live Database KPI Strip */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => (
          <div
            key={card.label}
            className="bg-white border border-slate-200 rounded-md p-5"
          >
            <p className="text-xs text-slate-500">{card.label}</p>
            <p className="mt-2 font-mono text-2xl font-semibold text-[#0B2347] tabular-nums truncate">
              {card.value}
            </p>
            <p className="mt-1 text-xs text-slate-500 truncate">{card.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Class Distribution Chart */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-md p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-[#0B2347]">
                Enrollment Distribution by Class
              </h3>
              <p className="text-xs text-slate-500">
                Real-time active student counts per class stream
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              Total: {m.activeStudents}
            </span>
          </div>

          {m.activeStudents > 0 ? (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.classDistribution}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="className"
                    tick={{ fontSize: 10, fill: '#475569' }}
                    angle={-25}
                    textAnchor="end"
                    height={55}
                  />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Students" fill="#0B2347" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-56 flex flex-col items-center justify-center border border-dashed border-slate-200 rounded-md bg-slate-50 px-6 text-center">
              <p className="text-sm font-medium text-slate-700">
                No students registered yet
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-sm">
                This dashboard displays live PostgreSQL counts with zero fabricated
                records. Register your first student or review pending admission
                applications to populate enrollment metrics.
              </p>
              {isAdmin && (
                <button
                  onClick={() => onNavigate('students')}
                  className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B2347] rounded-md hover:bg-[#123363] cursor-pointer"
                >
                  Register First Student
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Notices & Upcoming Events */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-md p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-[#0B2347]">
                Recent Announcements
              </h3>
              <button
                onClick={() => onNavigate('announcements')}
                className="text-xs font-medium text-[#9E7823] hover:underline cursor-pointer"
              >
                View all
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {data.recentAnnouncements.map((a) => (
                <div key={a.id} className="py-2.5">
                  <p className="text-xs font-semibold text-slate-900">{a.title}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {a.category} · {formatDate(a.publishedAt)}
                  </p>
                </div>
              ))}
              {data.recentAnnouncements.length === 0 && (
                <p className="py-4 text-xs text-slate-500">No announcements posted.</p>
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-md p-5">
            <h3 className="text-sm font-semibold text-[#0B2347] mb-3">
              Upcoming Calendar
            </h3>
            <div className="space-y-2.5">
              {data.upcomingEvents.map((ev) => (
                <div key={ev.id} className="flex items-start gap-2.5 text-xs">
                  <Calendar className="w-3.5 h-3.5 text-[#9E7823] mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 truncate">{ev.title}</p>
                    <p className="text-slate-500 font-mono text-[11px] tabular-nums">
                      {formatDate(ev.eventDate)}
                      {ev.location ? ` · ${ev.location}` : ''}
                    </p>
                  </div>
                </div>
              ))}
              {data.upcomingEvents.length === 0 && (
                <p className="text-xs text-slate-500">No scheduled events.</p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Recent Payments (strictly finance/admin roles) */}
      {isFinanceViewer && (
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-[#0B2347]">
                Recent Fee Payments
              </h3>
              <p className="text-xs text-slate-500">
                Verified database ledger entries
              </p>
            </div>
            <button
              onClick={() => onNavigate('finance')}
              className="text-xs font-medium text-[#9E7823] hover:underline cursor-pointer"
            >
              Open Finance Module
            </button>
          </div>
          {data.recentPayments.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-5 font-medium">Receipt</th>
                    <th className="py-2.5 px-5 font-medium">Student</th>
                    <th className="py-2.5 px-5 font-medium">Method</th>
                    <th className="py-2.5 px-5 font-medium">Date</th>
                    <th className="py-2.5 px-5 font-medium text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.recentPayments.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-5 font-mono text-xs text-slate-700 tabular-nums">
                        {p.receiptNumber}
                      </td>
                      <td className="py-2.5 px-5">
                        <p className="font-medium text-slate-900">{p.studentName}</p>
                        <p className="text-xs font-mono text-slate-500">
                          {p.admissionNumber}
                        </p>
                      </td>
                      <td className="py-2.5 px-5 text-xs text-slate-600">
                        {p.paymentMethod}
                      </td>
                      <td className="py-2.5 px-5 text-xs font-mono text-slate-600 tabular-nums">
                        {p.paymentDate}
                      </td>
                      <td className="py-2.5 px-5 text-right font-mono font-semibold text-[#0B2347] tabular-nums">
                        {formatNaira(p.amountPaid)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-6 text-xs text-slate-500">
              No payment records logged yet. Configure fee structures and record payments
              in the Finance module.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
