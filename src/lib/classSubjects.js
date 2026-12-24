import { buildCoefMap } from './averages'

// Matières réellement rattachées à une classe, avec leur code et leur coefficient propre.
export const classSubjectColumns = (classSubjects = [], subjects = [], allowedIds = null) => {
  const coefs = buildCoefMap(classSubjects)
  const allowed = allowedIds ? new Set(allowedIds) : null
  return subjects
    .filter(s => coefs.has(s.id) && (!allowed || allowed.has(s.id)))
    .map(s => ({ ...s, coefficient: coefs.get(s.id) }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

export const subjectOptionLabel = (s) =>
  `${s.name}${s.code ? ` (${s.code})` : ''} · coef ${s.coefficient ?? s.default_coefficient ?? 1}`
