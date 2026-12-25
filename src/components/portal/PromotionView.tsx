import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import type { AcademicSession, ClassItem, CurrentUserState, StudentItem } from '../../types.ts';

export function PromotionView({ userState }: { userState: CurrentUserState }) {
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [sessions, setSessions] = useState<AcademicSession[]>([]);
  const [sourceClassId, setSourceClassId] = useState<number>(0);
  const [students, setStudents] = useState<StudentItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [action, setAction] = useState<'promoted' | 'repeated' | 'transferred' | 'graduated'>(
    'promoted',
  );
  const [targetSessionId, setTargetSessionId] = useState<number>(
    userState.currentSession?.id ?? 0,
  );
  const [targetClassId, setTargetClassId] = useState<number>(0);
  const [remarks, setRemarks] = useState('');
  const [processing, setProcessing] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );

  useEffect(() => {
    Promise.all([authFetch('/api/classes'), authFetch('/api/sessions')])
      .then(async ([cRes, sRes]) => {
        const cJson = await cRes.json();
        const sJson = await sRes.json();
        const cls: ClassItem[] = cJson.classes ?? [];
        const ses: AcademicSession[] = sJson.sessions ?? [];
        setClasses(cls);
        setSessions(ses);
        if (cls[0]) setSourceClassId(cls[0].id);
        if (ses[0]) setTargetSessionId(userState.currentSession?.id ?? ses[0].id);
      })
      .catch(() => {});
  }, [userState.currentSession?.id]);

  const loadRoster = useCallback(async () => {
    if (!sourceClassId) return;
    const res = await authFetch(`/api/students?classId=${sourceClassId}&status=active`);
    const json = await res.json();
    const list: StudentItem[] = json.students ?? [];
    setStudents(list);
    setSelectedIds(list.map((s) => s.id));

    // Auto-suggest next progression class (JSS 1→JSS 2→JSS 3→SS 1→SS 2→SS 3→Graduation)
    const sourceClass = classes.find((c) => c.id === sourceClassId);
    if (sourceClass) {
      if (sourceClass.levelOrder >= 6) {
        setAction('graduated');
        setTargetClassId(0);
      } else {
        setAction('promoted');
        const nextClass =
          classes.find(
            (c) => c.levelOrder === sourceClass.levelOrder + 1 && c.stream === sourceClass.stream,
          ) || classes.find((c) => c.levelOrder === sourceClass.levelOrder + 1);
        setTargetClassId(nextClass?.id ?? 0);
      }
    }
  }, [classes, sourceClassId]);

  useEffect(() => {
    loadRoster();
  }, [loadRoster]);

  function toggleOne(id: number) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  async function handleProcess() {
    if (selectedIds.length === 0) {
      setNotice({ type: 'error', text: 'Select at least one student.' });
      return;
    }
    setProcessing(true);
    setNotice(null);
    try {
      const res = await authFetch('/api/students/promote', {
        method: 'POST',
        body: JSON.stringify({
          studentIds: selectedIds,
          action,
          targetSessionId,
          targetClassId:
            action === 'graduated' || action === 'transferred' ? null : targetClassId || null,
          remarks: remarks.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setNotice({ type: 'error', text: json.error || 'Promotion failed.' });
      } else {
        setNotice({
          type: 'success',
          text: `Processed ${json.processedCount} student(s) (${action}). All previous academic history was safely preserved.`,
        });
        setRemarks('');
        await loadRoster();
      }
    } catch {
      setNotice({ type: 'error', text: 'Network error processing promotion.' });
    } finally {
      setProcessing(false);
    }
  }

  const sourceClass = classes.find((c) => c.id === sourceClassId);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-2xl font-semibold text-[#0B2347]">
          Automatic Student Promotion &amp; Graduation
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Supports JSS 1 → JSS 2 → JSS 3 → SS 1 → SS 2 → SS 3 → Graduation. Previous
          results and enrollment records are never deleted.
        </p>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-md text-xs flex items-center gap-2 border ${
            notice.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-900'
          }`}
        >
          {notice.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
          <span>{notice.text}</span>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-md p-5 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Source Class
          </label>
          <select
            value={sourceClassId}
            onChange={(e) => setSourceClassId(Number(e.target.value))}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
          >
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Action
          </label>
          <select
            value={action}
            onChange={(e) =>
              setAction(
                e.target.value as 'promoted' | 'repeated' | 'transferred' | 'graduated',
              )
            }
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
          >
            <option value="promoted">Promote Students</option>
            <option value="repeated">Repeat Students</option>
            <option value="transferred">Transfer Out</option>
            <option value="graduated">Graduate (SS 3 → Alumni)</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">
            Target Session
          </label>
          <select
            value={targetSessionId}
            onChange={(e) => setTargetSessionId(Number(e.target.value))}
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        {action === 'promoted' || action === 'repeated' ? (
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Target Class
            </label>
            <select
              value={targetClassId}
              onChange={(e) => setTargetClassId(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
            >
              <option value={0}>Select target class</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        ) : (
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Destination
            </label>
            <div className="px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-700">
              {action === 'graduated' ? 'Alumni Archive' : 'Transferred Status'}
            </div>
          </div>
        )}
      </div>

      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-slate-600">
            Showing active students in <strong>{sourceClass?.name || '—'}</strong> (
            {selectedIds.length} of {students.length} selected)
          </p>
          <div className="flex items-center gap-3">
            <button
              onClick={() =>
                setSelectedIds(
                  selectedIds.length === students.length ? [] : students.map((s) => s.id),
                )
              }
              className="text-xs font-medium text-[#0B2347] hover:underline cursor-pointer"
            >
              {selectedIds.length === students.length ? 'Clear All' : 'Select All'}
            </button>
            <input
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Optional promotion remark..."
              className="px-3 py-1.5 text-xs border border-slate-300 rounded-md w-48"
            />
            <button
              disabled={processing || selectedIds.length === 0}
              onClick={handleProcess}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B2347] rounded-md hover:bg-[#123363] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              Process {selectedIds.length}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {students.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No active students currently enrolled in this class.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {students.map((s) => {
              const checked = selectedIds.includes(s.id);
              return (
                <label
                  key={s.id}
                  className="px-5 py-3 flex items-center justify-between hover:bg-slate-50 cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleOne(s.id)}
                      className="h-4 w-4 accent-[#0B2347]"
                    />
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {s.lastName}, {s.firstName} {s.middleName || ''}
                      </p>
                      <p className="text-xs font-mono text-slate-500 tabular-nums">
                        {s.admissionNumber}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs text-slate-500">{s.gender}</span>
                </label>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
