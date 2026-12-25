import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { CheckCircle2, Download, Plus, Trash2 } from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import { DAYS_OF_WEEK, formatDate, formatNaira } from '../../lib/constants.ts';
import type {
  ClassItem,
  CurrentUserState,
  PortalTab,
  StaffItem,
  StudentItem,
  SubjectItem,
} from '../../types.ts';

export function OperationsView({
  mode,
  userState,
}: {
  mode: Extract<
    PortalTab,
    'admissions' | 'timetable' | 'library' | 'discipline' | 'inventory' | 'announcements' | 'documents'
  >;
  userState: CurrentUserState;
}) {
  const isAdmin = ['super_admin', 'school_admin', 'principal', 'vice_principal'].includes(
    userState.role,
  );
  const canPostNotice = [...['super_admin', 'school_admin', 'principal', 'vice_principal', 'exam_officer']].includes(
    userState.role,
  );

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [staff, setStaff] = useState<StaffItem[]>([]);
  const [students, setStudents] = useState<StudentItem[]>([]);

  const [applications, setApplications] = useState<
    Array<{
      id: number;
      applicationNumber: string;
      firstName: string;
      lastName: string;
      gender: string;
      targetLevel: string;
      stateOfOrigin: string;
      lga: string;
      guardianName: string;
      guardianPhone: string;
      status: string;
      submittedAt: string;
    }>
  >([]);
  const [admitClassMap, setAdmitClassMap] = useState<Record<number, number>>({});

  const [timetableRows, setTimetableRows] = useState<
    Array<{
      id: number;
      className: string;
      subjectName: string;
      staffName: string;
      dayOfWeek: string;
      startTime: string;
      endTime: string;
      room: string | null;
    }>
  >([]);
  const [ttForm, setTtForm] = useState({
    classId: 0,
    subjectId: 0,
    staffId: 0,
    dayOfWeek: 'Monday',
    startTime: '08:00',
    endTime: '08:40',
    room: '',
  });

  const [books, setBooks] = useState<
    Array<{
      id: number;
      title: string;
      author: string;
      category: string;
      isbn: string | null;
      totalCopies: number;
      availableCopies: number;
      shelfLocation: string | null;
    }>
  >([]);
  const [txns, setTxns] = useState<
    Array<{
      id: number;
      bookTitle: string;
      studentName: string;
      staffName: string;
      issuedDate: string;
      dueDate: string;
      status: string;
    }>
  >([]);
  const [bookForm, setBookForm] = useState({
    title: '',
    author: '',
    category: 'Textbook',
    totalCopies: 5,
    shelfLocation: '',
  });
  const [issueForm, setIssueForm] = useState({
    bookId: 0,
    studentId: 0,
    dueDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
  });

  const [disciplineRows, setDisciplineRows] = useState<
    Array<{
      id: number;
      studentName: string;
      admissionNumber: string;
      className: string | null;
      incidentDate: string;
      category: string;
      severity: string;
      description: string;
      actionTaken: string | null;
      status: string;
    }>
  >([]);
  const [discForm, setDiscForm] = useState({
    studentId: 0,
    incidentDate: new Date().toISOString().slice(0, 10),
    category: 'Conduct',
    severity: 'minor',
    description: '',
    actionTaken: '',
  });

  const [inventoryItems, setInventoryItems] = useState<
    Array<{
      id: number;
      itemCode: string;
      name: string;
      category: string;
      quantity: number;
      unit: string;
      condition: string;
      location: string | null;
      unitValue: number;
    }>
  >([]);
  const [invForm, setInvForm] = useState({
    name: '',
    category: 'Furniture',
    quantity: 1,
    unit: 'pcs',
    condition: 'good',
    location: '',
    unitValue: 0,
  });

  const [annList, setAnnList] = useState<
    Array<{ id: number; title: string; content: string; category: string; audience: string; publishedAt: string }>
  >([]);
  const [evList, setEvList] = useState<
    Array<{ id: number; title: string; eventDate: string; location: string | null; category: string }>
  >([]);
  const [annForm, setAnnForm] = useState({ title: '', content: '', category: 'Notice', audience: 'all' });
  const [evForm, setEvForm] = useState({
    title: '',
    description: '',
    eventDate: new Date().toISOString().slice(0, 10),
    location: '',
    category: 'Academic',
  });

  const [docs, setDocs] = useState<
    Array<{ id: number; title: string; category: string; fileName: string; sizeBytes: number; isPublic: boolean; createdAt: string }>
  >([]);
  const [docForm, setDocForm] = useState({
    title: '',
    category: 'circular',
    fileName: '',
    mimeType: '',
    sizeBytes: 0,
    dataUrl: '',
    isPublic: true,
  });

  const loadModeData = useCallback(async () => {
    setError(null);
    try {
      if (mode === 'admissions') {
        const [aRes, cRes] = await Promise.all([
          authFetch('/api/admissions'),
          authFetch('/api/classes'),
        ]);
        const aJson = await aRes.json();
        const cJson = await cRes.json();
        setApplications(aJson.applications ?? []);
        const cls: ClassItem[] = cJson.classes ?? [];
        setClasses(cls);
        if (cls[0]) {
          const map: Record<number, number> = {};
          (aJson.applications ?? []).forEach((ap: { id: number; targetLevel: string }) => {
            const match = cls.find((c) => c.level === ap.targetLevel) ?? cls[0];
            map[ap.id] = match.id;
          });
          setAdmitClassMap(map);
        }
      } else if (mode === 'timetable') {
        const [tRes, cRes, sRes, stfRes] = await Promise.all([
          authFetch('/api/timetable'),
          authFetch('/api/classes'),
          authFetch('/api/subjects'),
          authFetch('/api/staff'),
        ]);
        setTimetableRows((await tRes.json()).entries ?? []);
        const cls = (await cRes.json()).classes ?? [];
        const subs = (await sRes.json()).subjects ?? [];
        setClasses(cls);
        setSubjects(subs);
        setStaff((await stfRes.json()).staff ?? []);
        if (cls[0]) setTtForm((p) => ({ ...p, classId: p.classId || cls[0].id }));
        if (subs[0]) setTtForm((p) => ({ ...p, subjectId: p.subjectId || subs[0].id }));
      } else if (mode === 'library') {
        const [lRes, stRes] = await Promise.all([
          authFetch('/api/library/books'),
          ['student', 'parent'].includes(userState.role)
            ? Promise.resolve(null)
            : authFetch('/api/students?status=active'),
        ]);
        const lJson = await lRes.json();
        setBooks(lJson.books ?? []);
        setTxns(lJson.transactions ?? []);
        if (lJson.books?.[0]) setIssueForm((p) => ({ ...p, bookId: p.bookId || lJson.books[0].id }));
        if (stRes) {
          const sts = (await stRes.json()).students ?? [];
          setStudents(sts);
          if (sts[0]) setIssueForm((p) => ({ ...p, studentId: p.studentId || sts[0].id }));
        }
      } else if (mode === 'discipline') {
        const [dRes, stRes] = await Promise.all([
          authFetch('/api/discipline'),
          authFetch('/api/students?status=active'),
        ]);
        setDisciplineRows((await dRes.json()).records ?? []);
        const sts = (await stRes.json()).students ?? [];
        setStudents(sts);
        if (sts[0]) setDiscForm((p) => ({ ...p, studentId: p.studentId || sts[0].id }));
      } else if (mode === 'inventory') {
        const iRes = await authFetch('/api/inventory');
        setInventoryItems((await iRes.json()).items ?? []);
      } else if (mode === 'announcements') {
        const [aRes, eRes] = await Promise.all([
          authFetch('/api/announcements'),
          authFetch('/api/events'),
        ]);
        setAnnList((await aRes.json()).announcements ?? []);
        setEvList((await eRes.json()).events ?? []);
      } else if (mode === 'documents') {
        const dRes = await authFetch('/api/documents');
        setDocs((await dRes.json()).documents ?? []);
      }
    } catch {
      setError('Failed to load module data.');
    }
  }, [mode, userState.role]);

  useEffect(() => {
    setNotice(null);
    loadModeData();
  }, [loadModeData]);

  async function admitApplicant(appId: number) {
    const classId = admitClassMap[appId];
    const sessionId = userState.currentSession?.id;
    if (!classId || !sessionId) return;
    const res = await authFetch(`/api/admissions/${appId}/admit`, {
      method: 'POST',
      body: JSON.stringify({ classId, sessionId }),
    });
    const json = await res.json();
    if (!res.ok) setError(json.error || 'Could not admit applicant.');
    else {
      setNotice(`Applicant admitted! Official Admission No: ${json.student.admissionNumber}`);
      await loadModeData();
    }
  }

  async function addTimetable(e: FormEvent) {
    e.preventDefault();
    if (!userState.currentSession?.id || !userState.currentTerm?.id) return;
    const res = await authFetch('/api/timetable', {
      method: 'POST',
      body: JSON.stringify({
        ...ttForm,
        staffId: ttForm.staffId || null,
        sessionId: userState.currentSession.id,
        termId: userState.currentTerm.id,
      }),
    });
    if (res.ok) {
      setNotice('Timetable slot added.');
      await loadModeData();
    }
  }

  async function deleteTimetable(id: number) {
    await authFetch(`/api/timetable/${id}`, { method: 'DELETE' });
    await loadModeData();
  }

  async function addBook(e: FormEvent) {
    e.preventDefault();
    const res = await authFetch('/api/library/books', {
      method: 'POST',
      body: JSON.stringify({ ...bookForm, totalCopies: Number(bookForm.totalCopies) }),
    });
    if (res.ok) {
      setBookForm({ title: '', author: '', category: 'Textbook', totalCopies: 5, shelfLocation: '' });
      setNotice('Book added to library catalog.');
      await loadModeData();
    }
  }

  async function issueBook(e: FormEvent) {
    e.preventDefault();
    const res = await authFetch('/api/library/issue', {
      method: 'POST',
      body: JSON.stringify({
        bookId: Number(issueForm.bookId),
        studentId: Number(issueForm.studentId),
        dueDate: issueForm.dueDate,
      }),
    });
    const json = await res.json();
    if (!res.ok) setError(json.error || 'Issue failed.');
    else {
      setNotice('Book issued.');
      await loadModeData();
    }
  }

  async function returnBook(id: number) {
    await authFetch(`/api/library/return/${id}`, { method: 'POST' });
    await loadModeData();
  }

  async function addDiscipline(e: FormEvent) {
    e.preventDefault();
    const res = await authFetch('/api/discipline', {
      method: 'POST',
      body: JSON.stringify({ ...discForm, studentId: Number(discForm.studentId) }),
    });
    if (res.ok) {
      setDiscForm((p) => ({ ...p, description: '', actionTaken: '' }));
      setNotice('Discipline record saved.');
      await loadModeData();
    }
  }

  async function addInventory(e: FormEvent) {
    e.preventDefault();
    const res = await authFetch('/api/inventory', {
      method: 'POST',
      body: JSON.stringify({
        ...invForm,
        quantity: Number(invForm.quantity),
        unitValue: Number(invForm.unitValue),
      }),
    });
    if (res.ok) {
      setInvForm({ name: '', category: 'Furniture', quantity: 1, unit: 'pcs', condition: 'good', location: '', unitValue: 0 });
      setNotice('Inventory item recorded.');
      await loadModeData();
    }
  }

  async function postAnnouncement(e: FormEvent) {
    e.preventDefault();
    const res = await authFetch('/api/announcements', { method: 'POST', body: JSON.stringify(annForm) });
    if (res.ok) {
      setAnnForm({ title: '', content: '', category: 'Notice', audience: 'all' });
      setNotice('Announcement published.');
      await loadModeData();
    }
  }

  async function postEvent(e: FormEvent) {
    e.preventDefault();
    const res = await authFetch('/api/events', { method: 'POST', body: JSON.stringify(evForm) });
    if (res.ok) {
      setEvForm({ title: '', description: '', eventDate: new Date().toISOString().slice(0, 10), location: '', category: 'Academic' });
      setNotice('Event added to school calendar.');
      await loadModeData();
    }
  }

  function handleDocFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2_500_000) {
      setError('Document file must be under 2.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDocForm((p) => ({
          ...p,
          fileName: file.name,
          mimeType: file.type || 'application/octet-stream',
          sizeBytes: file.size,
          dataUrl: reader.result as string,
        }));
      }
    };
    reader.readAsDataURL(file);
  }

  async function uploadDocument(e: FormEvent) {
    e.preventDefault();
    if (!docForm.dataUrl) {
      setError('Please select a PDF or image file.');
      return;
    }
    const res = await authFetch('/api/documents', {
      method: 'POST',
      body: JSON.stringify(docForm),
    });
    const json = await res.json();
    if (!res.ok) setError(json.error || 'Upload failed.');
    else {
      setDocForm({ title: '', category: 'circular', fileName: '', mimeType: '', sizeBytes: 0, dataUrl: '', isPublic: true });
      setNotice('Document uploaded securely.');
      await loadModeData();
    }
  }

  async function downloadDocument(id: number, fallbackName: string) {
    const res = await authFetch(`/api/documents/${id}/download`);
    if (!res.ok) return;
    const { document: doc } = await res.json();
    if (!doc?.dataUrl) return;
    const a = document.createElement('a');
    a.href = doc.dataUrl;
    a.download = doc.fileName || fallbackName;
    a.click();
  }

  return (
    <div className="space-y-5">
      {notice && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-900">
          {error}
        </div>
      )}

      {/* Admissions Applications */}
      {mode === 'admissions' && (
        <div className="space-y-4">
          <h2 className="font-serif text-2xl font-semibold text-[#0B2347]">
            Admission Applications
          </h2>
          <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
            {applications.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No online admission applications submitted yet. Applications submitted on the public website appear here automatically.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2.5 px-4">Reference</th>
                      <th className="py-2.5 px-4">Applicant</th>
                      <th className="py-2.5 px-4">Target</th>
                      <th className="py-2.5 px-4">Guardian</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Enroll</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {applications.map((ap) => (
                      <tr key={ap.id}>
                        <td className="py-2.5 px-4 font-mono">{ap.applicationNumber}</td>
                        <td className="py-2.5 px-4 font-medium text-slate-900">
                          {ap.firstName} {ap.lastName}
                          <p className="text-[11px] font-normal text-slate-500">
                            {ap.gender} · {ap.lga}, {ap.stateOfOrigin}
                          </p>
                        </td>
                        <td className="py-2.5 px-4">{ap.targetLevel}</td>
                        <td className="py-2.5 px-4">
                          {ap.guardianName}
                          <p className="font-mono text-[11px] text-slate-500">{ap.guardianPhone}</p>
                        </td>
                        <td className="py-2.5 px-4 capitalize font-semibold">{ap.status}</td>
                        <td className="py-2.5 px-4 text-right">
                          {ap.status !== 'admitted' ? (
                            <div className="inline-flex items-center gap-2">
                              <select
                                value={admitClassMap[ap.id] || ''}
                                onChange={(e) =>
                                  setAdmitClassMap((p) => ({
                                    ...p,
                                    [ap.id]: Number(e.target.value),
                                  }))
                                }
                                className="px-2 py-1 border border-slate-300 rounded text-xs"
                              >
                                {classes.map((c) => (
                                  <option key={c.id} value={c.id}>{c.name}</option>
                                ))}
                              </select>
                              <button
                                onClick={() => admitApplicant(ap.id)}
                                className="px-3 py-1 bg-[#0B2347] text-white rounded text-xs font-semibold cursor-pointer"
                              >
                                Admit
                              </button>
                            </div>
                          ) : (
                            <span className="text-emerald-700 font-medium">Enrolled</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Timetable */}
      {mode === 'timetable' && (
        <div className="space-y-4">
          <h2 className="font-serif text-2xl font-semibold text-[#0B2347]">
            School Timetable
          </h2>
          {isAdmin && (
            <form onSubmit={addTimetable} className="bg-white border border-slate-200 rounded-md p-4 grid sm:grid-cols-3 lg:grid-cols-6 gap-2.5 items-end">
              <select value={ttForm.classId} onChange={(e) => setTtForm({ ...ttForm, classId: Number(e.target.value) })} className="px-2.5 py-2 text-xs border border-slate-300 rounded-md">
                {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <select value={ttForm.subjectId} onChange={(e) => setTtForm({ ...ttForm, subjectId: Number(e.target.value) })} className="px-2.5 py-2 text-xs border border-slate-300 rounded-md">
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <select value={ttForm.staffId} onChange={(e) => setTtForm({ ...ttForm, staffId: Number(e.target.value) })} className="px-2.5 py-2 text-xs border border-slate-300 rounded-md">
                <option value={0}>Any Teacher</option>
                {staff.map((m) => <option key={m.id} value={m.id}>{m.firstName} {m.lastName}</option>)}
              </select>
              <select value={ttForm.dayOfWeek} onChange={(e) => setTtForm({ ...ttForm, dayOfWeek: e.target.value })} className="px-2.5 py-2 text-xs border border-slate-300 rounded-md">
                {DAYS_OF_WEEK.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
              <div className="flex gap-1">
                <input type="time" value={ttForm.startTime} onChange={(e) => setTtForm({ ...ttForm, startTime: e.target.value })} className="w-1/2 px-1.5 py-2 text-xs border border-slate-300 rounded-md" />
                <input type="time" value={ttForm.endTime} onChange={(e) => setTtForm({ ...ttForm, endTime: e.target.value })} className="w-1/2 px-1.5 py-2 text-xs border border-slate-300 rounded-md" />
              </div>
              <button type="submit" className="px-3 py-2 text-xs font-semibold text-white bg-[#0B2347] rounded-md cursor-pointer">
                + Add Slot
              </button>
            </form>
          )}
          <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
            {timetableRows.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">No timetable slots scheduled yet.</div>
            ) : (
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2.5 px-4">Day</th>
                    <th className="py-2.5 px-4">Time</th>
                    <th className="py-2.5 px-4">Class</th>
                    <th className="py-2.5 px-4">Subject</th>
                    <th className="py-2.5 px-4">Teacher</th>
                    {isAdmin && <th className="py-2.5 px-4 text-right">Remove</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {timetableRows.map((t) => (
                    <tr key={t.id}>
                      <td className="py-2.5 px-4 font-semibold">{t.dayOfWeek}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums">{t.startTime}–{t.endTime}</td>
                      <td className="py-2.5 px-4">{t.className}</td>
                      <td className="py-2.5 px-4 font-medium text-[#0B2347]">{t.subjectName}</td>
                      <td className="py-2.5 px-4 text-slate-600">{t.staffName}</td>
                      {isAdmin && (
                        <td className="py-2.5 px-4 text-right">
                          <button onClick={() => deleteTimetable(t.id)} className="text-red-600 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Library */}
      {mode === 'library' && (
        <div className="space-y-5">
          <h2 className="font-serif text-2xl font-semibold text-[#0B2347]">Library Management</h2>
          {['super_admin', 'school_admin', 'principal', 'teacher'].includes(userState.role) && (
            <div className="grid lg:grid-cols-2 gap-4">
              <form onSubmit={addBook} className="bg-white border border-slate-200 rounded-md p-4 space-y-2.5">
                <p className="text-xs font-semibold text-[#0B2347]">Add Book to Catalog</p>
                <div className="grid grid-cols-2 gap-2">
                  <input required placeholder="Title" value={bookForm.title} onChange={(e) => setBookForm({ ...bookForm, title: e.target.value })} className="px-2.5 py-1.5 text-xs border border-slate-300 rounded" />
                  <input required placeholder="Author" value={bookForm.author} onChange={(e) => setBookForm({ ...bookForm, author: e.target.value })} className="px-2.5 py-1.5 text-xs border border-slate-300 rounded" />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input required placeholder="Category" value={bookForm.category} onChange={(e) => setBookForm({ ...bookForm, category: e.target.value })} className="px-2.5 py-1.5 text-xs border border-slate-300 rounded" />
                  <input type="number" min={1} value={bookForm.totalCopies} onChange={(e) => setBookForm({ ...bookForm, totalCopies: Number(e.target.value) })} className="px-2.5 py-1.5 text-xs border border-slate-300 rounded" />
                  <button type="submit" className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0B2347] rounded cursor-pointer">Add Book</button>
                </div>
              </form>
              <form onSubmit={issueBook} className="bg-white border border-slate-200 rounded-md p-4 space-y-2.5">
                <p className="text-xs font-semibold text-[#0B2347]">Issue Book to Student</p>
                <div className="grid grid-cols-2 gap-2">
                  <select value={issueForm.bookId} onChange={(e) => setIssueForm({ ...issueForm, bookId: Number(e.target.value) })} className="px-2.5 py-1.5 text-xs border border-slate-300 rounded">
                    {books.map((b) => <option key={b.id} value={b.id}>{b.title} ({b.availableCopies})</option>)}
                  </select>
                  <select value={issueForm.studentId} onChange={(e) => setIssueForm({ ...issueForm, studentId: Number(e.target.value) })} className="px-2.5 py-1.5 text-xs border border-slate-300 rounded">
                    {students.map((s) => <option key={s.id} value={s.id}>{s.firstName} {s.lastName}</option>)}
                  </select>
                </div>
                <div className="flex gap-2">
                  <input type="date" value={issueForm.dueDate} onChange={(e) => setIssueForm({ ...issueForm, dueDate: e.target.value })} className="px-2.5 py-1.5 text-xs border border-slate-300 rounded flex-1" />
                  <button type="submit" className="px-4 py-1.5 text-xs font-semibold text-white bg-[#9E7823] rounded cursor-pointer">Issue</button>
                </div>
              </form>
            </div>
          )}
          <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 text-xs font-semibold text-[#0B2347]">Catalog ({books.length} titles)</div>
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr><th className="py-2 px-4">Title</th><th className="py-2 px-4">Author</th><th className="py-2 px-4">Category</th><th className="py-2 px-4 text-right">Available</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {books.map((b) => (
                  <tr key={b.id}>
                    <td className="py-2 px-4 font-medium">{b.title}</td>
                    <td className="py-2 px-4 text-slate-600">{b.author}</td>
                    <td className="py-2 px-4 text-slate-600">{b.category}</td>
                    <td className="py-2 px-4 text-right font-mono tabular-nums">{b.availableCopies} / {b.totalCopies}</td>
                  </tr>
                ))}
                {books.length === 0 && <tr><td colSpan={4} className="p-6 text-center text-slate-500">No books cataloged yet.</td></tr>}
              </tbody>
            </table>
          </div>
          {txns.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-200 text-xs font-semibold text-[#0B2347]">Borrowing Transactions</div>
              <table className="w-full text-xs text-left">
                <tbody className="divide-y divide-slate-100">
                  {txns.map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-2 px-4 font-medium">{tx.bookTitle}</td>
                      <td className="py-2 px-4">{tx.studentName || tx.staffName}</td>
                      <td className="py-2 px-4 font-mono">Due {tx.dueDate}</td>
                      <td className="py-2 px-4 capitalize">{tx.status}</td>
                      <td className="py-2 px-4 text-right">
                        {tx.status === 'borrowed' && (
                          <button onClick={() => returnBook(tx.id)} className="text-[#0B2347] font-medium hover:underline cursor-pointer">Mark Returned</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Discipline */}
      {mode === 'discipline' && (
        <div className="space-y-4">
          <h2 className="font-serif text-2xl font-semibold text-[#0B2347]">Discipline Records</h2>
          <form onSubmit={addDiscipline} className="bg-white border border-slate-200 rounded-md p-4 grid sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <select required value={discForm.studentId} onChange={(e) => setDiscForm({ ...discForm, studentId: Number(e.target.value) })} className="px-2.5 py-2 text-xs border border-slate-300 rounded">
              {students.map((s) => <option key={s.id} value={s.id}>{s.firstName} {s.lastName}</option>)}
            </select>
            <input type="date" value={discForm.incidentDate} onChange={(e) => setDiscForm({ ...discForm, incidentDate: e.target.value })} className="px-2.5 py-2 text-xs border border-slate-300 rounded" />
            <select value={discForm.severity} onChange={(e) => setDiscForm({ ...discForm, severity: e.target.value })} className="px-2.5 py-2 text-xs border border-slate-300 rounded">
              <option value="minor">Minor</option>
              <option value="moderate">Moderate</option>
              <option value="major">Major</option>
            </select>
            <input required placeholder="Incident description" value={discForm.description} onChange={(e) => setDiscForm({ ...discForm, description: e.target.value })} className="px-2.5 py-2 text-xs border border-slate-300 rounded" />
            <button type="submit" className="px-3 py-2 text-xs font-semibold text-white bg-[#0B2347] rounded cursor-pointer">+ Log Record</button>
          </form>
          <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
            {disciplineRows.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">No disciplinary records logged.</div>
            ) : (
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr><th className="py-2.5 px-4">Date</th><th className="py-2.5 px-4">Student</th><th className="py-2.5 px-4">Severity</th><th className="py-2.5 px-4">Description</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {disciplineRows.map((d) => (
                    <tr key={d.id}>
                      <td className="py-2.5 px-4 font-mono">{d.incidentDate}</td>
                      <td className="py-2.5 px-4 font-medium">{d.studentName} ({d.className || '—'})</td>
                      <td className="py-2.5 px-4 capitalize font-semibold">{d.severity}</td>
                      <td className="py-2.5 px-4 text-slate-600">{d.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Inventory */}
      {mode === 'inventory' && (
        <div className="space-y-4">
          <h2 className="font-serif text-2xl font-semibold text-[#0B2347]">Inventory Management</h2>
          <form onSubmit={addInventory} className="bg-white border border-slate-200 rounded-md p-4 grid sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <input required placeholder="Asset Name" value={invForm.name} onChange={(e) => setInvForm({ ...invForm, name: e.target.value })} className="px-2.5 py-2 text-xs border border-slate-300 rounded" />
            <input required placeholder="Category" value={invForm.category} onChange={(e) => setInvForm({ ...invForm, category: e.target.value })} className="px-2.5 py-2 text-xs border border-slate-300 rounded" />
            <input required type="number" min={0} placeholder="Qty" value={invForm.quantity} onChange={(e) => setInvForm({ ...invForm, quantity: Number(e.target.value) })} className="px-2.5 py-2 text-xs border border-slate-300 rounded" />
            <input placeholder="Location" value={invForm.location} onChange={(e) => setInvForm({ ...invForm, location: e.target.value })} className="px-2.5 py-2 text-xs border border-slate-300 rounded" />
            <input type="number" min={0} placeholder="Unit Value (₦)" value={invForm.unitValue} onChange={(e) => setInvForm({ ...invForm, unitValue: Number(e.target.value) })} className="px-2.5 py-2 text-xs border border-slate-300 rounded" />
            <button type="submit" className="px-3 py-2 text-xs font-semibold text-white bg-[#0B2347] rounded cursor-pointer">+ Add Item</button>
          </form>
          <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
            {inventoryItems.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">No inventory assets recorded yet.</div>
            ) : (
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr><th className="py-2.5 px-4">Code</th><th className="py-2.5 px-4">Item</th><th className="py-2.5 px-4">Category</th><th className="py-2.5 px-4">Location</th><th className="py-2.5 px-4 text-right">Qty</th><th className="py-2.5 px-4 text-right">Unit Value</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {inventoryItems.map((it) => (
                    <tr key={it.id}>
                      <td className="py-2.5 px-4 font-mono">{it.itemCode}</td>
                      <td className="py-2.5 px-4 font-medium">{it.name}</td>
                      <td className="py-2.5 px-4">{it.category}</td>
                      <td className="py-2.5 px-4 text-slate-600">{it.location || '—'}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{it.quantity} {it.unit}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">{formatNaira(it.unitValue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Announcements & Events */}
      {mode === 'announcements' && (
        <div className="space-y-6">
          <h2 className="font-serif text-2xl font-semibold text-[#0B2347]">Announcements &amp; Events</h2>
          {canPostNotice && (
            <div className="grid lg:grid-cols-2 gap-4">
              <form onSubmit={postAnnouncement} className="bg-white border border-slate-200 rounded-md p-4 space-y-2.5">
                <p className="text-xs font-semibold text-[#0B2347]">Publish Announcement</p>
                <input required placeholder="Headline" value={annForm.title} onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })} className="w-full px-3 py-2 text-xs border border-slate-300 rounded" />
                <textarea required rows={3} placeholder="Announcement details..." value={annForm.content} onChange={(e) => setAnnForm({ ...annForm, content: e.target.value })} className="w-full px-3 py-2 text-xs border border-slate-300 rounded" />
                <div className="flex gap-2">
                  <select value={annForm.audience} onChange={(e) => setAnnForm({ ...annForm, audience: e.target.value })} className="px-2.5 py-1.5 text-xs border border-slate-300 rounded">
                    <option value="all">All Portals &amp; Public</option>
                    <option value="staff">Staff Only</option>
                    <option value="students">Students Only</option>
                    <option value="parents">Parents Only</option>
                  </select>
                  <button type="submit" className="px-4 py-1.5 text-xs font-semibold text-white bg-[#0B2347] rounded cursor-pointer">Publish</button>
                </div>
              </form>
              <form onSubmit={postEvent} className="bg-white border border-slate-200 rounded-md p-4 space-y-2.5">
                <p className="text-xs font-semibold text-[#0B2347]">Schedule School Event</p>
                <input required placeholder="Event Title" value={evForm.title} onChange={(e) => setEvForm({ ...evForm, title: e.target.value })} className="w-full px-3 py-2 text-xs border border-slate-300 rounded" />
                <div className="grid grid-cols-2 gap-2">
                  <input type="date" value={evForm.eventDate} onChange={(e) => setEvForm({ ...evForm, eventDate: e.target.value })} className="px-2.5 py-2 text-xs border border-slate-300 rounded" />
                  <input placeholder="Location" value={evForm.location} onChange={(e) => setEvForm({ ...evForm, location: e.target.value })} className="px-2.5 py-2 text-xs border border-slate-300 rounded" />
                </div>
                <button type="submit" className="px-4 py-1.5 text-xs font-semibold text-white bg-[#9E7823] rounded cursor-pointer">Add Event</button>
              </form>
            </div>
          )}
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-md p-4 divide-y divide-slate-100">
              <p className="text-xs font-semibold text-[#0B2347] pb-2">Announcements</p>
              {annList.map((a) => (
                <div key={a.id} className="py-3">
                  <p className="text-xs font-semibold text-slate-900">{a.title}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">{a.audience} · {formatDate(a.publishedAt)}</p>
                  <p className="text-xs text-slate-600 mt-1">{a.content}</p>
                </div>
              ))}
            </div>
            <div className="bg-white border border-slate-200 rounded-md p-4 divide-y divide-slate-100">
              <p className="text-xs font-semibold text-[#0B2347] pb-2">Calendar Events</p>
              {evList.map((ev) => (
                <div key={ev.id} className="py-3">
                  <p className="text-xs font-semibold text-slate-900">{ev.title}</p>
                  <p className="text-[11px] font-mono text-[#9E7823] mt-0.5">{formatDate(ev.eventDate)} · {ev.location || 'Campus'}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Documents */}
      {mode === 'documents' && (
        <div className="space-y-4">
          <h2 className="font-serif text-2xl font-semibold text-[#0B2347]">Document Management</h2>
          {isAdmin && (
            <form onSubmit={uploadDocument} className="bg-white border border-slate-200 rounded-md p-4 grid sm:grid-cols-4 gap-2.5 items-center">
              <input required placeholder="Document Title" value={docForm.title} onChange={(e) => setDocForm({ ...docForm, title: e.target.value })} className="px-2.5 py-2 text-xs border border-slate-300 rounded" />
              <select value={docForm.category} onChange={(e) => setDocForm({ ...docForm, category: e.target.value })} className="px-2.5 py-2 text-xs border border-slate-300 rounded">
                <option value="circular">Circular</option>
                <option value="policy">Policy</option>
                <option value="admission">Admission Form</option>
                <option value="student_record">Private Student Record</option>
              </select>
              <input required type="file" accept=".pdf,image/*" onChange={handleDocFile} className="text-xs" />
              <button type="submit" className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-[#0B2347] rounded cursor-pointer">
                <Plus className="w-3.5 h-3.5" /> Upload
              </button>
            </form>
          )}
          <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
            {docs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">No documents uploaded yet.</div>
            ) : (
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr><th className="py-2.5 px-4">Title</th><th className="py-2.5 px-4">Category</th><th className="py-2.5 px-4">Visibility</th><th className="py-2.5 px-4 text-right">Download</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {docs.map((d) => (
                    <tr key={d.id}>
                      <td className="py-2.5 px-4 font-medium">{d.title}</td>
                      <td className="py-2.5 px-4 capitalize text-slate-600">{d.category.replace('_', ' ')}</td>
                      <td className="py-2.5 px-4 text-slate-600">{d.isPublic ? 'Public' : 'Restricted'}</td>
                      <td className="py-2.5 px-4 text-right">
                        <button onClick={() => downloadDocument(d.id, d.fileName)} className="inline-flex items-center gap-1 text-[#0B2347] font-medium hover:underline cursor-pointer">
                          <Download className="w-3.5 h-3.5" /> Download
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
