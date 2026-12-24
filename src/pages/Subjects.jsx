import { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Pencil, Trash2, BookMarked, Link2 } from 'lucide-react'
import { useToast } from '../contexts/ToastContext'
import {
  createSubject, deleteSubject, getAllClassSubjects, getClasses, getSubjects,
  removeClassSubject, setClassSubject, updateSubject,
} from '../lib/db'
import { levelLabel } from '../lib/levels'
import PageHeader from '../components/ui/PageHeader'
import Modal from '../components/ui/Modal'
import EmptyState from '../components/ui/EmptyState'
import Spinner from '../components/ui/Spinner'

const blankForm = (classId = '') => ({
  mode: 'new', class_id: classId, name: '', code: '', coefficient: 1, existing_id: '',
})

export default function Subjects() {
  const toast = useToast()
  const qc = useQueryClient()
  const [tab, setTab] = useState('classes')
  const [selectedClass, setSelectedClass] = useState('')
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(blankForm())
  const [editingLink, setEditingLink] = useState(null)
  const [coefValue, setCoefValue] = useState(1)
  const [editingSubject, setEditingSubject] = useState(null)
  const [subjectForm, setSubjectForm] = useState({ name: '', code: '', default_coefficient: 1 })
  const [saving, setSaving] = useState(false)

  const classes = useQuery({ queryKey: ['classes'], queryFn: getClasses })
  const subjects = useQuery({ queryKey: ['subjects'], queryFn: getSubjects })
  const links = useQuery({ queryKey: ['class-subjects-all'], queryFn: getAllClassSubjects, staleTime: 5 * 60 * 1000 })

  useEffect(() => {
    if (!selectedClass && classes.data?.length) setSelectedClass(classes.data[0].id)
  }, [classes.data, selectedClass])

  const classById = useMemo(() => Object.fromEntries((classes.data ?? []).map(c => [c.id, c])), [classes.data])
  const subjectById = useMemo(() => Object.fromEntries((subjects.data ?? []).map(s => [s.id, s])), [subjects.data])

  const visibleLinks = useMemo(() => {
    const list = links.data ?? []
    const filtered = selectedClass === 'all' ? list : list.filter(l => l.class_id === selectedClass)
    return filtered.sort((a, b) =>
      String(classById[a.class_id]?.name ?? '').localeCompare(String(classById[b.class_id]?.name ?? '')) ||
      String(subjectById[a.subject_id]?.name ?? '').localeCompare(String(subjectById[b.subject_id]?.name ?? '')))
  }, [links.data, selectedClass, classById, subjectById])

  // Matières du catalogue pas encore attribuées à la classe choisie
  const availableSubjects = useMemo(() => {
    const used = new Set((links.data ?? []).filter(l => l.class_id === form.class_id).map(l => l.subject_id))
    return (subjects.data ?? []).filter(s => !used.has(s.id))
  }, [subjects.data, links.data, form.class_id])

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['subjects'] })
    qc.invalidateQueries({ queryKey: ['subjects-list'] })
    qc.invalidateQueries({ queryKey: ['class-subjects-all'] })
  }

  const openCreate = () => {
    setForm(blankForm(selectedClass === 'all' ? (classes.data?.[0]?.id ?? '') : selectedClass))
    setOpen(true)
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!form.class_id) { toast.error('Choisis d\'abord une classe.'); return }
    const coef = Number(form.coefficient)
    if (!(coef > 0)) { toast.error('Le coefficient doit être supérieur à 0.'); return }
    setSaving(true)
    try {
      if (form.mode === 'new') {
        if (!form.name.trim()) { toast.error('Le nom de la matière est obligatoire.'); return }
        // La matière est créée dans le catalogue puis aussitôt rattachée à la classe choisie.
        const ref = await createSubject({
          name: form.name.trim(), code: form.code.trim() || null, default_coefficient: coef,
        })
        await setClassSubject(form.class_id, ref.id, coef)
      } else {
        if (!form.existing_id) { toast.error('Choisis une matière du catalogue.'); return }
        await setClassSubject(form.class_id, form.existing_id, coef)
      }
      toast.success('Matière ajoutée à la classe')
      setOpen(false)
      if (selectedClass !== 'all' && selectedClass !== form.class_id) setSelectedClass(form.class_id)
      refresh()
    } catch (err) { toast.error(err?.message ?? 'Échec') } finally { setSaving(false) }
  }

  const saveCoef = async (e) => {
    e.preventDefault()
    await setClassSubject(editingLink.class_id, editingLink.subject_id, Number(coefValue))
    toast.success('Coefficient mis à jour')
    setEditingLink(null)
    refresh()
  }

  const unlink = async (l) => {
    const name = subjectById[l.subject_id]?.name ?? 'cette matière'
    if (!window.confirm(`Retirer « ${name} » de ${classById[l.class_id]?.name ?? 'cette classe'} ?`)) return
    await removeClassSubject(l.class_id, l.subject_id)
    toast.success('Matière retirée de la classe')
    refresh()
  }

  const openSubjectEdit = (s) => {
    setEditingSubject(s)
    setSubjectForm({ name: s.name, code: s.code ?? '', default_coefficient: s.default_coefficient ?? 1 })
  }

  const saveSubject = async (e) => {
    e.preventDefault()
    await updateSubject(editingSubject.id, {
      name: subjectForm.name.trim(), code: subjectForm.code.trim() || null,
      default_coefficient: Number(subjectForm.default_coefficient) || 1,
    })
    toast.success('Matière mise à jour')
    setEditingSubject(null)
    refresh()
  }

  const removeSubject = async (s) => {
    if (!window.confirm(`Supprimer « ${s.name} » du catalogue ? Elle sera retirée de toutes les classes.`)) return
    await deleteSubject(s.id)
    toast.success('Matière supprimée')
    refresh()
  }

  if (classes.isLoading || subjects.isLoading || links.isLoading) return <Spinner />

  return (
    <div>
      <PageHeader
        title="Matières"
        description="Chaque école a son organisation : choisis la classe, puis définis le nom, le code et le coefficient de sa matière."
        actions={<button onClick={openCreate} className="btn-primary"><Plus size={16} /> Ajouter une matière</button>}
      />

      <div className="flex gap-2 mb-5">
        {[['classes', 'Par classe'], ['catalogue', 'Catalogue global']].map(([key, label]) => (
          <button key={key} onClick={() => setTab(key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium ${tab === key ? 'bg-brand-700 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'classes' ? (
        <>
          <div className="card p-4 mb-5 flex flex-wrap items-center gap-3">
            <div>
              <label className="label">Classe</label>
              <select className="input w-64" value={selectedClass} onChange={e => setSelectedClass(e.target.value)}>
                <option value="all">Toutes les classes</option>
                {classes.data?.map(c => <option key={c.id} value={c.id}>{c.name} · {levelLabel(c)}</option>)}
              </select>
            </div>
            <p className="text-sm text-slate-500 ml-auto">{visibleLinks.length} matière{visibleLinks.length > 1 ? 's' : ''}</p>
          </div>

          <div className="card overflow-hidden">
            {visibleLinks.length ? (
              <table className="w-full">
                <thead><tr>
                  <th className="table-th">Classe</th>
                  <th className="table-th">Matière</th>
                  <th className="table-th">Code</th>
                  <th className="table-th text-center">Coefficient</th>
                  <th className="table-th text-right">Actions</th>
                </tr></thead>
                <tbody>
                  {visibleLinks.map(l => (
                    <tr key={l.id} className="hover:bg-slate-50">
                      <td className="table-td font-medium">{classById[l.class_id]?.name ?? l.class_id}</td>
                      <td className="table-td">
                        <div className="flex items-center gap-2">
                          <BookMarked size={15} className="text-brand-700" />
                          <span className="font-medium text-slate-900">{subjectById[l.subject_id]?.name ?? l.subject_id}</span>
                        </div>
                      </td>
                      <td className="table-td"><code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">{subjectById[l.subject_id]?.code ?? '—'}</code></td>
                      <td className="table-td text-center font-semibold">{l.coefficient}</td>
                      <td className="table-td text-right">
                        <button onClick={() => { setEditingLink(l); setCoefValue(l.coefficient) }} className="btn-ghost p-1.5" title="Modifier le coefficient"><Pencil size={14} /></button>
                        <button onClick={() => unlink(l)} className="btn-ghost p-1.5 text-red-600" title="Retirer de la classe"><Trash2 size={14} /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <EmptyState icon={Link2} title="Aucune matière dans cette classe" description="Clique sur « Ajouter une matière » pour choisir une classe et créer sa première matière." />}
          </div>
        </>
      ) : (
        <div className="card overflow-hidden">
          {subjects.data?.length ? (
            <table className="w-full">
              <thead><tr>
                <th className="table-th">Nom</th><th className="table-th">Code</th>
                <th className="table-th">Coef. par défaut</th><th className="table-th">Classes</th>
                <th className="table-th text-right">Actions</th>
              </tr></thead>
              <tbody>
                {subjects.data.map(s => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="table-td font-medium text-slate-900">{s.name}</td>
                    <td className="table-td"><code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">{s.code ?? '—'}</code></td>
                    <td className="table-td">{s.default_coefficient}</td>
                    <td className="table-td">{links.data?.filter(l => l.subject_id === s.id).length ?? 0}</td>
                    <td className="table-td text-right">
                      <button onClick={() => openSubjectEdit(s)} className="btn-ghost p-1.5"><Pencil size={14} /></button>
                      <button onClick={() => removeSubject(s)} className="btn-ghost p-1.5 text-red-600"><Trash2 size={14} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <EmptyState icon={BookMarked} title="Catalogue vide" description="Ajoute une matière à une classe pour commencer." />}
        </div>
      )}

      {/* Ajout : 1) liste complète des classes  2) champs de la matière */}
      <Modal open={open} onClose={() => setOpen(false)} title="Ajouter une matière à une classe"
        footer={<>
          <button onClick={() => setOpen(false)} className="btn-secondary">Annuler</button>
          <button form="subject-create-form" type="submit" disabled={saving} className="btn-primary">Ajouter</button>
        </>}
      >
        <form id="subject-create-form" onSubmit={submit} className="space-y-4">
          <div className="p-3 rounded-lg bg-brand-50 border border-brand-100">
            <label className="label text-brand-900">1. Classe *</label>
            <select className="input" value={form.class_id} required
              onChange={e => setForm(f => ({ ...f, class_id: e.target.value, mode: 'new', existing_id: '' }))}>
              <option value="">— Choisir une classe —</option>
              {classes.data?.map(c => <option key={c.id} value={c.id}>{c.name} · {levelLabel(c)}</option>)}
            </select>
          </div>

          <div>
            <label className="label">2. Matière</label>
            {availableSubjects.length > 0 && (
              <div className="flex gap-2 mb-3">
                {[['new', 'Nouvelle matière'], ['existing', 'Choisir dans le catalogue']].map(([m, label]) => (
                  <button key={m} type="button" onClick={() => setForm(f => ({ ...f, mode: m }))}
                    className={`text-xs px-3 py-1.5 rounded-lg border ${form.mode === m ? 'bg-brand-700 text-white border-brand-700' : 'bg-white text-slate-600 border-slate-200'}`}>
                    {label}
                  </button>
                ))}
              </div>
            )}

            {form.mode === 'existing' ? (
              <div>
                <select className="input" value={form.existing_id} required
                  onChange={e => {
                    const s = subjectById[e.target.value]
                    setForm(f => ({ ...f, existing_id: e.target.value, coefficient: s?.default_coefficient ?? 1 }))
                  }}>
                  <option value="">— Choisir une matière —</option>
                  {availableSubjects.map(s => <option key={s.id} value={s.id}>{s.name}{s.code ? ` (${s.code})` : ''}</option>)}
                </select>
                <p className="text-xs text-slate-500 mt-1">Rattache une matière déjà créée à cette classe avec son propre coefficient.</p>
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="label">Nom *</label>
                  <input className="input" required value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Ex : Mathématiques" />
                </div>
                <div>
                  <label className="label">Code</label>
                  <input className="input" value={form.code} onChange={e => setForm(f => ({ ...f, code: e.target.value }))} placeholder="Ex : MATH, FR" />
                </div>
              </div>
            )}

            <div className="mt-3">
              <label className="label">Coefficient dans cette classe *</label>
              <input type="number" step="0.5" min="0.5" required className="input" value={form.coefficient}
                onChange={e => setForm(f => ({ ...f, coefficient: e.target.value }))} />
            </div>
          </div>
        </form>
      </Modal>

      <Modal open={!!editingLink} onClose={() => setEditingLink(null)} title="Modifier le coefficient"
        footer={<>
          <button onClick={() => setEditingLink(null)} className="btn-secondary">Annuler</button>
          <button form="coef-form" type="submit" className="btn-primary">Enregistrer</button>
        </>}
      >
        {editingLink && (
          <form id="coef-form" onSubmit={saveCoef}>
            <p className="text-sm text-slate-600 mb-3">
              <strong>{subjectById[editingLink.subject_id]?.name}</strong> · {classById[editingLink.class_id]?.name}
            </p>
            <label className="label">Coefficient</label>
            <input type="number" step="0.5" min="0.5" required className="input" value={coefValue} onChange={e => setCoefValue(e.target.value)} />
          </form>
        )}
      </Modal>

      <Modal open={!!editingSubject} onClose={() => setEditingSubject(null)} title="Modifier la matière"
        footer={<>
          <button onClick={() => setEditingSubject(null)} className="btn-secondary">Annuler</button>
          <button form="subject-edit-form" type="submit" className="btn-primary">Enregistrer</button>
        </>}
      >
        {editingSubject && (
          <form id="subject-edit-form" onSubmit={saveSubject} className="space-y-3">
            <div><label className="label">Nom</label><input className="input" required value={subjectForm.name} onChange={e => setSubjectForm(f => ({ ...f, name: e.target.value }))} /></div>
            <div><label className="label">Code</label><input className="input" value={subjectForm.code} onChange={e => setSubjectForm(f => ({ ...f, code: e.target.value }))} /></div>
            <div><label className="label">Coefficient par défaut</label><input type="number" step="0.5" min="0.5" className="input" value={subjectForm.default_coefficient} onChange={e => setSubjectForm(f => ({ ...f, default_coefficient: e.target.value }))} /></div>
          </form>
        )}
      </Modal>
    </div>
  )
}
