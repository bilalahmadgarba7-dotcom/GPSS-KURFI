import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Printer, Save } from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import { SCHOOL_ASSETS, calculateGrade } from '../../lib/constants.ts';
import type {
  AcademicSession,
  AcademicTerm,
  ClassItem,
  CurrentUserState,
  StudentItem,
  SubjectItem,
} from '../../types.ts';

interface SheetRow {
  studentId: number;
  admissionNumber: string;
  firstName: string;
  lastName: string;
  middleName: string | null;
  ca1: number;
  ca2: number;
  exam: number;
  total: number;
  grade: string;
  remark: string;
}

interface BroadsheetResponse {
  subjects: Array<{ id: number; code: string; name: string }>;
  rows: Array<{
    studentId: number;
    admissionNumber: string;
    studentName: string;
    scores: Record<string, { total: number; grade: string }>;
    subjectsSat: number;
    totalScore: number;
    average: number;
    position: number | null;
  }>;
  classApproval: {
    status: string;
    teacherRemark: string | null;
    principalRemark: string | null;
  } | null;
}

interface ReportCardData {
  student: StudentItem;
  session: AcademicSession | null;
  term: AcademicTerm | null;
  published: boolean;
  results: Array<{
    id: number;
    subjectCode: string;
    subjectName: string;
    ca1: number;
    ca2: number;
    exam: number;
    total: number;
    grade: string;
    remark: string;
  }>;
  summary: { totalScore: number; average: number; subjectsCount: number };
  approval: {
    status: string;
    teacherRemark: string | null;
    principalRemark: string | null;
  } | null;
  attendanceSummary: { present: number; absent: number; late: number; excused: number };
}

export function ResultsView({ userState }: { userState: CurrentUserState }) {
  const isStudentOrParent = ['student', 'parent'].includes(userState.role);
  const canApprove = [
    'super_admin',
    'school_admin',
    'principal',
    'vice_principal',
    'exam_officer',
  ].includes(userState.role);

  const [mode, setMode] = useState<'entry' | 'broadsheet' | 'report-card'>(
    isStudentOrParent ? 'report-card' : 'entry',
  );
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [terms, setTerms] = useState<AcademicTerm[]>([]);
  const [students, setStudents] = useState<StudentItem[]>([]);

  const [sessionId, setSessionId] = useState<number>(userState.currentSession?.id ?? 0);
  const [termId, setTermId] = useState<number>(userState.currentTerm?.id ?? 0);
  const [classId, setClassId] = useState<number>(0);
  const [subjectId, setSubjectId] = useState<number>(0);
  const [reportStudentId, setReportStudentId] = useState<number>(userState.student?.id ?? 0);

  const [sheetRows, setSheetRows] = useState<SheetRow[]>([]);
  const [broadsheet, setBroadsheet] = useState<BroadsheetResponse | null>(null);
  const [reportCard, setReportCard] = useState<ReportCardData | null>(null);
  const [teacherRemark, setTeacherRemark] = useState('');
  const [principalRemark, setPrincipalRemark] = useState('');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [loading, setLoading] = useState(false);

  const sessionTerms = terms.filter((t) => t.sessionId === sessionId);

  useEffect(() => {
    Promise.all([
      authFetch('/api/classes'),
      authFetch('/api/subjects'),
      authFetch('/api/sessions'),
      authFetch('/api/students'),
    ])
      .then(async ([cRes, subRes, seRes, stRes]) => {
        const cJson = await cRes.json();
        const subJson = await subRes.json();
        const seJson = await seRes.json();
        const stJson = await stRes.json();

        const cls: ClassItem[] = cJson.classes ?? [];
        const subs: SubjectItem[] = subJson.subjects ?? [];
        const ses: AcademicSession[] = seJson.sessions ?? [];
        const trm: AcademicTerm[] = seJson.terms ?? [];
        const sts: StudentItem[] = stJson.students ?? [];

        setClasses(cls);
        setSubjects(subs);
        setSessions(ses);
        setTerms(trm);
        setStudents(sts);

        if (cls[0]) setClassId(cls[0].id);
        if (subs[0]) setSubjectId(subs[0].id);
        const curSes = userState.currentSession?.id ?? ses[0]?.id ?? 0;
        setSessionId(curSes);
        const curTerm =
          userState.currentTerm?.id ?? trm.find((t) => t.sessionId === curSes)?.id ?? 0;
        setTermId(curTerm);
        if (userState.student?.id) {
          setReportStudentId(userState.student.id);
        } else if (sts[0]) {
          setReportStudentId(sts[0].id);
        }
      })
      .catch(() => {});
  }, [userState.currentSession?.id, userState.currentTerm?.id, userState.student?.id]);

  const loadEntrySheet = useCallback(async () => {
    if (!classId || !subjectId || !sessionId || !termId) return;
    setLoading(true);
    setNotice(null);
    try {
      const res = await authFetch(
        `/api/results/sheet?classId=${classId}&subjectId=${subjectId}&sessionId=${sessionId}&termId=${termId}`,
      );
      const json = await res.json();
      if (!res.ok) {
        setSheetRows([]);
        setNotice({ type: 'error', text: json.error || 'Could not load score sheet.' });
      } else {
        setSheetRows(json.rows ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [classId, sessionId, subjectId, termId]);

  const loadBroadsheet = useCallback(async () => {
    if (!classId || !sessionId || !termId) return;
    setLoading(true);
    setNotice(null);
    try {
      const res = await authFetch(
        `/api/results/broadsheet?classId=${classId}&sessionId=${sessionId}&termId=${termId}`,
      );
      const json = await res.json();
      if (!res.ok) {
        setBroadsheet(null);
        setNotice({ type: 'error', text: json.error || 'Could not load broadsheet.' });
      } else {
        setBroadsheet(json);
        setTeacherRemark(json.classApproval?.teacherRemark || '');
        setPrincipalRemark(json.classApproval?.principalRemark || '');
      }
    } finally {
      setLoading(false);
    }
  }, [classId, sessionId, termId]);

  const loadReportCard = useCallback(async () => {
    if (!reportStudentId || !sessionId || !termId) return;
    setLoading(true);
    setNotice(null);
    try {
      const res = await authFetch(
        `/api/results/report-card?studentId=${reportStudentId}&sessionId=${sessionId}&termId=${termId}`,
      );
      const json = await res.json();
      if (!res.ok) {
        setReportCard(null);
        setNotice({ type: 'error', text: json.error || 'Could not load report card.' });
      } else {
        setReportCard(json);
      }
    } finally {
      setLoading(false);
    }
  }, [reportStudentId, sessionId, termId]);

  useEffect(() => {
    if (mode === 'entry' && !isStudentOrParent) loadEntrySheet();
    if (mode === 'broadsheet' && !isStudentOrParent) loadBroadsheet();
    if (mode === 'report-card') loadReportCard();
  }, [mode, isStudentOrParent, loadEntrySheet, loadBroadsheet, loadReportCard]);

  function updateScore(idx: number, field: 'ca1' | 'ca2' | 'exam', raw: string) {
    const val = Math.max(0, Number.parseFloat(raw) || 0);
    setSheetRows((prev) => {
      const copy = [...prev];
      const row = { ...copy[idx], [field]: val };
      const total = Math.min(100, row.ca1 + row.ca2 + row.exam);
      const { grade, remark } = calculateGrade(total, userState.settings?.gradingScale);
      row.total = Number(total.toFixed(2));
      row.grade = grade;
      row.remark = remark;
      copy[idx] = row;
      return copy;
    });
  }

  async function saveScores() {
    setNotice(null);
    const res = await authFetch('/api/results/batch', {
      method: 'POST',
      body: JSON.stringify({
        classId,
        subjectId,
        sessionId,
        termId,
        entries: sheetRows.map((r) => ({
          studentId: r.studentId,
          ca1: Number(r.ca1),
          ca2: Number(r.ca2),
          exam: Number(r.exam),
        })),
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setNotice({ type: 'error', text: json.error || 'Failed to save scores.' });
    } else {
      setNotice({ type: 'success', text: `Saved ${json.count} student score(s) with automatic grading.` });
      await loadEntrySheet();
    }
  }

  async function updateApproval(status: 'submitted' | 'approved' | 'published') {
    setNotice(null);
    const res = await authFetch('/api/results/approve', {
      method: 'POST',
      body: JSON.stringify({
        classId,
        sessionId,
        termId,
        status,
        teacherRemark: teacherRemark.trim() || null,
        principalRemark: principalRemark.trim() || null,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setNotice({ type: 'error', text: json.error || 'Approval update failed.' });
    } else {
      setNotice({ type: 'success', text: `Class results status updated to ${status}.` });
      await loadBroadsheet();
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="font-serif text-2xl font-semibold text-[#0B2347]">
            Results, Broadsheets &amp; Report Cards
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Supports First, Second, and Third Term records with configurable grading scale
          </p>
        </div>

        {!isStudentOrParent && (
          <div className="flex gap-1 p-1 bg-slate-200/70 rounded-md">
            {(
              [
                ['entry', 'Score Entry'],
                ['broadsheet', 'Class Broadsheet'],
                ['report-card', 'Report Card'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setMode(id)}
                className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer whitespace-nowrap ${
                  mode === id ? 'bg-[#0B2347] text-white' : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-md p-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-3 no-print">
        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">Session</label>
          <select
            value={sessionId}
            onChange={(e) => {
              const sid = Number(e.target.value);
              setSessionId(sid);
              const firstTerm = terms.find((t) => t.sessionId === sid);
              if (firstTerm) setTermId(firstTerm.id);
            }}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>{s.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">Term</label>
          <select
            value={termId}
            onChange={(e) => setTermId(Number(e.target.value))}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
          >
            {sessionTerms.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </div>

        {mode !== 'report-card' && (
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Class</label>
            <select
              value={classId}
              onChange={(e) => setClassId(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
        )}

        {mode === 'entry' && (
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Subject</label>
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>{sub.name} ({sub.code})</option>
              ))}
            </select>
          </div>
        )}

        {mode === 'report-card' && (
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Student</label>
            <select
              value={reportStudentId}
              onChange={(e) => setReportStudentId(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              {students.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.lastName}, {st.firstName} ({st.admissionNumber})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {notice && (
        <div
          className={`p-3 rounded-md text-xs border flex items-center gap-2 no-print ${
            notice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {notice.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Score Entry Mode */}
      {mode === 'entry' && !isStudentOrParent && (
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
            <span className="text-xs font-semibold text-[#0B2347]">
              Continuous Assessment &amp; Exam Entry (CA1 max 20 · CA2 max 20 · Exam max {userState.settings?.examWeight ?? 60})
            </span>
            {sheetRows.length > 0 && (
              <button
                onClick={saveScores}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#0B2347] rounded-md cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" /> Save Scores
              </button>
            )}
          </div>
          {loading ? (
            <div className="p-6 text-xs text-slate-500">Loading class roster...</div>
          ) : sheetRows.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No active students found in this class (or you are not assigned to teach this class/subject).
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Student</th>
                    <th className="py-2.5 px-4 font-medium w-24">CA 1</th>
                    <th className="py-2.5 px-4 font-medium w-24">CA 2</th>
                    <th className="py-2.5 px-4 font-medium w-28">Exam</th>
                    <th className="py-2.5 px-4 font-medium w-24 text-right">Total</th>
                    <th className="py-2.5 px-4 font-medium w-20">Grade</th>
                    <th className="py-2.5 px-4 font-medium">Remark</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sheetRows.map((row, idx) => (
                    <tr key={row.studentId}>
                      <td className="py-2 px-4">
                        <p className="font-medium text-slate-900 text-xs">
                          {row.lastName}, {row.firstName}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500">
                          {row.admissionNumber}
                        </p>
                      </td>
                      <td className="py-2 px-4">
                        <input
                          type="number"
                          min={0}
                          max={20}
                          value={row.ca1}
                          onChange={(e) => updateScore(idx, 'ca1', e.target.value)}
                          className="w-20 px-2 py-1 text-xs font-mono border border-slate-300 rounded tabular-nums"
                        />
                      </td>
                      <td className="py-2 px-4">
                        <input
                          type="number"
                          min={0}
                          max={20}
                          value={row.ca2}
                          onChange={(e) => updateScore(idx, 'ca2', e.target.value)}
                          className="w-20 px-2 py-1 text-xs font-mono border border-slate-300 rounded tabular-nums"
                        />
                      </td>
                      <td className="py-2 px-4">
                        <input
                          type="number"
                          min={0}
                          max={userState.settings?.examWeight ?? 60}
                          value={row.exam}
                          onChange={(e) => updateScore(idx, 'exam', e.target.value)}
                          className="w-20 px-2 py-1 text-xs font-mono border border-slate-300 rounded tabular-nums"
                        />
                      </td>
                      <td className="py-2 px-4 text-right font-mono font-semibold text-[#0B2347] text-xs tabular-nums">
                        {row.total}
                      </td>
                      <td className="py-2 px-4 font-mono text-xs font-semibold text-[#9E7823]">
                        {row.grade}
                      </td>
                      <td className="py-2 px-4 text-xs text-slate-600">{row.remark}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Broadsheet Mode */}
      {mode === 'broadsheet' && !isStudentOrParent && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
              <div className="text-xs font-semibold text-[#0B2347]">
                Class Broadsheet · Status:{' '}
                <span className="capitalize text-[#9E7823]">
                  {broadsheet?.classApproval?.status || 'draft'}
                </span>
              </div>
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0B2347] hover:underline cursor-pointer no-print"
              >
                <Printer className="w-3.5 h-3.5" /> Print Broadsheet
              </button>
            </div>
            {broadsheet && broadsheet.rows.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2.5 px-3 font-medium">Pos</th>
                      <th className="py-2.5 px-3 font-medium">Student</th>
                      {broadsheet.subjects.map((sub) => (
                        <th key={sub.id} className="py-2.5 px-2 font-mono text-center">
                          {sub.code}
                        </th>
                      ))}
                      <th className="py-2.5 px-3 text-right font-medium">Total</th>
                      <th className="py-2.5 px-3 text-right font-medium">Average</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {broadsheet.rows.map((r) => (
                      <tr key={r.studentId}>
                        <td className="py-2.5 px-3 font-mono font-semibold text-[#0B2347] tabular-nums">
                          {r.position ?? '—'}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className="font-medium text-slate-900">{r.studentName}</span>
                          <span className="ml-2 font-mono text-[11px] text-slate-400">
                            {r.admissionNumber}
                          </span>
                        </td>
                        {broadsheet.subjects.map((sub) => {
                          const sc = r.scores[sub.code];
                          return (
                            <td
                              key={sub.id}
                              className="py-2.5 px-2 text-center font-mono tabular-nums"
                            >
                              {sc ? `${sc.total} (${sc.grade})` : '—'}
                            </td>
                          );
                        })}
                        <td className="py-2.5 px-3 text-right font-mono font-semibold tabular-nums">
                          {r.totalScore}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-[#0B2347] tabular-nums">
                          {r.average}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-8 text-center text-xs text-slate-500">
                No scores entered yet for this class and term.
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-md p-5 space-y-3 no-print">
            <h3 className="text-sm font-semibold text-[#0B2347]">
              Remarks &amp; Result Publication Workflow
            </h3>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Form Teacher&apos;s Remark
                </label>
                <input
                  value={teacherRemark}
                  onChange={(e) => setTeacherRemark(e.target.value)}
                  placeholder="Commendation or advice..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Principal&apos;s Remark
                </label>
                <input
                  value={principalRemark}
                  onChange={(e) => setPrincipalRemark(e.target.value)}
                  placeholder="Official principal endorsement..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                onClick={() => updateApproval('submitted')}
                className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                Submit for Approval
              </button>
              {canApprove && (
                <>
                  <button
                    onClick={() => updateApproval('approved')}
                    className="px-4 py-2 text-xs font-semibold text-[#0B2347] bg-[#F8F1DE] border border-[#CFA847] rounded-md cursor-pointer"
                  >
                    Approve Results
                  </button>
                  <button
                    onClick={() => updateApproval('published')}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0B2347] rounded-md cursor-pointer"
                  >
                    Publish to Students &amp; Parents
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Printable Official Report Card */}
      {mode === 'report-card' && (
        <div className="space-y-4">
          <div className="flex justify-end no-print">
            <button
              onClick={() => window.print()}
              disabled={!reportCard || reportCard.results.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B2347] rounded-md disabled:opacity-40 cursor-pointer"
            >
              <Printer className="w-4 h-4" /> Print / Download PDF Report Card
            </button>
          </div>

          {!reportCard ? (
            <div className="p-8 bg-white border border-slate-200 rounded-md text-center text-xs text-slate-500">
              Select a student, session, and term to display the report card.
            </div>
          ) : isStudentOrParent && !reportCard.published ? (
            <div className="p-8 bg-white border border-slate-200 rounded-md text-center text-sm text-slate-600">
              Results for {reportCard.term?.name || 'this term'} ({reportCard.session?.name})
              have not yet been published by the Examination Office.
            </div>
          ) : (
            <div className="print-card bg-white border-2 border-[#0B2347] rounded-md p-6 sm:p-8 space-y-6">
              <div className="flex flex-col sm:flex-row items-center gap-4 border-b-2 border-[#B88F2D] pb-5">
                <img
                  src={userState.settings?.logoUrl || SCHOOL_ASSETS.crest}
                  alt="School Crest"
                  className="w-16 h-16 rounded-full border border-[#B88F2D] object-cover bg-white shrink-0"
                />
                <div className="text-center sm:text-left flex-1">
                  <h3 className="font-serif text-xl sm:text-2xl font-bold text-[#0B2347]">
                    {userState.settings?.schoolName || 'GOVERNMENT PILOT SECONDARY SCHOOL KURFI'}
                  </h3>
                  <p className="text-xs text-slate-600">
                    {userState.settings?.address || 'Kurfi LGA, Katsina State, Nigeria'}
                  </p>
                  <p className="text-xs font-semibold text-[#9E7823] mt-1">
                    TERMINAL ACADEMIC REPORT SHEET · {reportCard.term?.name?.toUpperCase()} ·{' '}
                    {reportCard.session?.name}
                  </p>
                </div>
                {reportCard.student.passportUrl && (
                  <img
                    src={reportCard.student.passportUrl}
                    alt={reportCard.student.firstName}
                    className="w-16 h-20 object-cover border border-slate-300 rounded shrink-0"
                  />
                )}
              </div>

              <div className="grid sm:grid-cols-4 gap-3 text-xs bg-slate-50 border border-slate-200 rounded p-4">
                <div>
                  <span className="text-slate-500">Student Name:</span>
                  <p className="font-semibold text-[#0B2347] mt-0.5">
                    {reportCard.student.lastName}, {reportCard.student.firstName}{' '}
                    {reportCard.student.middleName || ''}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Admission No:</span>
                  <p className="font-mono font-semibold text-[#0B2347] mt-0.5">
                    {reportCard.student.admissionNumber}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Class:</span>
                  <p className="font-semibold text-[#0B2347] mt-0.5">
                    {reportCard.student.className || '—'}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Attendance (P/A/L):</span>
                  <p className="font-mono font-semibold text-[#0B2347] mt-0.5 tabular-nums">
                    {reportCard.attendanceSummary.present} /{' '}
                    {reportCard.attendanceSummary.absent} /{' '}
                    {reportCard.attendanceSummary.late}
                  </p>
                </div>
              </div>

              {reportCard.results.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border border-slate-300">
                    <thead className="bg-[#0B2347] text-white">
                      <tr>
                        <th className="py-2.5 px-3 text-left">Subject</th>
                        <th className="py-2.5 px-2 text-right">CA 1</th>
                        <th className="py-2.5 px-2 text-right">CA 2</th>
                        <th className="py-2.5 px-2 text-right">Exam</th>
                        <th className="py-2.5 px-2 text-right">Total</th>
                        <th className="py-2.5 px-2 text-center">Grade</th>
                        <th className="py-2.5 px-3 text-left">Remark</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {reportCard.results.map((r) => (
                        <tr key={r.id}>
                          <td className="py-2 px-3 font-medium text-slate-900">
                            {r.subjectName}
                          </td>
                          <td className="py-2 px-2 text-right font-mono tabular-nums">{r.ca1}</td>
                          <td className="py-2 px-2 text-right font-mono tabular-nums">{r.ca2}</td>
                          <td className="py-2 px-2 text-right font-mono tabular-nums">{r.exam}</td>
                          <td className="py-2 px-2 text-right font-mono font-semibold tabular-nums">
                            {r.total}
                          </td>
                          <td className="py-2 px-2 text-center font-mono font-semibold text-[#0B2347]">
                            {r.grade}
                          </td>
                          <td className="py-2 px-3 text-slate-700">{r.remark}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-slate-500 py-4 text-center">
                  No subject scores recorded for this student in the selected term.
                </p>
              )}

              <div className="grid sm:grid-cols-3 gap-3 text-xs border-t border-slate-200 pt-4">
                <div>
                  <span className="text-slate-500">Subjects Sat:</span>{' '}
                  <span className="font-mono font-semibold tabular-nums">
                    {reportCard.summary.subjectsCount}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Cumulative Total:</span>{' '}
                  <span className="font-mono font-semibold tabular-nums">
                    {reportCard.summary.totalScore}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Term Average:</span>{' '}
                  <span className="font-mono font-semibold text-[#0B2347] tabular-nums">
                    {reportCard.summary.average}%
                  </span>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4 text-xs pt-2">
                <div className="p-3 border border-slate-200 rounded">
                  <p className="text-slate-500 font-medium">Teacher&apos;s Remark</p>
                  <p className="mt-1 text-slate-800">
                    {reportCard.approval?.teacherRemark || '—'}
                  </p>
                </div>
                <div className="p-3 border border-slate-200 rounded">
                  <p className="text-slate-500 font-medium">Principal&apos;s Remark</p>
                  <p className="mt-1 text-slate-800">
                    {reportCard.approval?.principalRemark || '—'}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
