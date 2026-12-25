import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Save } from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import type { ClassItem, CurrentUserState, StaffItem, StudentItem } from '../../types.ts';

type AttStatus = 'present' | 'absent' | 'late' | 'excused';

export function AttendanceView({ userState }: { userState: CurrentUserState }) {
  const isStudentOrParent = ['student', 'parent'].includes(userState.role);
  const isAdmin = ['super_admin', 'school_admin', 'principal', 'vice_principal'].includes(
    userState.role,
  );

  const [tab, setTab] = useState<'mark' | 'report'>(isStudentOrParent ? 'report' : 'mark');
  const [entityType, setEntityType] = useState<'student' | 'staff'>('student');
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [classId, setClassId] = useState<number>(0);
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [month, setMonth] = useState<string>(new Date().toISOString().slice(0, 7));

  const [roster, setRoster] = useState<Array<{ id: number; name: string; code: string }>>([]);
  const [marks, setMarks] = useState<Record<number, AttStatus>>({});
  const [records, setRecords] = useState<
    Array<{
      id: number;
      date: string;
      status: string;
      studentName: string;
      staffName: string;
      admissionNumber: string | null;
      className: string | null;
    }>
  >([]);
  const [summary, setSummary] = useState({ present: 0, absent: 0, late: 0, excused: 0 });
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    authFetch('/api/classes')
      .then((r) => r.json())
      .then((j) => {
        const cls: ClassItem[] = j.classes ?? [];
        setClasses(cls);
        if (cls[0]) setClassId(cls[0].id);
      })
      .catch(() => {});
  }, []);

  const loadRoster = useCallback(async () => {
    if (isStudentOrParent) return;
    if (entityType === 'student') {
      if (!classId) return;
      const res = await authFetch(`/api/students?classId=${classId}&status=active`);
      const json = await res.json();
      const list: StudentItem[] = json.students ?? [];
      setRoster(
        list.map((s) => ({
          id: s.id,
          name: `${s.lastName}, ${s.firstName}`,
          code: s.admissionNumber,
        })),
      );
      const nextMarks: Record<number, AttStatus> = {};
      list.forEach((s) => (nextMarks[s.id] = 'present'));
      setMarks(nextMarks);
    } else {
      const res = await authFetch('/api/staff');
      const json = await res.json();
      const list: StaffItem[] = json.staff ?? [];
      setRoster(
        list.map((m) => ({
          id: m.id,
          name: `${m.lastName}, ${m.firstName}`,
          code: m.staffNumber,
        })),
      );
      const nextMarks: Record<number, AttStatus> = {};
      list.forEach((m) => (nextMarks[m.id] = 'present'));
      setMarks(nextMarks);
    }
  }, [classId, entityType, isStudentOrParent]);

  const loadReport = useCallback(async () => {
    const qs = new URLSearchParams({ entityType, month });
    if (entityType === 'student' && classId && !isStudentOrParent) {
      qs.set('classId', String(classId));
    }
    const res = await authFetch(`/api/attendance?${qs.toString()}`);
    const json = await res.json();
    setRecords(json.records ?? []);
    setSummary(json.summary ?? { present: 0, absent: 0, late: 0, excused: 0 });
  }, [classId, entityType, isStudentOrParent, month]);

  useEffect(() => {
    if (tab === 'mark') loadRoster();
    else loadReport();
  }, [tab, loadRoster, loadReport]);

  async function saveAttendance() {
    setNotice(null);
    if (!userState.currentSession?.id || !userState.currentTerm?.id) return;
    const res = await authFetch('/api/attendance/batch', {
      method: 'POST',
      body: JSON.stringify({
        entityType,
        classId: entityType === 'student' ? classId : null,
        sessionId: userState.currentSession.id,
        termId: userState.currentTerm.id,
        date,
        entries: roster.map((r) => ({
          targetId: r.id,
          status: marks[r.id] ?? 'present',
        })),
      }),
    });
    const json = await res.json();
    if (res.ok) {
      setNotice(`Saved attendance for ${json.count} ${entityType}(s) on ${date}.`);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-semibold text-[#0B2347]">
            Attendance Management
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Daily registers with Present, Absent, Late, and Excused tracking plus monthly reports
          </p>
        </div>

        {!isStudentOrParent && (
          <div className="flex gap-1 p-1 bg-slate-200/70 rounded-md">
            <button
              onClick={() => setTab('mark')}
              className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
                tab === 'mark' ? 'bg-[#0B2347] text-white' : 'text-slate-700'
              }`}
            >
              Mark Register
            </button>
            <button
              onClick={() => setTab('report')}
              className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
                tab === 'report' ? 'bg-[#0B2347] text-white' : 'text-slate-700'
              }`}
            >
              Monthly Report
            </button>
          </div>
        )}
      </div>

      {notice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-md p-4 flex flex-wrap gap-3 items-end">
        {isAdmin && (
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Register Type
            </label>
            <select
              value={entityType}
              onChange={(e) => setEntityType(e.target.value as 'student' | 'staff')}
              className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              <option value="student">Students</option>
              <option value="staff">Staff</option>
            </select>
          </div>
        )}

        {entityType === 'student' && !isStudentOrParent && (
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Class</label>
            <select
              value={classId}
              onChange={(e) => setClassId(Number(e.target.value))}
              className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
        )}

        {tab === 'mark' ? (
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
        ) : (
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Month</label>
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
        )}
      </div>

      {tab === 'mark' && !isStudentOrParent ? (
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
            <span className="text-xs font-semibold text-[#0B2347]">
              Register Roster ({roster.length})
            </span>
            {roster.length > 0 && (
              <button
                onClick={saveAttendance}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#0B2347] rounded-md cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" /> Save Register
              </button>
            )}
          </div>
          {roster.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No active {entityType}s found for this selection.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {roster.map((item) => (
                <div
                  key={item.id}
                  className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900">{item.name}</p>
                    <p className="text-xs font-mono text-slate-500">{item.code}</p>
                  </div>
                  <div className="flex gap-1.5">
                    {(['present', 'absent', 'late', 'excused'] as AttStatus[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setMarks((prev) => ({ ...prev, [item.id]: st }))}
                        className={`px-3 py-1 text-xs font-medium capitalize rounded border cursor-pointer ${
                          marks[item.id] === st
                            ? st === 'present'
                              ? 'bg-emerald-700 text-white border-emerald-700'
                              : st === 'absent'
                                ? 'bg-red-700 text-white border-red-700'
                                : st === 'late'
                                  ? 'bg-amber-600 text-white border-amber-600'
                                  : 'bg-[#0B2347] text-white border-[#0B2347]'
                            : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Present', value: summary.present, color: 'text-emerald-700' },
              { label: 'Absent', value: summary.absent, color: 'text-red-700' },
              { label: 'Late', value: summary.late, color: 'text-amber-700' },
              { label: 'Excused', value: summary.excused, color: 'text-slate-700' },
            ].map((stat) => (
              <div key={stat.label} className="bg-white border border-slate-200 rounded-md p-4">
                <p className="text-xs text-slate-500">{stat.label}</p>
                <p className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${stat.color}`}>
                  {stat.value}
                </p>
              </div>
            ))}
          </div>

          <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
            {records.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No attendance entries found for {month}.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2.5 px-4 font-medium">Date</th>
                      <th className="py-2.5 px-4 font-medium">Name</th>
                      <th className="py-2.5 px-4 font-medium">Class</th>
                      <th className="py-2.5 px-4 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {records.map((r) => (
                      <tr key={r.id}>
                        <td className="py-2.5 px-4 font-mono tabular-nums">{r.date}</td>
                        <td className="py-2.5 px-4 font-medium text-slate-900">
                          {r.studentName || r.staffName}
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">{r.className || 'Staff'}</td>
                        <td className="py-2.5 px-4 capitalize font-semibold">{r.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
