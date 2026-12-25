import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Link2, UserCheck } from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import type { CurrentUserState, PortalTab } from '../../types.ts';

interface LinkedChild {
  linkId: number;
  relationship: string;
  studentId: number;
  admissionNumber: string;
  firstName: string;
  lastName: string;
  className: string | null;
  sessionName: string | null;
  status: string;
}

export function ParentStudentView({
  userState,
  onNavigate,
  onRefreshProfile,
}: {
  userState: CurrentUserState;
  onNavigate: (tab: PortalTab) => void;
  onRefreshProfile: () => Promise<void>;
}) {
  const [children, setChildren] = useState<LinkedChild[]>([]);
  const [profileForm, setProfileForm] = useState({
    firstName: userState.parent?.firstName || userState.profile.fullName.split(' ')[0] || '',
    lastName:
      userState.parent?.lastName ||
      userState.profile.fullName.split(' ').slice(1).join(' ') ||
      '',
    phone: userState.parent?.phone || '',
    occupation: userState.parent?.occupation || '',
    address: userState.parent?.address || '',
  });
  const [linkForm, setLinkForm] = useState({
    admissionNumber: '',
    guardianPhone: '',
    relationship: 'Parent',
  });
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadParentData = useCallback(async () => {
    if (userState.role !== 'parent') return;
    const res = await authFetch('/api/parents/me');
    const json = await res.json();
    setChildren(json.children ?? []);
  }, [userState.role]);

  useEffect(() => {
    loadParentData();
  }, [loadParentData]);

  async function saveParentProfile(e: FormEvent) {
    e.preventDefault();
    setNotice(null);
    const res = await authFetch('/api/parents/register', {
      method: 'POST',
      body: JSON.stringify(profileForm),
    });
    const json = await res.json();
    if (!res.ok) setNotice({ type: 'error', text: json.error || 'Could not save profile.' });
    else {
      setNotice({ type: 'success', text: 'Parent profile updated successfully.' });
      await onRefreshProfile();
      await loadParentData();
    }
  }

  async function linkChild(e: FormEvent) {
    e.preventDefault();
    setNotice(null);
    const res = await authFetch('/api/parents/link-child', {
      method: 'POST',
      body: JSON.stringify(linkForm),
    });
    const json = await res.json();
    if (!res.ok) setNotice({ type: 'error', text: json.error || 'Could not link child.' });
    else {
      setNotice({
        type: 'success',
        text: `Successfully linked ${json.studentName} to your account.`,
      });
      setLinkForm({ admissionNumber: '', guardianPhone: '', relationship: 'Parent' });
      await onRefreshProfile();
      await loadParentData();
    }
  }

  if (userState.role === 'student') {
    const s = userState.student;
    return (
      <div className="space-y-6">
        <div>
          <h2 className="font-serif text-2xl font-semibold text-[#0B2347]">
            My Student Portal
          </h2>
          <p className="text-xs text-slate-500">
            Access your personal academic record, results, attendance, and report cards
          </p>
        </div>

        {!s ? (
          <div className="bg-white border border-slate-200 rounded-md p-6 text-sm text-slate-600">
            Your sign-in email (<strong className="text-slate-900">{userState.profile.email}</strong>)
            is not yet linked to a registered student admission number. Please ask School
            Administration to add your email address to your student record.
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-md p-6 flex flex-col sm:flex-row gap-6 items-start">
            {s.passportUrl ? (
              <img
                src={s.passportUrl}
                alt={s.firstName}
                className="w-24 h-28 object-cover rounded border border-slate-200"
              />
            ) : (
              <div className="w-24 h-28 rounded bg-[#0B2347] text-white font-serif text-3xl font-bold flex items-center justify-center">
                {s.firstName[0]}
                {s.lastName[0]}
              </div>
            )}
            <div className="space-y-2 flex-1">
              <h3 className="font-serif text-xl font-semibold text-[#0B2347]">
                {s.firstName} {s.middleName || ''} {s.lastName}
              </h3>
              <p className="text-xs font-mono text-slate-600">
                Admission Number: <strong>{s.admissionNumber}</strong>
              </p>
              <p className="text-xs text-slate-600">
                Current Class: <strong>{s.className || '—'}</strong> · Status:{' '}
                <span className="capitalize">{s.status}</span>
              </p>
              <div className="pt-3 flex flex-wrap gap-2">
                <button
                  onClick={() => onNavigate('results')}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0B2347] rounded-md cursor-pointer"
                >
                  View Report Cards
                </button>
                <button
                  onClick={() => onNavigate('attendance')}
                  className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-md cursor-pointer"
                >
                  Attendance History
                </button>
                <button
                  onClick={() => onNavigate('finance')}
                  className="px-4 py-2 text-xs font-medium border border-slate-300 rounded-md cursor-pointer"
                >
                  Fee Receipts
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-2xl font-semibold text-[#0B2347]">
          Parent &amp; Guardian Portal
        </h2>
        <p className="text-xs text-slate-500">
          Manage your profile and link your children using their admission number and registered guardian phone
        </p>
      </div>

      {notice && (
        <div
          className={`p-3 rounded-md text-xs border flex items-center gap-2 ${
            notice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {notice.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span>{notice.text}</span>
        </div>
      )}

      {/* Linked Children */}
      <div className="bg-white border border-slate-200 rounded-md p-5">
        <h3 className="text-sm font-semibold text-[#0B2347] mb-3 flex items-center gap-2">
          <UserCheck className="w-4 h-4 text-[#9E7823]" /> Linked Children ({children.length})
        </h3>
        {children.length === 0 ? (
          <p className="text-xs text-slate-500">
            No children linked yet. Use the form below to securely verify and link a student account.
          </p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {children.map((ch) => (
              <div key={ch.linkId} className="p-4 border border-slate-200 rounded-md bg-slate-50">
                <p className="font-semibold text-sm text-[#0B2347]">
                  {ch.firstName} {ch.lastName}
                </p>
                <p className="text-xs font-mono text-slate-500 mt-0.5">{ch.admissionNumber}</p>
                <p className="text-xs text-slate-600 mt-1">
                  {ch.className || '—'} · {ch.sessionName || '—'}
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    onClick={() => onNavigate('results')}
                    className="text-xs font-medium text-[#0B2347] hover:underline cursor-pointer"
                  >
                    Results
                  </button>
                  <button
                    onClick={() => onNavigate('attendance')}
                    className="text-xs font-medium text-[#9E7823] hover:underline cursor-pointer"
                  >
                    Attendance
                  </button>
                  <button
                    onClick={() => onNavigate('finance')}
                    className="text-xs font-medium text-slate-600 hover:underline cursor-pointer"
                  >
                    Fees
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <form onSubmit={linkChild} className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#0B2347] flex items-center gap-2">
            <Link2 className="w-4 h-4 text-[#9E7823]" /> Link a Child Account
          </h3>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Student Admission Number *
            </label>
            <input
              required
              value={linkForm.admissionNumber}
              onChange={(e) => setLinkForm({ ...linkForm, admissionNumber: e.target.value })}
              placeholder="GPSS/2025/0001"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Registered Guardian Phone Number *
            </label>
            <input
              required
              value={linkForm.guardianPhone}
              onChange={(e) => setLinkForm({ ...linkForm, guardianPhone: e.target.value })}
              placeholder="Phone registered with the school"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Relationship</label>
            <input
              value={linkForm.relationship}
              onChange={(e) => setLinkForm({ ...linkForm, relationship: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>
          <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#0B2347] rounded-md cursor-pointer">
            Verify &amp; Link Student
          </button>
        </form>

        <form onSubmit={saveParentProfile} className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#0B2347]">Parent Profile Details</h3>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">First Name *</label>
              <input required value={profileForm.firstName} onChange={(e) => setProfileForm({ ...profileForm, firstName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Last Name *</label>
              <input required value={profileForm.lastName} onChange={(e) => setProfileForm({ ...profileForm, lastName: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone *</label>
              <input required value={profileForm.phone} onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Occupation</label>
              <input value={profileForm.occupation} onChange={(e) => setProfileForm({ ...profileForm, occupation: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
            <input value={profileForm.address} onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
          </div>
          <button type="submit" className="px-4 py-2 text-xs font-semibold text-[#0B2347] border border-[#0B2347] rounded-md cursor-pointer">
            Save Profile
          </button>
        </form>
      </div>
    </div>
  );
}
