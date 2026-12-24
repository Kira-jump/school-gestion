import { useEffect, useMemo, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Printer, Trash2 } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { useToast } from '../contexts/ToastContext'
import { isPedagogy, isTeacher } from '../lib/roles'
import { useMyClasses } from '../lib/useMyClasses'
import {
  addScheduleEntry, deleteScheduleEntry, getClasses, getScheduleEntries,
  getSubjects, getTeacherByProfileId, getTeachers,
} from '../lib/db'
import { DAYS, detectConflicts, groupByDay, toMinutes } from '../lib/schedule'
import { fullName } from '../lib/reportCards'
import PageHeader from '../components/ui/PageHeader'
import Spinner from '../components/ui/Spinner'
import Modal from '../components/ui/Modal'

export default function Schedule() {
  const qc = useQueryClient()
  const toast = useToast()
  const { profile } = useAuth()
  const canEdit = isPedagogy(profile?.role)
  const teacherMode = isTeacher(profile?.role)
  const classes = useMyClasses()

  const myTeacher = useQuery({
    queryKey: ['my-teacher', profile?.id],
    enabled: teacherMode,
    queryFn: () => getTeacherByProfileId(profile.id),
  })

  const allClasses = useQuery({ queryKey: ['classes'], queryFn: getClasses, enabled: !teacherMode })
  const subjects = useQuery({ queryKey: ['subjects-list'], queryFn: getSubjects })
  const teachers = useQuery({ queryKey: ['teachers'], queryFn: getTeachers })

  const [view, setView] = useState('class')
  const [classId, setClassId] = useState('')
  const [teacherId, setTeacherId] = useState('')
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({ day: 'lundi', start: '08:00', end: '09:00', subject_id: '', teacher_id: '', room: '' })

  useEffect(() => {
    if (teacherMode && myTeacher.data) { setView('teacher'); setTeacherId(myTeacher.data.id) }
    else if (!classId && classes.data?.length) setClassId(classes.data[0].id)
  }, [teacherMode, myTeacher.data, classes.data, classId])

  const filter = view === 'teacher'
    ? { teacherId: teacherMode ? myTeacher.data?.id : teacherId }
    : { classId }

  const entries = useQuery({
    queryKey: ['schedule', view, filter.teacherId ?? filter.classId],
    enabled: !!(filter.teacherId || filter.classId),
    queryFn: () => getScheduleEntries(filter),
  })

  // En vue prof, on n'affiche que les cours de SES classes (cohérent avec les règles Firestore à venir).
  const visible = useMemo(() => {
    let list = entries.data ?? []
    if (teacherMode && !view.startsWith('teacher')) {
      const allowed = new Set(classes.data?.map(c => c.id) ?? [])
      list = list.filter(e => allowed.has(e.class_id))
    }
    return list
  }, [entries.data, teacherMode, view, classes.data])

  const byDay = useMemo(() => groupByDay(visible), [visible])
  const subjectById = useMemo(() => Object.fromEntries((subjects.data ?? []).map(s => [s.id, s])), [subjects.data])
  const teacherById = useMemo(() => Object.fromEntries((teachers.data ?? []).map(t => [t.id, t])), [teachers.data])
  const classById = useMemo(() => Object.fromEntries((classes.data ?? allClasses.data ?? []).map(c => [c.id, c])), [classes.data, allClasses.data])

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const submit = async (e) => {
    e.preventDefault()
    const targetClass = view === 'teacher' ? null : classId
    const targetTeacher = view === 'teacher' ? (teacherMode ? myTeacher.data?.id : teacherId) : (form.teacher_id || null)
    if (!targetClass && !targetTeacher) { toast.error('Choisis une classe ou un professeur.'); return }
    if (toMinutes(form.end) <= toMinutes(form.start)) { toast.error('L\'heure de fin doit être après le début.'); return }
    if (!form.subject_id) { toast.error('Choisis une matière.'); return }

    const candidate = { ...form, class_id: targetClass, teacher_id: targetTeacher }
    const conflicts = detectConflicts(candidate, visible)
    if (conflicts.length) {
      toast.error(`Conflit : ${subjectById[conflicts[0].subject_id]?.name ?? 'un cours'} occupe déjà ce créneau.`)
      return
    }
    setSaving(true)
    try {
      await addScheduleEntry({
        class_id: targetClass,
        teacher_id: targetTeacher,
        subject_id: form.subject_id,
        day: form.day,
        start: form.start,
        end: form.end,
        room: form.room || null,
      })
      toast.success('Cours ajouté à l\'emploi du temps')
      setOpen(false)
      qc.invalidateQueries({ queryKey: ['schedule'] })
    } catch (err) { toast.error(err.message) } finally { setSaving(false) }
  }

  const remove = async (id) => {
    if (!window.confirm('Supprimer ce cours ?')) return
    await deleteScheduleEntry(id)
    qc.invalidateQueries({ queryKey: ['schedule'] })
  }

  if (classes.isLoading || subjects.isLoading || (teacherMode && myTeacher.isLoading)) return <Spinner />

  return (
    <div>
      <PageHeader
        title="Emplois du temps"
        description="Grille hebdomadaire par classe ou par enseignant, avec détection des conflits."
        actions={<>
          <button onClick={() => window.print()} className="btn-secondary print:hidden"><Printer size={16} /> Imprimer</button>
          {canEdit && <button onClick={() => setOpen(true)} className="btn-primary print:hidden"><Plus size={16} /> Ajouter un cours</button>}
        </>}
      />

      <div className="card p-4 mb-6 flex flex-wrap items-end gap-3 print:hidden">
        {!teacherMode && (
          <div>
            <label className="label">Vue</label>
            <select className="input w-44" value={view} onChange={e => setView(e.target.value)}>
              <option value="class">Par classe</option>
              <option value="teacher">Par professeur</option>
            </select>
          </div>
        )}
        {view === 'class' ? (
          <div>
            <label className="label">Classe</label>
            <select className="input w-52" value={classId} onChange={e => setClassId(e.target.value)}>
              {classes.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        ) : (
          <div>
            <label className="label">Professeur</label>
            <select className="input w-56" value={teacherMode ? myTeacher.data?.id : teacherId}
              disabled={teacherMode} onChange={e => setTeacherId(e.target.value)}>
              {teachers.data?.map(t => <option key={t.id} value={t.id}>{fullName(t)}</option>)}
            </select>
          </div>
        )}
        <p className="text-sm text-slate-500 ml-auto">{visible.length} cours affichés</p>
      </div>

      <div id="print-card" className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {DAYS.map(d => (
          <div key={d.value} className="card overflow-hidden">
            <div className="px-4 py-2.5 bg-brand-800 text-white font-semibold text-sm">{d.label}</div>
            {byDay[d.value]?.length ? (
              <div className="divide-y divide-slate-100">
                {byDay[d.value].map(e => (
                  <div key={e.id} className="p-3 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-brand-700">{e.start} – {e.end}</p>
                      <p className="font-medium text-slate-900 truncate">{subjectById[e.subject_id]?.name ?? 'Matière supprimée'}</p>
                      <p className="text-xs text-slate-500 truncate">
                        {view === 'teacher' ? classById[e.class_id]?.name : (teacherById[e.teacher_id] ? fullName(teacherById[e.teacher_id]) : '—')}
                        {e.room ? ` · ${e.room}` : ''}
                      </p>
                    </div>
                    {canEdit && <button onClick={() => remove(e.id)} className="btn-ghost p-1 text-red-500 print:hidden" title="Supprimer"><Trash2 size={14} /></button>}
                  </div>
                ))}
              </div>
            ) : <p className="p-4 text-sm text-slate-400 italic">Aucun cours</p>}
          </div>
        ))}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Ajouter un cours">
        <form onSubmit={submit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Jour</label>
              <select className="input" value={form.day} onChange={e => set('day', e.target.value)}>
                {DAYS.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
              </select>
            </div>
            <div><label className="label">Salle (optionnel)</label><input className="input" value={form.room} onChange={e => set('room', e.target.value)} placeholder="Salle 1" /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="label">Début</label><input type="time" className="input" value={form.start} onChange={e => set('start', e.target.value)} required /></div>
            <div><label className="label">Fin</label><input type="time" className="input" value={form.end} onChange={e => set('end', e.target.value)} required /></div>
          </div>
          <div><label className="label">Matière</label>
            <select className="input" value={form.subject_id} onChange={e => set('subject_id', e.target.value)} required>
              <option value="">— Choisir —</option>
              {subjects.data?.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          {view === 'class' && (
            <div><label className="label">Professeur (optionnel)</label>
              <select className="input" value={form.teacher_id} onChange={e => set('teacher_id', e.target.value)}>
                <option value="">— Non affecté —</option>
                {teachers.data?.map(t => <option key={t.id} value={t.id}>{fullName(t)}</option>)}
              </select>
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpen(false)} className="btn-secondary">Annuler</button>
            <button type="submit" disabled={saving} className="btn-primary">Ajouter</button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
