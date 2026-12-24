import { weightedAverage } from './averages'

export const gradeDistribution = (grades = [], step = 2) => {
  const buckets = []
  for (let from = 0; from < 20; from += step) {
    buckets.push({ label: `${from}–${Math.min(from + step, 20)}`, from, to: Math.min(from + step, 20), count: 0 })
  }
  for (const g of grades) {
    const v = Number(g.value)
    if (Number.isNaN(v)) continue
    const b = buckets[Math.min(Math.floor(v / step), buckets.length - 1)]
    if (v >= 0 && v <= 20 && b) b.count++
  }
  return buckets
}

export const attendanceStats = (records = []) => {
  const byStatus = { present: 0, absent: 0, late: 0, justified: 0 }
  for (const r of records) {
    if (r.status in byStatus) byStatus[r.status]++
  }
  const total = records.length
  return { ...byStatus, total, rate: total ? Math.round((byStatus.present / total) * 100) : null }
}

export const overallAverage = (grades = []) => weightedAverage(grades)

const csvCell = (v) => {
  const s = String(v ?? '')
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export const toCsv = (rows = [], columns = []) => [
  columns.map(c => csvCell(c.label)).join(';'),
  ...rows.map(r => columns.map(c => csvCell(typeof c.get === 'function' ? c.get(r) : r[c.key])).join(';')),
].join('\r\n')

export const downloadCsv = (filename, rows, columns) => {
  const blob = new Blob(['\uFEFF' + toCsv(rows, columns)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
