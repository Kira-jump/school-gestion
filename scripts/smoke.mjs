// Tests rapides du socle local : `npm run smoke` (aucun serveur ni DB requise).
import assert from 'node:assert/strict'
import * as fs from '../src/lib/demo/firestore.js'
import * as au from '../src/lib/demo/auth.js'
import { weightedAverage, computeAverages } from '../src/lib/averages.js'
import { canAccess } from '../src/lib/access.js'
import { termsForLevel } from '../src/lib/terms.js'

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

console.log('OK — tous les tests du socle passent')
