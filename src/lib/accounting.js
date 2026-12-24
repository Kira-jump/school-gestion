import { LEVELS } from './levels'

export const PAYMENT_METHODS = ['Espèces', 'Mobile Money', 'Virement', 'Chèque']

export const formatMoney = (n) => `${new Intl.NumberFormat('fr-FR').format(Number(n) || 0)} FCFA`

// Un barème peut être global (level vide) ou propre à un niveau.
export const feesForLevel = (level, feeTypes = []) =>
  feeTypes.filter(f => f.active !== false && (!f.level || f.level === level))

export const computeStudentBalance = (studentId, level, feeTypes = [], payments = []) => {
  const due = feesForLevel(level, feeTypes).reduce((n, f) => n + (Number(f.amount) || 0), 0)
  const mine = payments.filter(p => p.student_id === studentId)
  const paid = mine.reduce((n, p) => n + (Number(p.amount) || 0), 0)
  return { due, paid, balance: due - paid, payments: mine }
}

export const accountingSummary = (students = [], classes = [], feeTypes = [], payments = []) => {
  const levelById = Object.fromEntries(classes.map(c => [c.id, c.level]))
  const expected = students.reduce((n, s) => n + feesForLevel(levelById[s.class_id], feeTypes)
    .reduce((m, f) => m + (Number(f.amount) || 0), 0), 0)
  const collected = payments.reduce((n, p) => n + (Number(p.amount) || 0), 0)
  return { expected, collected, remaining: expected - collected }
}

export const nextReceiptNo = (payments = []) => {
  const max = payments.reduce((n, p) => Math.max(n, Number(String(p.receipt_no ?? '').replace(/\D/g, '')) || 0), 0)
  return `REC-${String(max + 1).padStart(4, '0')}`
}

export const levelLabel = (v) => LEVELS.find(l => l.value === v)?.label ?? 'Tous niveaux'
