import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Plus, Printer, X } from 'lucide-react';
import { authFetch } from '../../lib/firebase.ts';
import { CLASS_LEVELS, SCHOOL_ASSETS, formatNaira } from '../../lib/constants.ts';
import type { CurrentUserState, StudentItem } from '../../types.ts';

interface FeeItem {
  id: number;
  name: string;
  classLevel: string;
  amount: number;
  isMandatory: boolean;
}

interface PaymentItem {
  id: number;
  receiptNumber: string;
  studentId: number;
  studentName: string;
  admissionNumber: string;
  className: string | null;
  feeName: string | null;
  amountPaid: number;
  paymentMethod: string;
  reference: string | null;
  paymentDate: string;
  status: string;
  notes: string | null;
}

interface BalanceItem {
  id: number;
  admissionNumber: string;
  name: string;
  className: string | null;
  expected: number;
  paid: number;
  balance: number;
}

export function FinanceView({ userState }: { userState: CurrentUserState }) {
  const canManage = ['super_admin', 'school_admin', 'accountant'].includes(userState.role);
  const canViewBalances = ['super_admin', 'school_admin', 'principal', 'accountant'].includes(
    userState.role,
  );

  const [tab, setTab] = useState<'payments' | 'balances' | 'structures'>('payments');
  const [fees, setFees] = useState<FeeItem[]>([]);
  const [payments, setPayments] = useState<PaymentItem[]>([]);
  const [totalPaid, setTotalPaid] = useState(0);
  const [balances, setBalances] = useState<BalanceItem[]>([]);
  const [totals, setTotals] = useState({ expected: 0, collected: 0, outstanding: 0 });
  const [students, setStudents] = useState<StudentItem[]>([]);

  const [showFeeModal, setShowFeeModal] = useState(false);
  const [showPayModal, setShowPayModal] = useState(false);
  const [receiptItem, setReceiptItem] = useState<PaymentItem | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [feeForm, setFeeForm] = useState({
    classLevel: 'ALL',
    name: '',
    amount: '',
    isMandatory: true,
  });

  const [payForm, setPayForm] = useState({
    studentId: 0,
    feeStructureId: 0,
    amountPaid: '',
    paymentMethod: 'Bank Transfer',
    reference: '',
    paymentDate: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  const loadData = useCallback(async () => {
    try {
      const [fRes, pRes, sRes] = await Promise.all([
        authFetch('/api/fees'),
        authFetch('/api/payments'),
        canManage ? authFetch('/api/students?status=active') : Promise.resolve(null),
      ]);
      const fJson = await fRes.json();
      const pJson = await pRes.json();
      setFees(fJson.fees ?? []);
      setPayments(pJson.payments ?? []);
      setTotalPaid(pJson.totalPaid ?? 0);
      if (sRes) {
        const sJson = await sRes.json();
        const sts: StudentItem[] = sJson.students ?? [];
        setStudents(sts);
        if (sts[0]) setPayForm((p) => ({ ...p, studentId: p.studentId || sts[0].id }));
      }
      if (canViewBalances) {
        const bRes = await authFetch('/api/finance/balances');
        const bJson = await bRes.json();
        setBalances(bJson.balances ?? []);
        setTotals(bJson.totals ?? { expected: 0, collected: 0, outstanding: 0 });
      }
    } catch {
      setError('Failed to load financial records.');
    }
  }, [canManage, canViewBalances]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function submitFee(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!userState.currentSession?.id || !userState.currentTerm?.id) return;
    const res = await authFetch('/api/fees', {
      method: 'POST',
      body: JSON.stringify({
        sessionId: userState.currentSession.id,
        termId: userState.currentTerm.id,
        classLevel: feeForm.classLevel,
        name: feeForm.name,
        amount: Number(feeForm.amount),
        isMandatory: feeForm.isMandatory,
      }),
    });
    const json = await res.json();
    if (!res.ok) setError(json.error || 'Failed to save fee item.');
    else {
      setShowFeeModal(false);
      setFeeForm({ classLevel: 'ALL', name: '', amount: '', isMandatory: true });
      await loadData();
    }
  }

  async function submitPayment(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!userState.currentSession?.id || !userState.currentTerm?.id) return;
    const res = await authFetch('/api/payments', {
      method: 'POST',
      body: JSON.stringify({
        studentId: Number(payForm.studentId),
        feeStructureId: payForm.feeStructureId ? Number(payForm.feeStructureId) : null,
        sessionId: userState.currentSession.id,
        termId: userState.currentTerm.id,
        amountPaid: Number(payForm.amountPaid),
        paymentMethod: payForm.paymentMethod,
        reference: payForm.reference || null,
        paymentDate: payForm.paymentDate,
        notes: payForm.notes || null,
      }),
    });
    const json = await res.json();
    if (!res.ok) setError(json.error || 'Failed to record payment.');
    else {
      setShowPayModal(false);
      setPayForm((p) => ({ ...p, amountPaid: '', reference: '', notes: '' }));
      await loadData();
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="font-serif text-2xl font-semibold text-[#0B2347]">
            School Fees &amp; Finance
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            All revenue totals and outstanding balances are computed live from database records
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {canManage && (
            <>
              <button
                onClick={() => setShowFeeModal(true)}
                className="px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                + Add Fee Item
              </button>
              <button
                onClick={() => setShowPayModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B2347] rounded-md cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Record Payment
              </button>
            </>
          )}
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid sm:grid-cols-3 gap-4 no-print">
        {canViewBalances ? (
          <>
            <div className="bg-white border border-slate-200 rounded-md p-5">
              <p className="text-xs text-slate-500">Expected Term Fees</p>
              <p className="mt-1.5 font-mono text-2xl font-semibold text-[#0B2347] tabular-nums">
                {formatNaira(totals.expected)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-md p-5">
              <p className="text-xs text-slate-500">Confirmed Collected</p>
              <p className="mt-1.5 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
                {formatNaira(totals.collected)}
              </p>
            </div>
            <div className="bg-white border border-slate-200 rounded-md p-5">
              <p className="text-xs text-slate-500">Outstanding Balances</p>
              <p className="mt-1.5 font-mono text-2xl font-semibold text-red-700 tabular-nums">
                {formatNaira(totals.outstanding)}
              </p>
            </div>
          </>
        ) : (
          <div className="bg-white border border-slate-200 rounded-md p-5">
            <p className="text-xs text-slate-500">Total Confirmed Payments</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold text-[#0B2347] tabular-nums">
              {formatNaira(totalPaid)}
            </p>
          </div>
        )}
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-900">
          {error}
        </div>
      )}

      <div className="flex gap-1 p-1 bg-slate-200/70 rounded-md w-fit no-print">
        <button
          onClick={() => setTab('payments')}
          className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
            tab === 'payments' ? 'bg-[#0B2347] text-white' : 'text-slate-700'
          }`}
        >
          Payment History
        </button>
        {canViewBalances && (
          <button
            onClick={() => setTab('balances')}
            className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
              tab === 'balances' ? 'bg-[#0B2347] text-white' : 'text-slate-700'
            }`}
          >
            Outstanding Balances
          </button>
        )}
        <button
          onClick={() => setTab('structures')}
          className={`px-3 py-1.5 text-xs font-medium rounded cursor-pointer ${
            tab === 'structures' ? 'bg-[#0B2347] text-white' : 'text-slate-700'
          }`}
        >
          Fee Structures
        </button>
      </div>

      {tab === 'payments' && (
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden no-print">
          {payments.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No payments recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Receipt</th>
                    <th className="py-2.5 px-4 font-medium">Student</th>
                    <th className="py-2.5 px-4 font-medium">Fee Item</th>
                    <th className="py-2.5 px-4 font-medium">Method</th>
                    <th className="py-2.5 px-4 font-medium">Date</th>
                    <th className="py-2.5 px-4 font-medium text-right">Amount</th>
                    <th className="py-2.5 px-4 font-medium text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 px-4 font-mono tabular-nums">{p.receiptNumber}</td>
                      <td className="py-2.5 px-4">
                        <p className="font-medium text-slate-900">{p.studentName}</p>
                        <p className="font-mono text-[11px] text-slate-500">{p.admissionNumber}</p>
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">{p.feeName || 'General Fee'}</td>
                      <td className="py-2.5 px-4 text-slate-600">{p.paymentMethod}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums">{p.paymentDate}</td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold text-[#0B2347] tabular-nums">
                        {formatNaira(p.amountPaid)}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          onClick={() => setReceiptItem(p)}
                          className="text-[#9E7823] font-medium hover:underline cursor-pointer"
                        >
                          Print
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'balances' && canViewBalances && (
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden no-print">
          {balances.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No active students found to calculate balances.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Student</th>
                    <th className="py-2.5 px-4 font-medium">Class</th>
                    <th className="py-2.5 px-4 font-medium text-right">Expected</th>
                    <th className="py-2.5 px-4 font-medium text-right">Paid</th>
                    <th className="py-2.5 px-4 font-medium text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {balances.map((b) => (
                    <tr key={b.id}>
                      <td className="py-2.5 px-4">
                        <p className="font-medium text-slate-900">{b.name}</p>
                        <p className="font-mono text-[11px] text-slate-500">{b.admissionNumber}</p>
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">{b.className || '—'}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {formatNaira(b.expected)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-emerald-700 tabular-nums">
                        {formatNaira(b.paid)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono font-semibold text-red-700 tabular-nums">
                        {formatNaira(b.balance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'structures' && (
        <div className="bg-white border border-slate-200 rounded-md overflow-hidden no-print">
          {fees.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No fee structures configured yet.
            </div>
          ) : (
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Fee Name</th>
                  <th className="py-2.5 px-4 font-medium">Applies To</th>
                  <th className="py-2.5 px-4 font-medium">Type</th>
                  <th className="py-2.5 px-4 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {fees.map((f) => (
                  <tr key={f.id}>
                    <td className="py-2.5 px-4 font-medium text-slate-900">{f.name}</td>
                    <td className="py-2.5 px-4 text-slate-600">{f.classLevel}</td>
                    <td className="py-2.5 px-4 text-slate-600">
                      {f.isMandatory ? 'Mandatory' : 'Optional'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-semibold tabular-nums">
                      {formatNaira(f.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Add Fee Structure Modal */}
      {showFeeModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={submitFee} className="bg-white rounded-lg border border-slate-200 p-6 w-full max-w-md space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-semibold text-[#0B2347]">Add Fee Item</h3>
              <button type="button" onClick={() => setShowFeeModal(false)} className="cursor-pointer"><X className="w-5 h-5 text-slate-500" /></button>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Fee Name *</label>
              <input required value={feeForm.name} onChange={(e) => setFeeForm({ ...feeForm, name: e.target.value })} placeholder="e.g. PTA Levy / Exam Fee" className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Class Level</label>
              <select value={feeForm.classLevel} onChange={(e) => setFeeForm({ ...feeForm, classLevel: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md">
                <option value="ALL">All Classes</option>
                {CLASS_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Amount (₦) *</label>
              <input required type="number" min="1" step="0.01" value={feeForm.amount} onChange={(e) => setFeeForm({ ...feeForm, amount: e.target.value })} className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md" />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input type="checkbox" checked={feeForm.isMandatory} onChange={(e) => setFeeForm({ ...feeForm, isMandatory: e.target.checked })} className="accent-[#0B2347]" />
              Mandatory fee for balance calculation
            </label>
            <div className="pt-3 flex justify-end gap-2">
              <button type="button" onClick={() => setShowFeeModal(false)} className="px-4 py-2 text-xs border border-slate-300 rounded-md cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#0B2347] rounded-md cursor-pointer">Save Fee</button>
            </div>
          </form>
        </div>
      )}

      {/* Record Payment Modal */}
      {showPayModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form onSubmit={submitPayment} className="bg-white rounded-lg border border-slate-200 p-6 w-full max-w-md space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-semibold text-[#0B2347]">Record Fee Payment</h3>
              <button type="button" onClick={() => setShowPayModal(false)} className="cursor-pointer"><X className="w-5 h-5 text-slate-500" /></button>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Student *</label>
              <select required value={payForm.studentId} onChange={(e) => setPayForm({ ...payForm, studentId: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md">
                {students.map((s) => (
                  <option key={s.id} value={s.id}>{s.lastName}, {s.firstName} ({s.admissionNumber})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Fee Item (Optional)</label>
              <select value={payForm.feeStructureId} onChange={(e) => setPayForm({ ...payForm, feeStructureId: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md">
                <option value={0}>General School Payment</option>
                {fees.map((f) => <option key={f.id} value={f.id}>{f.name} ({formatNaira(f.amount)})</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Amount Paid (₦) *</label>
                <input required type="number" min="1" step="0.01" value={payForm.amountPaid} onChange={(e) => setPayForm({ ...payForm, amountPaid: e.target.value })} className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Payment Date *</label>
                <input required type="date" value={payForm.paymentDate} onChange={(e) => setPayForm({ ...payForm, paymentDate: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Method</label>
                <select value={payForm.paymentMethod} onChange={(e) => setPayForm({ ...payForm, paymentMethod: e.target.value })} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md">
                  <option value="Bank Transfer">Bank Transfer</option>
                  <option value="Cash">Cash</option>
                  <option value="POS">POS</option>
                  <option value="Treasury">Treasury</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Reference</label>
                <input value={payForm.reference} onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })} className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md" />
              </div>
            </div>
            <div className="pt-3 flex justify-end gap-2">
              <button type="button" onClick={() => setShowPayModal(false)} className="px-4 py-2 text-xs border border-slate-300 rounded-md cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#0B2347] rounded-md cursor-pointer">Save &amp; Generate Receipt</button>
            </div>
          </form>
        </div>
      )}

      {/* Printable Official Receipt */}
      {receiptItem && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg p-6 w-full max-w-md space-y-4">
            <div className="flex items-center justify-between no-print">
              <h3 className="text-sm font-semibold text-[#0B2347]">Official Payment Receipt</h3>
              <button onClick={() => setReceiptItem(null)} className="cursor-pointer"><X className="w-5 h-5 text-slate-500" /></button>
            </div>
            <div className="print-card border-2 border-[#0B2347] rounded p-5 space-y-3 text-xs">
              <div className="flex items-center gap-3 border-b border-slate-200 pb-3">
                <img src={userState.settings?.logoUrl || SCHOOL_ASSETS.crest} alt="Crest" className="w-10 h-10 rounded-full object-cover" />
                <div>
                  <p className="font-serif font-bold text-[#0B2347] text-sm">GPSS Kurfi</p>
                  <p className="text-[11px] text-slate-500">Bursary Department · Katsina State</p>
                </div>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Receipt Number:</span>
                <span className="font-mono font-semibold">{receiptItem.receiptNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Date:</span>
                <span className="font-mono">{receiptItem.paymentDate}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Student:</span>
                <span className="font-semibold">{receiptItem.studentName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Admission No:</span>
                <span className="font-mono">{receiptItem.admissionNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Fee Purpose:</span>
                <span>{receiptItem.feeName || 'School Fee'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payment Method:</span>
                <span>{receiptItem.paymentMethod}</span>
              </div>
              <div className="pt-3 border-t border-slate-200 flex justify-between text-sm">
                <span className="font-semibold text-[#0B2347]">Amount Paid:</span>
                <span className="font-mono font-bold text-[#0B2347] tabular-nums">
                  {formatNaira(receiptItem.amountPaid)}
                </span>
              </div>
            </div>
            <div className="flex justify-end no-print">
              <button onClick={() => window.print()} className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B2347] rounded-md cursor-pointer">
                <Printer className="w-3.5 h-3.5" /> Print Receipt
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
