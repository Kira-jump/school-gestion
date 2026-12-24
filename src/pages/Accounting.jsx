import { useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Printer, Plus, Trash2 } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useToast } from '../contexts/ToastContext'
import {
  addPayment, createFeeType, deleteFeeType, deletePayment,
  getClasses, getFeeTypes, getPayments, getStudents, updateFeeType,
} from '../lib/db'
import { accountingSummary, computeStudentBalance, feesForLevel, formatMoney, levelLabel, nextReceiptNo, PAYMENT_METHODS } from '../lib/accounting'
import { fullName } from '../lib/reportCards'
import { LEVELS } from '../lib/levels'
import PageHeader from '../components/ui/PageHeader'
import Spinner from '../components/ui/Spinner'
import EmptyState from '../components/ui/EmptyState'
import Modal from '../components/ui/Modal'

const today = () => new Date().toISOString().slice(0, 10)

export default function Accounting() {
  const qc = useQueryClient()
  const toast = useToast()
  const { profile } = useAuth()
  const [tab, setTab] = useState('payments')
  const [classId, setClassId] = useState('')
  const [form, setForm] = useState({ student_id: '', fee_type_id: '', amount: '', date: today(), method: 'Espèces', note: '' })
  const [feeForm, setFeeForm] = useState({ name: '', amount: '', level: '' })
  const [saving, setSaving] = useState(false)
  const [receipt, setReceipt] = useState(null)

  const classes = useQuery({ queryKey: ['classes'], queryFn: getClasses })
  const students = useQuery({ queryKey: ['students-all'], queryFn: () => getStudents() })
  const feeTypes = useQuery({ queryKey: ['fee-types'], queryFn: getFeeTypes })
  const payments = useQuery({ queryKey: ['payments'], queryFn: getPayments })

  const levelById = useMemo(() => Object.fromEntries((classes.data ?? []).map(c => [c.id, c.level])), [classes.data])
  const studentById = useMemo(() => Object.fromEntries((students.data ?? []).map(s => [s.id, s])), [students.data])
  const feeById = useMemo(() => Object.fromEntries((feeTypes.data ?? []).map(f => [f.id, f])), [feeTypes.data])

  const summary = useMemo(() => accountingSummary(students.data, classes.data, feeTypes.data, payments.data),
    [students.data, classes.data, feeTypes.data, payments.data])

  const classStudents = useMemo(() => (students.data ?? []).filter(s => !classId || s.class_id === classId), [students.data, classId])
  const student = studentById[form.student_id]
  const availableFees = feesForLevel(student?.class_id ? levelById[student.class_id] : null, feeTypes.data)
  const balance = form.student_id ? computeStudentBalance(form.student_id, levelById[student?.class_id], feeTypes.data, payments.data) : null

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const refresh = () => qc.invalidateQueries({ queryKey: ['payments'] })

  const submitPayment = async (e) => {
    e.preventDefault()
    if (!form.student_id || !(Number(form.amount) > 0)) {
      toast.error('Choisis un élève et un montant valide.')
      return
    }
    setSaving(true)
    try {
      await addPayment({
        student_id: form.student_id,
        class_id: student?.class_id ?? null,
        fee_type_id: form.fee_type_id || null,
        amount: Number(form.amount),
        date: form.date || today(),
        method: form.method,
        note: form.note || null,
        receipt_no: nextReceiptNo(payments.data),
        recorded_by: profile?.id,
      })
      toast.success('Paiement enregistré')
      setForm({ student_id: '', fee_type_id: '', amount: '', date: today(), method: 'Espèces', note: '' })
      refresh()
    } catch (err) { toast.error(err.message) } finally { setSaving(false) }
  }

  const submitFee = async (e) => {
    e.preventDefault()
    if (!feeForm.name.trim() || !(Number(feeForm.amount) > 0)) {
      toast.error('Nom et montant obligatoires.')
      return
    }
    setSaving(true)
    try {
      await createFeeType({ name: feeForm.name.trim(), amount: Number(feeForm.amount), level: feeForm.level || null, active: true })
      toast.success('Frais ajoutés au barème')
      setFeeForm({ name: '', amount: '', level: '' })
      qc.invalidateQueries({ queryKey: ['fee-types'] })
    } catch (err) { toast.error(err.message) } finally { setSaving(false) }
  }

  const removePayment = async (id) => {
    if (!window.confirm('Supprimer ce paiement ?')) return
    await deletePayment(id)
    toast.success('Paiement supprimé')
    refresh()
  }

  if (classes.isLoading || students.isLoading || feeTypes.isLoading || payments.isLoading) return <Spinner />

  return (
    <div>
      <PageHeader title="Comptabilité" description="Barème des frais, encaissements et reçus — réservé au Fondateur." />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        {[
          ['Total attendu', summary.expected, 'bg-slate-900 text-white'],
          ['Encaissé', summary.collected, 'bg-emerald-600 text-white'],
          ['Reste à recouvrer', summary.remaining, 'bg-amber-500 text-white'],
        ].map(([label, value, style]) => (
          <div key={label} className={`rounded-xl p-5 ${style}`}>
            <p className="text-xs uppercase tracking-wider opacity-80">{label}</p>
            <p className="text-2xl font-bold mt-1">{formatMoney(value)}</p>
          </div>
        ))}
      </div>

      <div className="flex gap-2 mb-5 print:hidden">
        {[['payments', 'Paiements & reçus'], ['fees', 'Barème des frais']].map(([key, label]) => (
          <button key={key} onClick={() => setTab(key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium ${tab === key ? 'bg-brand-700 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'payments' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={submitPayment} className="card p-5 space-y-3 print:hidden">
            <h3 className="font-semibold text-slate-900">Nouveau paiement</h3>
            <div>
              <label className="label">Filtrer par classe</label>
              <select className="input" value={classId} onChange={e => { setClassId(e.target.value); set('student_id', ''); set('fee_type_id', '') }}>
                <option value="">Toutes les classes</option>
                {classes.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Élève</label>
              <select className="input" value={form.student_id} onChange={e => { set('student_id', e.target.value); set('fee_type_id', '') }}>
                <option value="">— Choisir —</option>
                {classStudents.map(s => <option key={s.id} value={s.id}>{fullName(s)} · {s.matricule ?? ''}</option>)}
              </select>
            </div>
            {balance && (
              <p className="text-xs rounded-lg bg-slate-50 border border-slate-200 px-3 py-2">
                Attendu <strong>{formatMoney(balance.due)}</strong> · Payé <strong>{formatMoney(balance.paid)}</strong> ·
                Solde <strong className={balance.balance > 0 ? 'text-amber-700' : 'text-emerald-700'}>{formatMoney(balance.balance)}</strong>
              </p>
            )}
            <div>
              <label className="label">Type de frais</label>
              <select className="input" value={form.fee_type_id} onChange={e => {
                const ft = feeTypes.data?.find(f => f.id === e.target.value)
                set('fee_type_id', e.target.value)
                if (ft) set('amount', String(ft.amount))
              }}>
                <option value="">— Libre —</option>
                {availableFees.map(f => <option key={f.id} value={f.id}>{f.name} ({formatMoney(f.amount)})</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Montant (FCFA)</label>
                <input type="number" min="0" className="input" value={form.amount} onChange={e => set('amount', e.target.value)} placeholder="0" />
              </div>
              <div>
                <label className="label">Date</label>
                <input type="date" className="input" value={form.date} onChange={e => set('date', e.target.value)} />
              </div>
            </div>
            <div>
              <label className="label">Mode de paiement</label>
              <select className="input" value={form.method} onChange={e => set('method', e.target.value)}>
                {PAYMENT_METHODS.map(m => <option key={m}>{m}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Note (optionnel)</label>
              <input className="input" value={form.note} onChange={e => set('note', e.target.value)} placeholder="Référence, observation…" />
            </div>
            <button type="submit" disabled={saving} className="btn-primary w-full"><Plus size={16} /> Enregistrer</button>
          </form>

          <div className="lg:col-span-2 card overflow-hidden print:hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="font-semibold text-slate-900">Historique des paiements</h3>
              <select className="input w-44" value={classId} onChange={e => setClassId(e.target.value)}>
                <option value="">Toutes les classes</option>
                {classes.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            {payments.data?.length ? (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead><tr>
                    <th className="table-th">Reçu</th><th className="table-th">Élève</th>
                    <th className="table-th">Motif</th><th className="table-th">Date</th>
                    <th className="table-th">Mode</th><th className="table-th text-right">Montant</th><th className="table-th" />
                  </tr></thead>
                  <tbody>
                    {payments.data.filter(p => !classId || p.class_id === classId).map(p => (
                      <tr key={p.id}>
                        <td className="table-td font-mono text-xs">{p.receipt_no ?? '—'}</td>
                        <td className="table-td font-medium">{fullName(studentById[p.student_id])}</td>
                        <td className="table-td">{feeById[p.fee_type_id]?.name ?? 'Paiement libre'}</td>
                        <td className="table-td">{p.date ?? '—'}</td>
                        <td className="table-td">{p.method ?? '—'}</td>
                        <td className="table-td text-right font-semibold">{formatMoney(p.amount)}</td>
                        <td className="table-td text-right whitespace-nowrap">
                          <button onClick={() => setReceipt(p)} className="btn-ghost p-1.5" title="Voir le reçu"><Printer size={15} /></button>
                          <button onClick={() => removePayment(p.id)} className="btn-ghost p-1.5 text-red-500" title="Supprimer"><Trash2 size={15} /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <EmptyState title="Aucun paiement" description="Enregistre un premier encaissement avec le formulaire." />}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={submitFee} className="card p-5 space-y-3">
            <h3 className="font-semibold text-slate-900">Ajouter un frais</h3>
            <div><label className="label">Libellé</label><input className="input" value={feeForm.name} onChange={e => setFeeForm(f => ({ ...f, name: e.target.value }))} placeholder="Ex. Uniforme" /></div>
            <div><label className="label">Montant (FCFA)</label><input type="number" min="1" className="input" value={feeForm.amount} onChange={e => setFeeForm(f => ({ ...f, amount: e.target.value }))} /></div>
            <div>
              <label className="label">Niveau (optionnel)</label>
              <select className="input" value={feeForm.level} onChange={e => setFeeForm(f => ({ ...f, level: e.target.value }))}>
                <option value="">Tous les niveaux</option>
                {LEVELS.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
              </select>
            </div>
            <button type="submit" disabled={saving} className="btn-primary w-full"><Plus size={16} /> Ajouter</button>
          </form>
          <div className="lg:col-span-2 card overflow-hidden">
            {feeTypes.data?.length ? (
              <table className="w-full">
                <thead><tr>
                  <th className="table-th">Libellé</th><th className="table-th">Niveau</th>
                  <th className="table-th text-right">Montant</th><th className="table-th">Statut</th><th className="table-th" />
                </tr></thead>
                <tbody>
                  {feeTypes.data.map(f => (
                    <tr key={f.id}>
                      <td className="table-td font-medium">{f.name}</td>
                      <td className="table-td">{levelLabel(f.level)}</td>
                      <td className="table-td text-right font-semibold">{formatMoney(f.amount)}</td>
                      <td className="table-td">
                        <button onClick={() => updateFeeType(f.id, { active: f.active === false })} className={`text-xs px-2 py-1 rounded-full ${f.active === false ? 'bg-slate-100 text-slate-500' : 'bg-emerald-100 text-emerald-700'}`}>
                          {f.active === false ? 'Inactif' : 'Actif'}
                        </button>
                      </td>
                      <td className="table-td text-right">
                        <button onClick={async () => { if (window.confirm(`Supprimer « ${f.name} » ?`)) { await deleteFeeType(f.id); qc.invalidateQueries({ queryKey: ['fee-types'] }) } }} className="btn-ghost p-1.5 text-red-500"><Trash2 size={15} /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <EmptyState title="Barème vide" description="Ajoute les frais de l'école." />}
          </div>
        </div>
      )}

      <Modal open={!!receipt} onClose={() => setReceipt(null)} title="Reçu de paiement" footer={<button onClick={() => window.print()} className="btn-primary"><Printer size={16} /> Imprimer</button>}>
        {receipt && (
          <div id="print-receipt" className="p-4 border border-slate-200 rounded-lg">
            <div className="text-center border-b-2 border-brand-800 pb-3 mb-4">
              <p className="font-bold text-lg">ÉCOLE MANAGER</p>
              <p className="text-xs uppercase tracking-wider text-slate-500">Reçu de paiement · {receipt.receipt_no}</p>
            </div>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-slate-500">Élève</span><strong>{fullName(studentById[receipt.student_id])}</strong></div>
              <div className="flex justify-between"><span className="text-slate-500">Matricule</span><span>{studentById[receipt.student_id]?.matricule ?? '—'}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Classe</span><span>{classes.data?.find(c => c.id === receipt.class_id)?.name ?? '—'}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Motif</span><span>{feeById[receipt.fee_type_id]?.name ?? 'Paiement libre'}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Date</span><span>{receipt.date}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Mode</span><span>{receipt.method}</span></div>
              <div className="flex justify-between text-base border-t border-slate-200 pt-3 mt-3"><span className="font-semibold">Montant payé</span><strong className="text-brand-800">{formatMoney(receipt.amount)}</strong></div>
            </div>
            <p className="text-xs text-slate-400 mt-8 text-center">Document généré par École Manager · {today()}</p>
          </div>
        )}
      </Modal>
    </div>
  )
}
