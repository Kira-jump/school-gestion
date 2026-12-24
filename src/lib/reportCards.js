import { buildCoefMap, computeAverages } from './averages'

// Construit les bulletins de toute une classe à partir des notes d'une période.
export const buildClassReport = ({ grades = [], students = [], subjects = [], classSubjects = [] }) => {
  const coefMap = buildCoefMap(classSubjects)
  const byStudent = new Map()
  for (const g of grades) {
    if (!byStudent.has(g.student_id)) byStudent.set(g.student_id, [])
    byStudent.get(g.student_id).push(g)
  }

  const rows = students.map(student => {
    const { rows: subjectRows, general } = computeAverages(byStudent.get(student.id) ?? [], subjects, coefMap)
    return { student, subjectRows, general, rank: null }
  })

  const ranked = rows.filter(r => r.general !== null).sort((a, b) => b.general - a.general)
  ranked.forEach((r, i) => { r.rank = i + 1 })
  return { rows, ranked, total: ranked.length }
}

export const formatAverage = (v) => v === null || v === undefined ? '—' : Number(v).toFixed(2).replace('.', ',')

export const mention = (avg) => {
  if (avg === null || avg === undefined) return '—'
  if (avg >= 16) return 'Très bien'
  if (avg >= 14) return 'Bien'
  if (avg >= 12) return 'Assez bien'
  if (avg >= 10) return 'Passable'
  return 'Insuffisant'
}

export const fullName = (s) => [s?.first_name, s?.last_name].filter(Boolean).join(' ') || '—'
