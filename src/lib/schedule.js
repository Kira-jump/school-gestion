export const DAYS = [
  { value: 'lundi', label: 'Lundi' },
  { value: 'mardi', label: 'Mardi' },
  { value: 'mercredi', label: 'Mercredi' },
  { value: 'jeudi', label: 'Jeudi' },
  { value: 'vendredi', label: 'Vendredi' },
  { value: 'samedi', label: 'Samedi' },
]

export const toMinutes = (hhmm) => {
  const [h, m] = String(hhmm ?? '').split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

export const overlaps = (a, b) =>
  a.day === b.day && toMinutes(a.start) < toMinutes(b.end) && toMinutes(b.start) < toMinutes(a.end)

// Conflit si la même classe ou le même prof est déjà occupé sur le même créneau.
export const detectConflicts = (candidate, entries = []) =>
  entries.filter(e => e.id !== candidate.id && overlaps(candidate, e) && (
    e.class_id === candidate.class_id ||
    (candidate.teacher_id && e.teacher_id === candidate.teacher_id)
  ))

export const sortEntries = (entries = []) =>
  [...entries].sort((a, b) =>
    DAYS.findIndex(d => d.value === a.day) - DAYS.findIndex(d => d.value === b.day) ||
    toMinutes(a.start) - toMinutes(b.start))

export const groupByDay = (entries = []) =>
  Object.fromEntries(DAYS.map(d => [d.value, sortEntries(entries).filter(e => e.day === d.value)]))
