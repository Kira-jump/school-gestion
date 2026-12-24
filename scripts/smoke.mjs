// Tests rapides du socle local : `npm run smoke` (aucun serveur ni DB requise).
import assert from 'node:assert/strict'
import * as fs from '../src/lib/demo/firestore.js'
import * as au from '../src/lib/demo/auth.js'
import { weightedAverage, computeAverages } from '../src/lib/averages.js'
import { canAccess } from '../src/lib/access.js'
import { termsForLevel } from '../src/lib/terms.js'
import { createUserAccount, matriculeToEmail } from '../src/lib/accounts.js'
import { classSubjectColumns, subjectOptionLabel } from '../src/lib/classSubjects.js'
import { cellKey, formatCellValue, indexSheetGrades } from '../src/lib/gradeSheet.js'
import { buildClassReport, formatAverage, mention } from '../src/lib/reportCards.js'
import { accountingSummary, computeStudentBalance, feesForLevel, nextReceiptNo } from '../src/lib/accounting.js'
import { detectConflicts, overlaps, toMinutes } from '../src/lib/schedule.js'
import { attendanceStats, gradeDistribution, toCsv } from '../src/lib/stats.js'
import {
  addPayment, addScheduleEntry, createFeeType, createSubject, deletePayment, deleteScheduleEntry,
  getAttendanceByClass, getClassSubjects, getFeeTypes, getGrades, getPayments,
  getScheduleEntries, getSheetGrades, getStudents, removeClassSubject, setClassSubject, saveGradeSheet,
} from '../src/lib/db.js'

const mem = new Map()
globalThis.localStorage = {
  getItem: k => mem.get(k) ?? null,
  setItem: (k, v) => mem.set(k, v),
  removeItem: k => mem.delete(k),
}

const db = fs.getFirestore()
const auth = au.getAuth()

// Auth
const cred = await au.signInWithEmailAndPassword(auth, 'fondateur@ecole.local', 'demo1234')
assert.equal(cred.user.uid, 'demo-fondateur')
assert.equal(auth.currentUser.uid, 'demo-fondateur')
await assert.rejects(() => au.signInWithEmailAndPassword(auth, 'fondateur@ecole.local', 'mauvais'))
await au.signOut(auth)
assert.equal(auth.currentUser, null)

// Lecture / requêtes
const classes = await fs.getDocs(fs.query(fs.collection(db, 'classes'), fs.orderBy('name')))
assert.deepEqual(classes.docs.map(d => d.id), ['2nde-a', '6e-a', 'ce2-a'])
const sixieme = await fs.getDocs(fs.query(fs.collection(db, 'students'), fs.where('class_id', '==', '6e-a')))
assert.equal(sixieme.size, 3)
const inClasses = await fs.getDocs(fs.query(fs.collection(db, 'students'), fs.where('class_id', 'in', ['ce2-a', '2nde-a'])))
assert.equal(inClasses.size, 1)
assert.equal((await fs.getCountFromServer(fs.collection(db, 'students'))).data().count, 4)

// Écriture, fusion, lots, timestamps
const ann = await fs.getDoc(fs.doc(db, 'announcements', 'a-1'))
assert.equal(ann.data().created_at.toDate().toISOString().slice(0, 10), new Date().toISOString().slice(0, 10))
await fs.setDoc(fs.doc(db, 'classes', 'ce2-a'), { name: 'CE2 A' }, { merge: true })
assert.equal((await fs.getDoc(fs.doc(db, 'classes', 'ce2-a'))).data().level, 'primaire')

const batch = fs.writeBatch()
batch.set(fs.doc(fs.collection(db, 'grades')), { value: 10, created_at: fs.serverTimestamp() })
batch.update(fs.doc(db, 'teachers', 'demo-prof'), { class_ids: fs.arrayUnion('ce2-a') })
await batch.commit()
assert.deepEqual((await fs.getDoc(fs.doc(db, 'teachers', 'demo-prof'))).data().class_ids, ['6e-a', 'ce2-a'])

// Règles métier pures
assert.equal(weightedAverage([{ value: 10, coefficient: 1 }, { value: 20, coefficient: 3 }]), 17.5)
assert.equal(computeAverages([], []).general, null)
assert.equal(canAccess('fondateur', 'users'), true)
assert.equal(canAccess('professeur', 'users'), false)
assert.deepEqual(termsForLevel('primaire').map(t => t.value), ['trimestre_1', 'trimestre_2', 'trimestre_3'])

// Bulletins
const report = buildClassReport({
  students: [{ id: 'a' }, { id: 'b' }],
  grades: [
    { student_id: 'a', subject_id: 'maths', value: 16, coefficient: 4 },
    { student_id: 'b', subject_id: 'maths', value: 10, coefficient: 4 },
  ],
  subjects: [{ id: 'maths', name: 'Mathématiques' }],
  classSubjects: [{ subject_id: 'maths', coefficient: 4 }],
})
assert.equal(report.ranked[0].student.id, 'a')
assert.equal(report.ranked[0].general, 16)
assert.equal(formatAverage(12.5), '12,50')
assert.equal(mention(16), 'Très bien')

// Comptabilité
const fees = [{ name: 'Scolarité', amount: 20000, level: null, active: true }, { name: 'Cantine', amount: 5000, level: 'primaire', active: true }]
assert.equal(feesForLevel('college', fees).length, 1)
assert.equal(computeStudentBalance('a', 'primaire', fees, [{ student_id: 'a', amount: 10000 }]).balance, 15000)
assert.equal(accountingSummary([{ id: 'a', class_id: 'c' }], [{ id: 'c', level: 'primaire' }], fees, []).expected, 25000)
assert.equal(nextReceiptNo([{ receipt_no: 'REC-0007' }]), 'REC-0008')

// Emplois du temps
assert.equal(toMinutes('09:30'), 570)
assert.equal(overlaps({ day: 'lundi', start: '08:00', end: '09:00' }, { day: 'lundi', start: '08:30', end: '09:30' }), true)
assert.equal(detectConflicts(
  { id: 'new', day: 'lundi', start: '08:00', end: '09:00', class_id: '6e-a', teacher_id: 'p1' },
  [{ id: 'old', day: 'lundi', start: '08:30', end: '09:30', class_id: '6e-a', teacher_id: 'p2' }]
).length, 1)

// Statistiques & CSV
assert.equal(gradeDistribution([{ value: 1 }, { value: 15 }, { value: 19 }])[0].count, 1)
assert.equal(attendanceStats([{ status: 'present' }, { status: 'absent' }, { status: 'present' }]).rate, 67)
assert.equal(toCsv([{ a: 'x;y' }], [{ label: 'A', key: 'a' }]), 'A\r\n"x;y"')

// Couche db.js réelle contre le backend démo (alias Firebase dans package.json)
assert.equal((await getStudents('6e-a')).length, 3)
assert.equal((await getGrades({ classFilter: '6e-a', termFilter: 'semestre_1' })).length, 3)
assert.equal((await getClassSubjects('6e-a')).length, 4)
assert.equal((await getAttendanceByClass('6e-a')).length, 1)
await createFeeType({ name: 'Uniforme', amount: 8000, level: 'college', active: true })
assert.ok((await getFeeTypes()).some(f => f.name === 'Uniforme'))
const payId = (await addPayment({ student_id: 's-002', class_id: '6e-a', amount: 5000, date: '2026-12-24', method: 'Espèces' })).id
assert.ok((await getPayments({ classId: '6e-a' })).some(p => p.id === payId))
await deletePayment(payId)
const seId = (await addScheduleEntry({ class_id: '6e-a', day: 'vendredi', start: '10:00', end: '11:00', subject_id: 'sciences' })).id
assert.ok((await getScheduleEntries({ classId: '6e-a' })).some(e => e.id === seId))
await deleteScheduleEntry(seId)

// Ajout d'une matière à une classe (classe → nom/code/coef)
const newSubject = await createSubject({ name: 'Informatique', code: 'INFO', default_coefficient: 3 })
await setClassSubject('6e-a', newSubject.id, 3)
assert.equal((await getClassSubjects('6e-a')).find(l => l.subject_id === newSubject.id)?.coefficient, 3)
await removeClassSubject('6e-a', newSubject.id)
assert.equal((await getClassSubjects('6e-a')).some(l => l.subject_id === newSubject.id), false)

// Ajout direct d'un élève depuis la table Élèves : compte + fiche, sans déconnecter l'admin
const admin = au.getAuth({ options: {} })
await au.signInWithEmailAndPassword(admin, 'fondateur@ecole.local', 'demo1234')
const createdStudent = await createUserAccount({
  role: 'eleve', first_name: 'Fatou', last_name: 'Ndiaye', class_id: '6e-a',
  parent_name: 'Aminata Ndiaye',
})
assert.match(createdStudent.matricule, /^EL-/)
assert.equal(createdStudent.temporary_password.length, 10)
assert.equal(matriculeToEmail(createdStudent.matricule).endsWith('@ecole-manager.local'), true)
assert.equal((await getStudents('6e-a')).some(s => s.id === createdStudent.uid), true)
assert.equal(admin.currentUser.uid, 'demo-fondateur', 'la session admin doit rester active')
await au.signOut(admin)

// Saisie des notes : seules les matières de la classe, avec code et coefficient
const cols = classSubjectColumns(
  [{ class_id: '6e-a', subject_id: 'maths', coefficient: 4 }, { class_id: '6e-a', subject_id: 'francais', coefficient: 3 }],
  [{ id: 'maths', name: 'Mathématiques', code: 'MATH' }, { id: 'francais', name: 'Français', code: 'FR' }, { id: 'sciences', name: 'Sciences', code: 'SCI' }]
)
assert.deepEqual(cols.map(c => c.id), ['francais', 'maths'])
assert.equal(subjectOptionLabel(cols[1]), 'Mathématiques (MATH) · coef 4')
assert.equal(classSubjectColumns([], [], ['maths']).length, 0)

// Notes des profs visibles sur la fiche par période (trimestre / semestre)
const cells = indexSheetGrades([
  { student_id: 'a', subject_id: 'maths', value: 15, coefficient: 4, evaluation: 'devoir' },
  { student_id: 'a', subject_id: 'maths', value: 12, coefficient: 2, evaluation: 'composition' },
  { student_id: 'a', subject_id: 'francais', value: 10, coefficient: 1, source: 'sheet' },
])
assert.equal(cells.get(cellKey('a', 'maths')).others.length, 2)
assert.equal(formatCellValue(cells.get(cellKey('a', 'maths')).value), '14')
assert.equal(formatCellValue(cells.get(cellKey('a', 'francais')).value), '10')
assert.equal(formatCellValue(cells.get(cellKey('b', 'maths'))?.value), '')
const sheetTermGrades = await getSheetGrades('6e-a', 'semestre_1', ['maths'])
assert.ok(sheetTermGrades.some(g => g.evaluation === 'composition'))
const sheetId = 'demo-eleve_francais_semestre_1_sheet'
await saveGradeSheet({ sets: [{ id: sheetId, data: {
  student_id: 'demo-eleve', subject_id: 'francais', class_id: '6e-a', term: 'semestre_1',
  value: 16, coefficient: 4, source: 'sheet', evaluation: 'mensuelle',
} }], deletes: [] })
assert.equal((await getSheetGrades('6e-a', 'semestre_1', ['francais'])).find(g => g.id === sheetId)?.value, 16)
await saveGradeSheet({ sets: [], deletes: [sheetId] })

console.log('OK — tous les tests du socle, de db.js et des modules V2 passent')
