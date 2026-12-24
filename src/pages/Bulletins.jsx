import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Printer } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { isStudent } from '../lib/roles'
import { termsForLevel } from '../lib/terms'
import { getClasses, getClassSubjects, getGrades, getStudents, getStudentByProfileId, getSubjects } from '../lib/db'
import { buildClassReport, formatAverage, fullName, mention } from '../lib/reportCards'
import PageHeader from '../components/ui/PageHeader'
import Spinner from '../components/ui/Spinner'
import EmptyState from '../components/ui/EmptyState'

export default function Bulletins() {
  const { profile } = useAuth()
  const studentMode = isStudent(profile?.role)

  const classes = useQuery({ queryKey: ['classes'], queryFn: getClasses })
  const subjects = useQuery({ queryKey: ['subjects-list'], queryFn: getSubjects })
  const myStudent = useQuery({
    queryKey: ['my-student', profile?.id],
    enabled: studentMode,
    queryFn: () => getStudentByProfileId(profile.id),
  })

  const [classId, setClassId] = useState('')
  const [term, setTerm] = useState('')
  const [studentId, setStudentId] = useState('')

  useEffect(() => {
    if (studentMode && myStudent.data) setClassId(myStudent.data.class_id ?? '')
    else if (!classId && classes.data?.length) setClassId(classes.data[0].id)
  }, [studentMode, myStudent.data, classes.data, classId])

  const level = classes.data?.find(c => c.id === classId)?.level
  const termOptions = termsForLevel(level)
  useEffect(() => {
    if (!termOptions.some(t => t.value === term)) setTerm(termOptions[0]?.value ?? '')
  }, [level, term])

  const data = useQuery({
    queryKey: ['bulletin', classId, term],
    enabled: !!classId && !!term,
    queryFn: async () => {
      const [students, grades, classSubjects] = await Promise.all([
        getStudents(classId),
        getGrades({ classFilter: classId, termFilter: term }),
        getClassSubjects(classId),
      ])
      return { students, grades, classSubjects }
    },
  })

  const report = useMemo(() => data.data ? buildClassReport({
    ...data.data,
    subjects: subjects.data ?? [],
  }) : null, [data.data, subjects.data])

  useEffect(() => {
    if (studentMode && myStudent.data) setStudentId(myStudent.data.id)
    else if (!report?.rows.some(r => r.student.id === studentId)) setStudentId(report?.rows[0]?.student.id ?? '')
  }, [studentMode, myStudent.data, report, studentId])

  const card = report?.rows.find(r => r.student.id === studentId)
  const classInfo = classes.data?.find(c => c.id === classId)
  const period = termOptions.find(t => t.value === term)?.label ?? term
  const loading = classes.isLoading || subjects.isLoading || data.isLoading || (studentMode && myStudent.isLoading)

  return (
    <div>
      <PageHeader
        title="Bulletins"
        description="Relevé de notes pondéré par les coefficients de la classe, avec rang et mention."
        actions={card && <button onClick={() => window.print()} className="btn-primary print:hidden"><Printer size={16} /> Imprimer le bulletin</button>}
      />

      {!studentMode && (
        <div className="card p-4 mb-6 grid grid-cols-1 sm:grid-cols-3 gap-3 print:hidden">
          <div>
            <label className="label">Classe</label>
            <select className="input" value={classId} onChange={e => setClassId(e.target.value)}>
              {classes.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Période</label>
            <select className="input" value={term} onChange={e => setTerm(e.target.value)}>
              {termOptions.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Élève</label>
            <select className="input" value={studentId} onChange={e => setStudentId(e.target.value)}>
              {report?.rows.map(r => <option key={r.student.id} value={r.student.id}>{fullName(r.student)}</option>)}
            </select>
          </div>
        </div>
      )}

      {loading ? <Spinner /> : !card ? (
        <EmptyState title="Aucun bulletin à afficher" description="Sélectionne une classe, une période et un élève." />
      ) : (
        <div id="print-card" className="card p-6 sm:p-10 max-w-3xl mx-auto print:border-0 print:shadow-none">
          <div className="text-center border-b-2 border-brand-800 pb-5 mb-6">
            <p className="text-xs uppercase tracking-widest text-brand-700 font-semibold">République · Ministère de l'Éducation</p>
            <h2 className="text-2xl font-bold text-slate-900 mt-1">BULLETIN DE NOTES</h2>
            <p className="text-sm text-slate-600 mt-1">Année scolaire 2025–2026 · {period}</p>
          </div>

          <div className="grid grid-cols-2 gap-4 text-sm mb-6">
            <div><span className="text-slate-500">Élève :</span> <strong>{fullName(card.student)}</strong></div>
            <div><span className="text-slate-500">Matricule :</span> <strong>{card.student.matricule ?? '—'}</strong></div>
            <div><span className="text-slate-500">Classe :</span> <strong>{classInfo?.name ?? '—'}</strong></div>
            <div><span className="text-slate-500">Effectif :</span> <strong>{report.total} élèves</strong></div>
          </div>

          <table className="w-full text-sm">
            <thead>
              <tr>
                <th className="table-th">Matière</th>
                <th className="table-th text-center">Coef.</th>
                <th className="table-th">Évaluations</th>
                <th className="table-th text-right">Moyenne</th>
              </tr>
            </thead>
            <tbody>
              {card.subjectRows.length ? card.subjectRows.map(r => (
                <tr key={r.subject_id}>
                  <td className="table-td font-medium">{r.name}</td>
                  <td className="table-td text-center">{r.coef}</td>
                  <td className="table-td text-slate-600">{r.count} note{r.count > 1 ? 's' : ''}</td>
                  <td className="table-td text-right font-semibold">{formatAverage(r.average)}</td>
                </tr>
              )) : (
                <tr><td colSpan={4} className="table-td text-slate-500 italic">Aucune note enregistrée pour cette période.</td></tr>
              )}
            </tbody>
          </table>

          <div className="grid grid-cols-3 gap-4 mt-6 p-4 rounded-lg bg-slate-50 border border-slate-200 text-center">
            <div>
              <p className="text-xs uppercase text-slate-500">Moyenne générale</p>
              <p className="text-2xl font-bold text-brand-800">{formatAverage(card.general)} / 20</p>
            </div>
            <div>
              <p className="text-xs uppercase text-slate-500">Rang</p>
              <p className="text-2xl font-bold text-slate-800">{card.rank ? `${card.rank}e / ${report.total}` : '—'}</p>
            </div>
            <div>
              <p className="text-xs uppercase text-slate-500">Mention</p>
              <p className="text-xl font-semibold text-brand-700">{mention(card.general)}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-10 mt-12 text-xs text-slate-500">
            <div className="border-t border-slate-300 pt-2">Signature du professeur principal</div>
            <div className="border-t border-slate-300 pt-2 text-right">Visa de la direction</div>
          </div>
        </div>
      )}
    </div>
  )
}
