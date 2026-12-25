import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { IdCard, Plus, Printer, Trash2, X } from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import { DEPARTMENTS, SCHOOL_ASSETS } from '../../lib/constants.ts';
import type {
  ClassItem,
  CurrentUserState,
  StaffItem,
  SubjectItem,
} from '../../types.ts';

interface AssignmentRow {
  id: number;
  staffId: number;
  staffName: string;
  staffNumber: string;
  classId: number;
  className: string;
  subjectId: number;
  subjectName: string;
  subjectCode: string;
  isFormTeacher: boolean;
}

export function StaffView({ userState }: { userState: CurrentUserState }) {
  const [staff, setStaff] = useState<StaffItem[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [assignments, setAssignments] = useState<AssignmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showStaffForm, setShowStaffForm] = useState(false);
  const [showAssignForm, setShowAssignForm] = useState(false);
  const [idCardStaff, setIdCardStaff] = useState<StaffItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isAdmin = ['super_admin', 'school_admin', 'principal'].includes(userState.role);
  const canAssign = ['super_admin', 'school_admin', 'principal', 'vice_principal'].includes(
    userState.role,
  );

  const [form, setForm] = useState({
    staffNumber: '',
    firstName: '',
    middleName: '',
    lastName: '',
    gender: 'Male',
    phone: '',
    email: '',
    qualification: 'B.Ed',
    department: DEPARTMENTS[0] as string,
    designation: 'Classroom Teacher',
    employmentDate: new Date().toISOString().slice(0, 10),
    passportUrl: '',
  });

  const [assignForm, setAssignForm] = useState({
    staffId: 0,
    classId: 0,
    subjectId: 0,
    isFormTeacher: false,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, cRes, subRes, aRes] = await Promise.all([
        authFetch('/api/staff'),
        authFetch('/api/classes'),
        authFetch('/api/subjects'),
        authFetch('/api/assignments'),
      ]);
      const sJson = await sRes.json();
      const cJson = await cRes.json();
      const subJson = await subRes.json();
      const aJson = await aRes.json();
      setStaff(sJson.staff ?? []);
      setClasses(cJson.classes ?? []);
      setSubjects(subJson.subjects ?? []);
      setAssignments(aJson.assignments ?? []);
    } catch {
      setError('Failed to load staff records.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function handlePassport(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || file.size > 1_000_000) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setForm((p) => ({ ...p, passportUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSaveStaff(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await authFetch('/api/staff', {
      method: 'POST',
      body: JSON.stringify({
        ...form,
        staffNumber: form.staffNumber.trim() || undefined,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || 'Could not register staff member.');
    } else {
      setShowStaffForm(false);
      await loadData();
    }
  }

  async function handleAssign(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const sessionId = userState.currentSession?.id;
    if (!sessionId) {
      setError('No active academic session configured.');
      return;
    }
    const res = await authFetch('/api/assignments', {
      method: 'POST',
      body: JSON.stringify({ ...assignForm, sessionId }),
    });
    const json = await res.json();
    if (!res.ok) {
      setError(json.error || 'Could not save assignment.');
    } else {
      setShowAssignForm(false);
      await loadData();
    }
  }

  async function removeAssignment(id: number) {
    await authFetch(`/api/assignments/${id}`, { method: 'DELETE' });
    await loadData();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl font-semibold text-[#0B2347]">
            Staff &amp; Subject Assignments
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Register faculty, issue Staff ID cards, and assign classes and subjects
          </p>
        </div>

        <div className="flex gap-2">
          {canAssign && (
            <button
              onClick={() => {
                setAssignForm({
                  staffId: staff[0]?.id ?? 0,
                  classId: classes[0]?.id ?? 0,
                  subjectId: subjects[0]?.id ?? 0,
                  isFormTeacher: false,
                });
                setShowAssignForm(true);
              }}
              className="px-3.5 py-2 text-xs font-medium text-[#0B2347] bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              Assign Subject
            </button>
          )}
          {isAdmin && (
            <button
              onClick={() => setShowStaffForm(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B2347] rounded-md hover:bg-[#123363] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" /> Register Staff
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-900">
          {error}
        </div>
      )}

      {/* Staff Directory */}
      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 text-xs font-semibold text-[#0B2347]">
          Staff Registry ({staff.length})
        </div>
        {loading ? (
          <div className="p-6 text-xs text-slate-500">Loading staff...</div>
        ) : staff.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No staff members registered yet. Register teaching and administrative staff to
            enable teacher portals and subject assignments.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Staff Member</th>
                  <th className="py-2.5 px-4 font-medium">Staff ID</th>
                  <th className="py-2.5 px-4 font-medium">Department</th>
                  <th className="py-2.5 px-4 font-medium">Qualification</th>
                  <th className="py-2.5 px-4 font-medium">Contact</th>
                  <th className="py-2.5 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {staff.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-medium text-slate-900">
                      {m.firstName} {m.lastName}
                      <p className="text-xs font-normal text-slate-500">{m.designation}</p>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-[#0B2347] tabular-nums">
                      {m.staffNumber}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">{m.department}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">{m.qualification}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      <p>{m.email}</p>
                      <p className="font-mono text-[11px]">{m.phone}</p>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        onClick={() => setIdCardStaff(m)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#9E7823] hover:underline cursor-pointer"
                      >
                        <IdCard className="w-3.5 h-3.5" /> ID Card
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Teacher Class/Subject Assignments */}
      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 text-xs font-semibold text-[#0B2347]">
          Active Class &amp; Subject Assignments ({assignments.length})
        </div>
        {assignments.length === 0 ? (
          <div className="p-6 text-xs text-slate-500">
            No subject assignments recorded for the current session.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Teacher</th>
                  <th className="py-2.5 px-4 font-medium">Class</th>
                  <th className="py-2.5 px-4 font-medium">Subject</th>
                  <th className="py-2.5 px-4 font-medium">Role</th>
                  {canAssign && <th className="py-2.5 px-4 font-medium text-right">Remove</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {assignments.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-medium text-slate-900">
                      {a.staffName}
                      <span className="ml-2 text-xs font-mono text-slate-400">
                        {a.staffNumber}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-700">{a.className}</td>
                    <td className="py-2.5 px-4 text-xs text-slate-700">
                      {a.subjectName} ({a.subjectCode})
                    </td>
                    <td className="py-2.5 px-4 text-xs text-slate-500">
                      {a.isFormTeacher ? 'Form Teacher' : 'Subject Teacher'}
                    </td>
                    {canAssign && (
                      <td className="py-2.5 px-4 text-right">
                        <button
                          onClick={() => removeAssignment(a.id)}
                          className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                          aria-label="Remove assignment"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Staff Registration Modal */}
      {showStaffForm && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-serif text-xl font-semibold text-[#0B2347]">
                Register Staff Member
              </h3>
              <button onClick={() => setShowStaffForm(false)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleSaveStaff} className="p-6 space-y-3">
              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">First Name *</label>
                  <input required value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Middle Name</label>
                  <input value={form.middleName} onChange={(e) => setForm({ ...form, middleName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Last Name *</label>
                  <input required value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Gender *</label>
                  <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md">
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Email (for auto-login link) *</label>
                  <input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Phone *</label>
                  <input required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Department *</label>
                  <select value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md">
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                    <option value="Administration">Administration</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Designation *</label>
                  <input required value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Qualification *</label>
                  <input required value={form.qualification} onChange={(e) => setForm({ ...form, qualification: e.target.value })} placeholder="B.Sc / B.Ed / NCE" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Employment Date *</label>
                  <input required type="date" value={form.employmentDate} onChange={(e) => setForm({ ...form, employmentDate: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Passport Photo (optional)</label>
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePassport} className="w-full text-xs py-1.5" />
                </div>
              </div>
              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button type="button" onClick={() => setShowStaffForm(false)} className="px-4 py-2 text-sm border border-slate-300 rounded-md cursor-pointer">Cancel</button>
                <button type="submit" className="px-5 py-2 text-sm font-semibold text-white bg-[#0B2347] rounded-md cursor-pointer">Save Staff</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Teacher Modal */}
      {showAssignForm && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-semibold text-[#0B2347]">
                Assign Class &amp; Subject
              </h3>
              <button onClick={() => setShowAssignForm(false)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleAssign} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Staff Member</label>
                <select required value={assignForm.staffId} onChange={(e) => setAssignForm({ ...assignForm, staffId: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md">
                  {staff.map((m) => (
                    <option key={m.id} value={m.id}>{m.firstName} {m.lastName} ({m.staffNumber})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Class</label>
                <select required value={assignForm.classId} onChange={(e) => setAssignForm({ ...assignForm, classId: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md">
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Subject</label>
                <select required value={assignForm.subjectId} onChange={(e) => setAssignForm({ ...assignForm, subjectId: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md">
                  {subjects.map((sub) => (
                    <option key={sub.id} value={sub.id}>{sub.name} ({sub.code})</option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700 pt-1">
                <input
                  type="checkbox"
                  checked={assignForm.isFormTeacher}
                  onChange={(e) => setAssignForm({ ...assignForm, isFormTeacher: e.target.checked })}
                  className="accent-[#0B2347]"
                />
                Assign as Form Teacher for this class
              </label>
              <div className="pt-3 border-t border-slate-200 flex justify-end gap-2">
                <button type="button" onClick={() => setShowAssignForm(false)} className="px-4 py-2 text-xs border border-slate-300 rounded-md cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#0B2347] rounded-md cursor-pointer">Save Assignment</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Staff ID Card */}
      {idCardStaff && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg p-6 w-full max-w-md space-y-4">
            <div className="flex items-center justify-between no-print">
              <h3 className="text-sm font-semibold text-[#0B2347]">Staff ID Card</h3>
              <button onClick={() => setIdCardStaff(null)} className="cursor-pointer">
                <X className="w-5 h-5 text-slate-500" />
              </button>
            </div>
            <div className="print-card border-2 border-[#0B2347] rounded-lg overflow-hidden bg-white">
              <div className="bg-[#0B2347] text-white px-4 py-3 flex items-center gap-3">
                <img src={userState.settings?.logoUrl || SCHOOL_ASSETS.crest} alt="Crest" className="w-10 h-10 rounded-full bg-white object-cover border border-[#CFA847]" />
                <div className="leading-tight">
                  <p className="font-serif text-xs font-semibold text-[#CFA847]">GOVERNMENT PILOT SECONDARY SCHOOL</p>
                  <p className="text-[10px] text-slate-200">Kurfi, Katsina State · Official Staff</p>
                </div>
              </div>
              <div className="p-4 flex items-center gap-4">
                {idCardStaff.passportUrl ? (
                  <img src={idCardStaff.passportUrl} alt={idCardStaff.firstName} className="w-20 h-24 object-cover rounded border border-slate-300 shrink-0" />
                ) : (
                  <div className="w-20 h-24 rounded bg-slate-100 border border-slate-300 flex items-center justify-center font-serif text-2xl font-bold text-[#0B2347] shrink-0">
                    {idCardStaff.firstName[0]}{idCardStaff.lastName[0]}
                  </div>
                )}
                <div className="text-xs space-y-1.5 min-w-0">
                  <p className="text-sm font-bold text-[#0B2347] truncate">{idCardStaff.firstName} {idCardStaff.lastName}</p>
                  <p><span className="text-slate-500">Staff ID:</span> <span className="font-mono font-semibold">{idCardStaff.staffNumber}</span></p>
                  <p><span className="text-slate-500">Role:</span> {idCardStaff.designation}</p>
                  <p><span className="text-slate-500">Dept:</span> {idCardStaff.department}</p>
                  <p><span className="text-slate-500">Phone:</span> <span className="font-mono">{idCardStaff.phone}</span></p>
                </div>
              </div>
              <div className="bg-[#F8F1DE] border-t border-[#CFA847]/40 px-4 py-1.5 text-[10px] text-[#0B2347] flex justify-between">
                <span>Authorized Staff Identity</span>
                <span>{idCardStaff.qualification}</span>
              </div>
            </div>
            <div className="flex justify-end no-print">
              <button onClick={() => window.print()} className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B2347] rounded-md cursor-pointer">
                <Printer className="w-3.5 h-3.5" /> Print / Save PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
