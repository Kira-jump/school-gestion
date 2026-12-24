import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download } from 'lucide-react'
import {
  getAttendanceByClass, getClasses, getClassSubjects, getGrades, getStudents, getSubjects,
} from '../lib/db'
import { buildClassReport, formatAverage, fullName } from '../lib/reportCards'
import { attendanceStats, downloadCsv, gradeDistribution, overallAverage } from '../lib/stats'
import { termsForLevel } from '../lib/terms'
import PageHeader from '../components/ui/PageHeader'
import Spinner from '../components/ui/Spinner'
import EmptyState from '../components/ui/EmptyState'

const Bars = ({ items, color = 'bg-brand-600' }) => {
  const max = Math.max(1, ...items.map(i => i.count))
  return (
    <div className="space-y-2">
      {items.map(i => (
        <div key={i.label} className="flex items-center gap-3 text-xs">
          <span className="w-14 text-slate-600 font-medium shrink-0">{i.label}</span>
          <div className="flex-1 h-4 rounded bg-slate-100 overflow-hidden">
            <div className={`h-full ${color} rounded`} style={{ width: `${(i.count / max) * 100}%` }} />
          </div>
          <span className="w-8 text-right font-semibold text-slate-700">{i.count}</span>
        </div>
      ))}
    </div>
  )
}

export default function Reports() {
  const classes = useQuery({ queryKey: ['classes'], queryFn: getClasses })
  const subjects = useQuery({ queryKey: ['subjects-list'], queryFn: getSubjects })
  const [classId, setClassId] = useState('')
  const [term, setTerm] = useState('')

  const level = classes.data?.find(c => c.id === classId)?.level
  const termOptions = termsForLevel(level)

  const data = useQuery({
    queryKey: ['reports', classId, term],
    queryFn: async () => {
      const [students, grades, classSubjects, attendance] = await Promise.all([
        getStudents(classId || null),
        getGrades({ ...(classId ? { classFilter: classId } : {}), ...(term ? { termFilter: term } : {}) }),
        classId ? getClassSubjects(classId) : Promise.resolve([]),
        classId ? getAttendanceByClass(classId) : Promise.resolve([]),
      ])
      return { students, grades, classSubjects, attendance }
    },
  })

  const report = useMemo(() => data.data ? buildClassReport({
    ...data.data, subjects: subjects.data ?? [],
  }) : null, [data.data, subjects.data])

  const dist = useMemo(() => gradeDistribution(data.data?.grades), [data.data?.grades])
  const att = useMemo(() => attendanceStats(data.data?.attendance), [data.data?.attendance])
  const avg = useMemo(() => overallAverage(data.data?.grades), [data.data?.grades])

  const exportGrades = () => downloadCsv('notes.csv', data.data?.grades ?? [], [
    { label: 'Élève', get: g => fullName(data.data?.students.find(s => s.id === g.student_id)) },
    { label: 'Classe', key: 'class_id' },
    { label: 'Matière', get: g => subjects.data?.find(s => s.id === g.subject_id)?.name ?? g.subject_id },
    { label: 'Période', key: 'term' },
    { label: 'Date', key: 'date' },
    { label: 'Note', key: 'value' },
    { label: 'Coefficient', key: 'coefficient' },
  ])

  const exportRanking = () => downloadCsv('classement.csv', report?.ranked ?? [], [
    { label: 'Rang', get: r => r.rank },
    { label: 'Élève', get: r => fullName(r.student) },
    { label: 'Matricule', get: r => r.student.matricule },
    { label: 'Moyenne', get: r => formatAverage(r.general) },
  ])

  if (classes.isLoading || subjects.isLoading || data.isLoading) return <Spinner />

  return (
    <div>
      <PageHeader
        title="Rapports & statistiques"
        description="Analyse des moyennes, distribution des notes, présences et exports CSV."
        actions={[
          <button key="g" onClick={exportGrades} className="btn-secondary"><Download size={16} /> Notes CSV</button>,
          <button key="r" onClick={exportRanking} className="btn-secondary"><Download size={16} /> Classement CSV</button>,
        ]}
      />

      <div className="card p-4 mb-6 flex flex-wrap items-end gap-3">
        <div>
          <label className="label">Classe</label>
          <select className="input w-52" value={classId} onChange={e => { setClassId(e.target.value); setTerm('') }}>
            <option value="">Toute l'école</option>
            {classes.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Période</label>
          <select className="input w-48" value={term} onChange={e => setTerm(e.target.value)}>
            <option value="">Toutes</option>
            {termOptions.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[
          ['Moyenne générale', avg === null ? '—' : formatAverage(avg)],
          ['Évaluations', data.data?.grades.length ?? 0],
          ['Élèves', data.data?.students.length ?? 0],
          ['Taux de présence', att.rate === null ? '—' : `${att.rate} %`],
        ].map(([label, value]) => (
          <div key={label} className="card p-5">
            <p className="text-xs uppercase tracking-wider text-slate-500">{label}</p>
            <p className="text-2xl font-bold text-brand-800 mt-1">{value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card p-5">
          <h3 className="font-semibold text-slate-900 mb-4">Distribution des notes</h3>
          <Bars items={dist} color="bg-brand-600" />
        </div>
        <div className="card p-5">
          <h3 className="font-semibold text-slate-900 mb-4">Présences {classId ? '' : '(sélectionne une classe)'}</h3>
          <Bars items={[
            { label: 'Présents', count: att.present },
            { label: 'Absents', count: att.absent },
            { label: 'Retards', count: att.late },
            { label: 'Justifiés', count: att.justified },
          ]} color="bg-emerald-500" />
        </div>
      </div>

      {report?.ranked.length ? (
        <div className="card overflow-hidden mt-6">
          <div className="p-4 border-b border-slate-100"><h3 className="font-semibold text-slate-900">Classement</h3></div>
          <table className="w-full">
            <thead><tr>
              <th className="table-th">Rang</th><th className="table-th">Élève</th>
              <th className="table-th">Classe</th><th className="table-th text-right">Moyenne</th>
            </tr></thead>
            <tbody>
              {report.ranked.slice(0, 20).map(r => (
                <tr key={r.student.id}>
                  <td className="table-td font-semibold text-brand-700">{r.rank}e</td>
                  <td className="table-td font-medium">{fullName(r.student)}</td>
                  <td className="table-td">{classes.data?.find(c => c.id === r.student.class_id)?.name ?? '—'}</td>
                  <td className="table-td text-right font-semibold">{formatAverage(r.general)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <EmptyState title="Pas encore de moyennes" description="Saisis des notes pour voir le classement." />}
    </div>
  )
}
