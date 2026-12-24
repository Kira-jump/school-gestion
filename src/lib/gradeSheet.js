import { weightedAverage } from './averages'

export const cellKey = (studentId, subjectId) => `${studentId}|${subjectId}`

// Indexe les notes d'une période par case élève|matière.
// Une note « source: sheet » (fiche de notes) prime ; sinon on affiche la moyenne pondérée
// des évaluations saisies par les professeurs (devoir, composition, interrogation, TP…).
export const indexSheetGrades = (grades = []) => {
  const map = new Map()
  for (const g of grades) {
    const k = cellKey(g.student_id, g.subject_id)
    if (!map.has(k)) map.set(k, { sheet: null, others: [] })
    const cell = map.get(k)
    if (g.source === 'sheet') cell.sheet = g
    else cell.others.push(g)
  }
  for (const cell of map.values()) {
    cell.value = cell.sheet ? Number(cell.sheet.value) : weightedAverage(cell.others)
  }
  return map
}

export const formatCellValue = (v) =>
  v === null || v === undefined ? '' : String(Math.round(v * 100) / 100)
