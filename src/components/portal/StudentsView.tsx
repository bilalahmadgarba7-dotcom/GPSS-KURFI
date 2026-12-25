import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { IdCard, Plus, Printer, Search, UserPlus, X } from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import {
  KATSINA_LGAS,
  NIGERIAN_STATES,
  SCHOOL_ASSETS,
  formatDate,
} from '../../lib/constants.ts';
import type {
  AcademicSession,
  ClassItem,
  CurrentUserState,
  StudentItem,
} from '../../types.ts';

interface StudentDetailResponse {
  student: StudentItem;
  history: Array<{
    id: number;
    action: string;
    remarks: string | null;
    createdAt: string;
    sessionName: string;
    fromClassName: string | null;
    toClassName: string | null;
  }>;
  enrollments: Array<{
    id: number;
    sessionName: string;
    className: string;
    status: string;
    enrolledAt: string;
  }>;
  attendanceSummary: {
    present: number;
    absent: number;
    late: number;
    excused: number;
  };
}

export function StudentsView({
  userState,
  alumniOnly = false,
}: {
  userState: CurrentUserState;
  alumniOnly?: boolean;
}) {
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<StudentItem | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<StudentDetailResponse | null>(null);
  const [idCardStudent, setIdCardStudent] = useState<StudentItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const canEdit = ['super_admin', 'school_admin', 'principal', 'vice_principal'].includes(
    userState.role,
  );

  const [form, setForm] = useState({
    admissionNumber: '',
    firstName: '',
    middleName: '',
    lastName: '',
    gender: 'Male',
    dateOfBirth: '',
    passportUrl: '',
    stateOfOrigin: 'Katsina',
    lga: 'Kurfi',
    address: '',
    guardianName: '',
    guardianPhone: '',
    guardianEmail: '',
    guardianRelationship: 'Parent',
    emergencyContactName: '',
    emergencyContactPhone: '',
    admissionDate: new Date().toISOString().slice(0, 10),
    admissionSessionId: userState.currentSession?.id ?? 0,
    currentClassId: 0,
    email: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (alumniOnly) qs.set('status', 'graduated');
      if (classFilter) qs.set('classId', classFilter);
      if (search.trim()) qs.set('q', search.trim());

      const [stRes, clRes, seRes] = await Promise.all([
        authFetch(`/api/students?${qs.toString()}`),
        authFetch('/api/classes'),
        authFetch('/api/sessions'),
      ]);
      const stJson = await stRes.json();
      const clJson = await clRes.json();
      const seJson = await seRes.json();
      setStudents(stJson.students ?? []);
      setClasses(clJson.classes ?? []);
      setSessions(seJson.sessions ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load students.');
    } finally {
      setLoading(false);
    }
  }, [alumniOnly, classFilter, search]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openCreate() {
    setEditing(null);
    setError(null);
    setForm({
      admissionNumber: '',
      firstName: '',
      middleName: '',
      lastName: '',
      gender: 'Male',
      dateOfBirth: '',
      passportUrl: '',
      stateOfOrigin: 'Katsina',
      lga: 'Kurfi',
      address: '',
      guardianName: '',
      guardianPhone: '',
      guardianEmail: '',
      guardianRelationship: 'Parent',
      emergencyContactName: '',
      emergencyContactPhone: '',
      admissionDate: new Date().toISOString().slice(0, 10),
      admissionSessionId: userState.currentSession?.id ?? sessions[0]?.id ?? 0,
      currentClassId: classes[0]?.id ?? 0,
      email: '',
    });
    setShowForm(true);
  }

  function openEdit(s: StudentItem) {
    setEditing(s);
    setError(null);
    setForm({
      admissionNumber: s.admissionNumber,
      firstName: s.firstName,
      middleName: s.middleName || '',
      lastName: s.lastName,
      gender: s.gender,
      dateOfBirth: s.dateOfBirth,
      passportUrl: s.passportUrl || '',
      stateOfOrigin: s.stateOfOrigin,
      lga: s.lga,
      address: s.address,
      guardianName: s.guardianName,
      guardianPhone: s.guardianPhone,
      guardianEmail: s.guardianEmail || '',
      guardianRelationship: s.guardianRelationship,
      emergencyContactName: s.emergencyContactName,
      emergencyContactPhone: s.emergencyContactPhone,
      admissionDate: s.admissionDate,
      admissionSessionId: s.admissionSessionId,
      currentClassId: s.currentClassId ?? classes[0]?.id ?? 0,
      email: s.email || '',
    });
    setShowForm(true);
  }

  function handlePassportUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_000_000) {
      setError('Passport image must be smaller than 1 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((prev) => ({ ...prev, passportUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        ...form,
        admissionNumber: form.admissionNumber.trim() || undefined,
        admissionSessionId: Number(form.admissionSessionId),
        currentClassId: Number(form.currentClassId),
      };
      const res = await authFetch(
        editing ? `/api/students/${editing.id}` : '/api/students',
        {
          method: editing ? 'PUT' : 'POST',
          body: JSON.stringify(payload),
        },
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Failed to save student record.');
      } else {
        setShowForm(false);
        await loadData();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  }

  async function openDetail(id: number) {
    try {
      const res = await authFetch(`/api/students/${id}`);
      if (!res.ok) return;
      const json: StudentDetailResponse = await res.json();
      setSelectedDetail(json);
    } catch {
      // handled silently
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-semibold text-[#0B2347]">
            {alumniOnly ? 'Alumni Registry' : 'Student Records'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {alumniOnly
              ? 'Graduated students with preserved academic histories'
              : 'Comprehensive registration, profiles, academic history, and ID cards'}
          </p>
        </div>

        {canEdit && !alumniOnly && (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0B2347] rounded-md hover:bg-[#123363] cursor-pointer whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            Register Student
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-md p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by admission number, name, or guardian phone..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0B2347]"
          />
        </div>
        {!alumniOnly && (
          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
          >
            <option value="">All Classes</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-900">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading records...</div>
        ) : students.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-800">
              {alumniOnly ? 'No graduated alumni yet' : 'No student records found'}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {alumniOnly
                ? 'Students promoted from SS 3 to Graduation appear automatically here.'
                : 'Register your first student to begin tracking attendance, results, and fees.'}
            </p>
            {canEdit && !alumniOnly && (
              <button
                onClick={openCreate}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B2347] rounded-md cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Register First Student
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="py-3 px-4 font-medium">Student</th>
                  <th className="py-3 px-4 font-medium">Admission No.</th>
                  <th className="py-3 px-4 font-medium">Class / Status</th>
                  <th className="py-3 px-4 font-medium">Origin</th>
                  <th className="py-3 px-4 font-medium">Guardian</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        {s.passportUrl ? (
                          <img
                            src={s.passportUrl}
                            alt={s.firstName}
                            className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-[#0B2347] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                            {s.firstName[0]}
                            {s.lastName[0]}
                          </div>
                        )}
                        <div>
                          <p className="font-medium text-slate-900">
                            {s.lastName}, {s.firstName} {s.middleName || ''}
                          </p>
                          <p className="text-xs text-slate-500">
                            {s.gender} · DOB {formatDate(s.dateOfBirth)}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#0B2347] tabular-nums">
                      {s.admissionNumber}
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-xs font-medium text-slate-800">
                        {alumniOnly
                          ? `Class of ${s.graduationYear || '—'}`
                          : s.className || 'Unassigned'}
                      </p>
                      <p className="text-[11px] text-slate-500 capitalize">{s.status}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {s.lga}, {s.stateOfOrigin}
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-xs text-slate-800">{s.guardianName}</p>
                      <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                        {s.guardianPhone}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                      <button
                        onClick={() => openDetail(s.id)}
                        className="text-xs font-medium text-[#0B2347] hover:underline cursor-pointer"
                      >
                        History
                      </button>
                      <button
                        onClick={() => setIdCardStudent(s)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#9E7823] hover:underline cursor-pointer"
                      >
                        <IdCard className="w-3.5 h-3.5" /> ID Card
                      </button>
                      {canEdit && (
                        <button
                          onClick={() => openEdit(s)}
                          className="text-xs font-medium text-slate-600 hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Registration / Edit Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-3xl max-h-[92vh] overflow-y-auto">
            <div className="sticky top-0 bg-white px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-serif text-xl font-semibold text-[#0B2347]">
                {editing ? 'Edit Student Record' : 'Comprehensive Student Registration'}
              </h3>
              <button
                onClick={() => setShowForm(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Admission Number (auto if blank)
                  </label>
                  <input
                    value={form.admissionNumber}
                    onChange={(e) => setForm({ ...form, admissionNumber: e.target.value })}
                    placeholder="GPSS/2025/0001"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Admission Date *
                  </label>
                  <input
                    required
                    type="date"
                    value={form.admissionDate}
                    onChange={(e) => setForm({ ...form, admissionDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Passport Photograph (max 1MB)
                  </label>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePassportUpload}
                    className="w-full text-xs text-slate-600 py-1.5"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">First Name *</label>
                  <input
                    required
                    value={form.firstName}
                    onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Middle Name</label>
                  <input
                    value={form.middleName}
                    onChange={(e) => setForm({ ...form, middleName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Last Name *</label>
                  <input
                    required
                    value={form.lastName}
                    onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Gender *</label>
                  <select
                    value={form.gender}
                    onChange={(e) => setForm({ ...form, gender: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Date of Birth *</label>
                  <input
                    required
                    type="date"
                    value={form.dateOfBirth}
                    onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Academic Session *</label>
                  <select
                    required
                    value={form.admissionSessionId}
                    onChange={(e) =>
                      setForm({ ...form, admissionSessionId: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  >
                    {sessions.map((se) => (
                      <option key={se.id} value={se.id}>
                        {se.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Current Class *</label>
                  <select
                    required
                    value={form.currentClassId}
                    onChange={(e) => setForm({ ...form, currentClassId: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">State of Origin *</label>
                  <select
                    value={form.stateOfOrigin}
                    onChange={(e) => setForm({ ...form, stateOfOrigin: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  >
                    {NIGERIAN_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">LGA *</label>
                  {form.stateOfOrigin === 'Katsina' ? (
                    <select
                      value={form.lga}
                      onChange={(e) => setForm({ ...form, lga: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                    >
                      {KATSINA_LGAS.map((l) => (
                        <option key={l} value={l}>
                          {l}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      required
                      value={form.lga}
                      onChange={(e) => setForm({ ...form, lga: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                    />
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Student Email (portal login)</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="Optional"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Residential Address *</label>
                <input
                  required
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Parent / Guardian Name *</label>
                  <input
                    required
                    value={form.guardianName}
                    onChange={(e) => setForm({ ...form, guardianName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Guardian Phone *</label>
                  <input
                    required
                    value={form.guardianPhone}
                    onChange={(e) => setForm({ ...form, guardianPhone: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Relationship *</label>
                  <input
                    required
                    value={form.guardianRelationship}
                    onChange={(e) => setForm({ ...form, guardianRelationship: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Emergency Contact Name *</label>
                  <input
                    required
                    value={form.emergencyContactName}
                    onChange={(e) => setForm({ ...form, emergencyContactName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Emergency Contact Phone *</label>
                  <input
                    required
                    value={form.emergencyContactPhone}
                    onChange={(e) => setForm({ ...form, emergencyContactPhone: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-slate-200 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 text-sm font-medium border border-slate-300 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold text-white bg-[#0B2347] rounded-md hover:bg-[#123363] disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : editing ? 'Update Student' : 'Register Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Academic History Detail Modal */}
      {selectedDetail && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <h3 className="font-serif text-xl font-semibold text-[#0B2347]">
                  {selectedDetail.student.firstName} {selectedDetail.student.lastName}
                </h3>
                <p className="text-xs font-mono text-slate-500 mt-0.5 tabular-nums">
                  {selectedDetail.student.admissionNumber} ·{' '}
                  {selectedDetail.student.className || 'Alumni'} ·{' '}
                  {selectedDetail.student.status}
                </p>
              </div>
              <button
                onClick={() => setSelectedDetail(null)}
                className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-3 text-center">
              <div className="p-3 bg-slate-50 rounded border border-slate-200">
                <p className="text-[11px] text-slate-500">Present</p>
                <p className="font-mono text-lg font-semibold text-emerald-700 tabular-nums">
                  {selectedDetail.attendanceSummary.present}
                </p>
              </div>
              <div className="p-3 bg-slate-50 rounded border border-slate-200">
                <p className="text-[11px] text-slate-500">Absent</p>
                <p className="font-mono text-lg font-semibold text-red-700 tabular-nums">
                  {selectedDetail.attendanceSummary.absent}
                </p>
              </div>
              <div className="p-3 bg-slate-50 rounded border border-slate-200">
                <p className="text-[11px] text-slate-500">Late</p>
                <p className="font-mono text-lg font-semibold text-amber-700 tabular-nums">
                  {selectedDetail.attendanceSummary.late}
                </p>
              </div>
              <div className="p-3 bg-slate-50 rounded border border-slate-200">
                <p className="text-[11px] text-slate-500">Excused</p>
                <p className="font-mono text-lg font-semibold text-slate-700 tabular-nums">
                  {selectedDetail.attendanceSummary.excused}
                </p>
              </div>
            </div>

            <div>
              <h4 className="text-sm font-semibold text-[#0B2347] mb-2">
                Immutable Academic History
              </h4>
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                {selectedDetail.history.map((h) => (
                  <div key={h.id} className="p-3 text-xs flex items-start justify-between gap-4">
                    <div>
                      <p className="font-semibold text-slate-900 capitalize">
                        {h.action} · {h.sessionName}
                      </p>
                      <p className="text-slate-600 mt-0.5">
                        {h.fromClassName ? `${h.fromClassName} → ` : ''}
                        {h.toClassName || (h.action === 'graduated' ? 'Graduated' : '—')}
                      </p>
                      {h.remarks && <p className="text-slate-500 mt-0.5">{h.remarks}</p>}
                    </div>
                    <span className="font-mono text-[11px] text-slate-400 whitespace-nowrap">
                      {formatDate(h.createdAt)}
                    </span>
                  </div>
                ))}
                {selectedDetail.history.length === 0 && (
                  <p className="p-4 text-xs text-slate-500">No history events yet.</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Printable Student ID Card Modal */}
      {idCardStudent && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg p-6 w-full max-w-md space-y-4">
            <div className="flex items-center justify-between no-print">
              <h3 className="text-sm font-semibold text-[#0B2347]">Student ID Card</h3>
              <button
                onClick={() => setIdCardStudent(null)}
                className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="print-card border-2 border-[#0B2347] rounded-lg overflow-hidden bg-white">
              <div className="bg-[#0B2347] text-white px-4 py-3 flex items-center gap-3">
                <img
                  src={userState.settings?.logoUrl || SCHOOL_ASSETS.crest}
                  alt="School crest"
                  className="w-10 h-10 rounded-full bg-white object-cover border border-[#CFA847]"
                />
                <div className="leading-tight">
                  <p className="font-serif text-xs font-semibold text-[#CFA847]">
                    GOVERNMENT PILOT SECONDARY SCHOOL
                  </p>
                  <p className="text-[10px] text-slate-200">
                    Kurfi, Katsina State, Nigeria
                  </p>
                </div>
              </div>
              <div className="p-4 flex items-center gap-4">
                {idCardStudent.passportUrl ? (
                  <img
                    src={idCardStudent.passportUrl}
                    alt={idCardStudent.firstName}
                    className="w-20 h-24 object-cover rounded border border-slate-300 shrink-0"
                  />
                ) : (
                  <div className="w-20 h-24 rounded bg-slate-100 border border-slate-300 flex items-center justify-center font-serif text-2xl font-bold text-[#0B2347] shrink-0">
                    {idCardStudent.firstName[0]}
                    {idCardStudent.lastName[0]}
                  </div>
                )}
                <div className="text-xs space-y-1.5 min-w-0">
                  <p className="text-sm font-bold text-[#0B2347] truncate">
                    {idCardStudent.firstName} {idCardStudent.middleName || ''}{' '}
                    {idCardStudent.lastName}
                  </p>
                  <p>
                    <span className="text-slate-500">Adm No:</span>{' '}
                    <span className="font-mono font-semibold">
                      {idCardStudent.admissionNumber}
                    </span>
                  </p>
                  <p>
                    <span className="text-slate-500">Class:</span>{' '}
                    <span className="font-semibold">
                      {idCardStudent.className || 'Alumni'}
                    </span>
                  </p>
                  <p>
                    <span className="text-slate-500">Gender:</span> {idCardStudent.gender}
                  </p>
                  <p>
                    <span className="text-slate-500">Emergency:</span>{' '}
                    <span className="font-mono">
                      {idCardStudent.emergencyContactPhone}
                    </span>
                  </p>
                </div>
              </div>
              <div className="bg-[#F8F1DE] border-t border-[#CFA847]/40 px-4 py-1.5 text-[10px] text-[#0B2347] flex justify-between">
                <span>Student Identity Card</span>
                <span>{userState.currentSession?.name || '2025/2026'}</span>
              </div>
            </div>

            <div className="flex justify-end gap-2 no-print">
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B2347] rounded-md cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print / Save PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
