import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import { CLASS_LEVELS, DEPARTMENTS, ROLE_LABELS } from '../../lib/constants.ts';
import type {
  AcademicSession,
  AcademicTerm,
  ClassItem,
  CurrentUserState,
  SchoolSettings,
  SubjectItem,
  UserRole,
} from '../../types.ts';

interface UserRow {
  id: number;
  email: string;
  fullName: string;
  isActive: boolean;
  role: UserRole | null;
}

export function AdminSettingsView({
  userState,
  onRefreshProfile,
}: {
  userState: CurrentUserState;
  onRefreshProfile: () => Promise<void>;
}) {
  const [tab, setTab] = useState<'school' | 'sessions' | 'academics' | 'roles' | 'audit'>('school');
  const [settings, setSettings] = useState<SchoolSettings | null>(userState.settings);
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [terms, setTerms] = useState<AcademicTerm[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [users, setUsers] = useState<UserRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<
    Array<{ id: number; actorEmail: string; actorRole: string; action: string; entityType: string; createdAt: string }>
  >([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [newSession, setNewSession] = useState({
    name: '',
    startDate: '',
    endDate: '',
    setCurrent: false,
  });
  const [newClass, setNewClass] = useState({ name: '', level: 'JSS 1', stream: 'C', capacity: 45 });
  const [newSubject, setNewSubject] = useState({
    code: '',
    name: '',
    department: DEPARTMENTS[0] as string,
    section: 'Both',
    isCore: true,
  });

  const loadAll = useCallback(async () => {
    try {
      const [seRes, cRes, subRes, uRes, aRes] = await Promise.all([
        authFetch('/api/sessions'),
        authFetch('/api/classes'),
        authFetch('/api/subjects'),
        ['super_admin', 'school_admin'].includes(userState.role)
          ? authFetch('/api/users')
          : Promise.resolve(null),
        authFetch('/api/audit-logs'),
      ]);
      const seJson = await seRes.json();
      setSessions(seJson.sessions ?? []);
      setTerms(seJson.terms ?? []);
      setClasses((await cRes.json()).classes ?? []);
      setSubjects((await subRes.json()).subjects ?? []);
      if (uRes) setUsers((await uRes.json()).users ?? []);
      if (aRes.ok) setAuditLogs((await aRes.json()).logs ?? []);
    } catch {
      setError('Failed to load administration data.');
    }
  }, [userState.role]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function saveSchoolSettings(e: FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setNotice(null);
    setError(null);
    const res = await authFetch('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    });
    const json = await res.json();
    if (!res.ok) setError(json.error || 'Failed to update settings.');
    else {
      setNotice('School settings and grading scale updated.');
      await onRefreshProfile();
    }
  }

  async function createSession(e: FormEvent) {
    e.preventDefault();
    setNotice(null);
    const res = await authFetch('/api/sessions', {
      method: 'POST',
      body: JSON.stringify(newSession),
    });
    if (res.ok) {
      setNewSession({ name: '', startDate: '', endDate: '', setCurrent: false });
      setNotice('Academic session and 3 terms created.');
      await loadAll();
      await onRefreshProfile();
    }
  }

  async function activateTerm(termId: number) {
    const res = await authFetch(`/api/terms/${termId}/activate`, { method: 'POST' });
    if (res.ok) {
      setNotice('Active academic session and term switched.');
      await loadAll();
      await onRefreshProfile();
    }
  }

  async function addClass(e: FormEvent) {
    e.preventDefault();
    const res = await authFetch('/api/classes', {
      method: 'POST',
      body: JSON.stringify({ ...newClass, capacity: Number(newClass.capacity) }),
    });
    if (res.ok) {
      setNewClass({ name: '', level: 'JSS 1', stream: 'C', capacity: 45 });
      setNotice('Class created.');
      await loadAll();
    }
  }

  async function addSubject(e: FormEvent) {
    e.preventDefault();
    const res = await authFetch('/api/subjects', {
      method: 'POST',
      body: JSON.stringify(newSubject),
    });
    if (res.ok) {
      setNewSubject({ code: '', name: '', department: DEPARTMENTS[0], section: 'Both', isCore: true });
      setNotice('Subject created and mapped to classes.');
      await loadAll();
    }
  }

  async function updateUserRole(profileId: number, role: UserRole) {
    const res = await authFetch(`/api/users/${profileId}/role`, {
      method: 'PUT',
      body: JSON.stringify({ role }),
    });
    const json = await res.json();
    if (!res.ok) setError(json.error || 'Role update denied.');
    else {
      setNotice('User role updated.');
      await loadAll();
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="font-serif text-2xl font-semibold text-[#0B2347]">
          School Settings, Roles &amp; Audit Logs
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Configure grading scales, sessions, terms, classes, subjects, and access control
        </p>
      </div>

      <div className="flex flex-wrap gap-1 p-1 bg-slate-200/70 rounded-md w-fit">
        {(
          [
            ['school', 'School Profile'],
            ['sessions', 'Sessions & Terms'],
            ['academics', 'Classes & Subjects'],
            ['roles', 'Users & Roles'],
            ['audit', 'Audit Logs'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
              tab === id ? 'bg-[#0B2347] text-white' : 'text-slate-700'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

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

      {tab === 'school' && settings && (
        <form onSubmit={saveSchoolSettings} className="bg-white border border-slate-200 rounded-md p-6 space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">School Name</label>
              <input value={settings.schoolName} onChange={(e) => setSettings({ ...settings, schoolName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Principal&apos;s Name</label>
              <input value={settings.principalName} onChange={(e) => setSettings({ ...settings, principalName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Motto</label>
              <input value={settings.motto} onChange={(e) => setSettings({ ...settings, motto: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Official Phone</label>
              <input value={settings.phone} onChange={(e) => setSettings({ ...settings, phone: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Official Email</label>
              <input value={settings.email} onChange={(e) => setSettings({ ...settings, email: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">CA Weight (%)</label>
                <input type="number" value={settings.caWeight} onChange={(e) => setSettings({ ...settings, caWeight: Number(e.target.value) })} className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Exam Weight (%)</label>
                <input type="number" value={settings.examWeight} onChange={(e) => setSettings({ ...settings, examWeight: Number(e.target.value) })} className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md" />
              </div>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
            <input value={settings.address} onChange={(e) => setSettings({ ...settings, address: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
          </div>
          <button type="submit" className="px-5 py-2 text-sm font-semibold text-white bg-[#0B2347] rounded-md cursor-pointer">
            Save School Settings
          </button>
        </form>
      )}

      {tab === 'sessions' && (
        <div className="space-y-4">
          <form onSubmit={createSession} className="bg-white border border-slate-200 rounded-md p-4 grid sm:grid-cols-4 gap-3 items-end">
            <input required placeholder="e.g. 2026/2027" value={newSession.name} onChange={(e) => setNewSession({ ...newSession, name: e.target.value })} className="px-3 py-2 text-xs border border-slate-300 rounded" />
            <input required type="date" value={newSession.startDate} onChange={(e) => setNewSession({ ...newSession, startDate: e.target.value })} className="px-3 py-2 text-xs border border-slate-300 rounded" />
            <input required type="date" value={newSession.endDate} onChange={(e) => setNewSession({ ...newSession, endDate: e.target.value })} className="px-3 py-2 text-xs border border-slate-300 rounded" />
            <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#0B2347] rounded cursor-pointer">+ Create Session</button>
          </form>
          <div className="space-y-3">
            {sessions.map((se) => (
              <div key={se.id} className="bg-white border border-slate-200 rounded-md p-4">
                <div className="flex items-center justify-between mb-3">
                  <h4 className="font-semibold text-sm text-[#0B2347]">
                    {se.name} {se.isCurrent && <span className="ml-2 text-xs text-[#9E7823]">(Current Session)</span>}
                  </h4>
                  <span className="text-xs font-mono text-slate-500">{se.startDate} – {se.endDate}</span>
                </div>
                <div className="grid sm:grid-cols-3 gap-2">
                  {terms.filter((t) => t.sessionId === se.id).map((t) => (
                    <div key={t.id} className="p-3 rounded border border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
                      <span className="font-medium">{t.name}</span>
                      {t.isCurrent ? (
                        <span className="text-emerald-700 font-semibold">Active</span>
                      ) : (
                        <button onClick={() => activateTerm(t.id)} className="text-[#0B2347] font-medium hover:underline cursor-pointer">
                          Activate
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'academics' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="space-y-3">
            <form onSubmit={addClass} className="bg-white border border-slate-200 rounded-md p-4 flex flex-wrap gap-2">
              <input required placeholder="Class Name (e.g. JSS 1C)" value={newClass.name} onChange={(e) => setNewClass({ ...newClass, name: e.target.value })} className="px-2.5 py-1.5 text-xs border border-slate-300 rounded flex-1" />
              <select value={newClass.level} onChange={(e) => setNewClass({ ...newClass, level: e.target.value })} className="px-2.5 py-1.5 text-xs border border-slate-300 rounded">
                {CLASS_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
              <button type="submit" className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0B2347] rounded cursor-pointer">+ Class</button>
            </form>
            <div className="bg-white border border-slate-200 rounded-md divide-y divide-slate-100">
              {classes.map((c) => (
                <div key={c.id} className="px-4 py-2.5 flex justify-between text-xs">
                  <span className="font-medium text-slate-900">{c.name}</span>
                  <span className="font-mono text-slate-500">{c.studentCount ?? 0} students</span>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <form onSubmit={addSubject} className="bg-white border border-slate-200 rounded-md p-4 flex flex-wrap gap-2">
              <input required placeholder="Code" value={newSubject.code} onChange={(e) => setNewSubject({ ...newSubject, code: e.target.value })} className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded w-20" />
              <input required placeholder="Subject Name" value={newSubject.name} onChange={(e) => setNewSubject({ ...newSubject, name: e.target.value })} className="px-2.5 py-1.5 text-xs border border-slate-300 rounded flex-1" />
              <button type="submit" className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0B2347] rounded cursor-pointer">+ Subject</button>
            </form>
            <div className="bg-white border border-slate-200 rounded-md divide-y divide-slate-100 max-h-96 overflow-y-auto">
              {subjects.map((sub) => (
                <div key={sub.id} className="px-4 py-2.5 flex justify-between text-xs">
                  <span className="font-medium text-slate-900">{sub.name}</span>
                  <span className="font-mono text-slate-500">{sub.code} · {sub.section}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'roles' && (
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
          {users.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">Only Super Admin and School Admin can manage user roles.</div>
          ) : (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr><th className="py-2.5 px-4">User</th><th className="py-2.5 px-4">Email</th><th className="py-2.5 px-4">Assigned Role</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 px-4 font-medium text-slate-900">{u.fullName}</td>
                    <td className="py-2.5 px-4 text-slate-600">{u.email}</td>
                    <td className="py-2.5 px-4">
                      <select
                        value={u.role || 'parent'}
                        onChange={(e) => updateUserRole(u.id, e.target.value as UserRole)}
                        className="px-2.5 py-1 border border-slate-300 rounded text-xs bg-white"
                      >
                        {Object.entries(ROLE_LABELS).map(([k, v]) => (
                          <option key={k} value={k}>{v}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === 'audit' && (
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
              <tr><th className="py-2.5 px-4">Action</th><th className="py-2.5 px-4">Entity</th><th className="py-2.5 px-4">Actor</th><th className="py-2.5 px-4">Time</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-2 px-4 font-mono text-[#0B2347]">{log.action}</td>
                  <td className="py-2 px-4 text-slate-600">{log.entityType}</td>
                  <td className="py-2 px-4 text-slate-600">{log.actorEmail} ({log.actorRole})</td>
                  <td className="py-2 px-4 font-mono text-slate-400">{new Date(log.createdAt).toLocaleString()}</td>
                </tr>
              ))}
              {auditLogs.length === 0 && <tr><td colSpan={4} className="p-6 text-center text-slate-500">No audit entries yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
