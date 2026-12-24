// Implémentation locale minimale de l'API Firestore utilisée par src/lib/db.js.
// Active uniquement quand VITE_FIREBASE_API_KEY est absente (voir vite.config.js).
import { applyFields, DB_KEY, readJson, revive, uid, writeJson } from './store'
import { ensureSeed } from './seed'

export { serverTimestamp, arrayUnion, increment } from './store'

export const getFirestore = () => ({ __demo: true })

const load = () => { ensureSeed(); return readJson(DB_KEY, {}) }
const save = (data) => writeJson(DB_KEY, data)

const compare = (a, b) => {
  const ka = a?.seconds ?? a
  const kb = b?.seconds ?? b
  if (typeof ka === 'number' && typeof kb === 'number') return ka - kb
  return String(ka ?? '').localeCompare(String(kb ?? ''))
}

const makeRef = (path) => ({
  __doc: true, path, id: path.split('/').pop(),
  collection: () => ({ __collection: true, path: path.split('/').slice(0, -1).join('/') }),
})

export const doc = (a, ...rest) => {
  if (a?.__collection) return makeRef(`${a.path}/${rest[0] ?? uid()}`)
  if (a?.__doc) return makeRef([a.path, ...rest].join('/'))
  return makeRef([rest[0], ...rest.slice(1)].join('/'))
}

export const collection = (db, path) => ({ __collection: true, path })

export const where = (field, op, value) => ({ type: 'where', field, op, value })
export const orderBy = (field, dir = 'asc') => ({ type: 'orderBy', field, dir })
export const limit = (n) => ({ type: 'limit', n })

export const query = (source, ...constraints) => ({
  ...source,
  __constraints: [...(source.__constraints ?? []), ...constraints],
})

const matches = (data, c) => {
  const v = data[c.field]
  if (c.op === '==') return v === c.value
  if (c.op === '!=') return v !== c.value
  if (c.op === 'in') return Array.isArray(c.value) && c.value.includes(v)
  if (c.op === 'array-contains') return Array.isArray(v) && v.includes(c.value)
  return true
}

const runQuery = (source) => {
  const data = load()
  const col = source.__collection ? source.path : source.collection().path
  let docs = Object.entries(data[col] ?? {}).map(([id, d]) => ({ id, ...revive(d) }))

  for (const c of source.__constraints ?? []) {
    if (c.type === 'where') docs = docs.filter(d => matches(d, c))
    if (c.type === 'orderBy') docs.sort((a, b) => compare(a[c.field], b[c.field]) * (c.dir === 'desc' ? -1 : 1))
    if (c.type === 'limit') docs = docs.slice(0, c.n)
  }
  return docs
}

const snapshot = (docs) => ({
  docs: docs.map(d => ({ id: d.id, data: () => d })),
  empty: docs.length === 0,
  size: docs.length,
})

export const getDocs = async (source) => snapshot(runQuery(source))
export const getCountFromServer = async (source) => ({ data: () => ({ count: runQuery(source).length }) })

export const getDoc = async (ref) => {
  const data = load()
  const [col, ...ids] = ref.path.split('/')
  const found = data[col]?.[ids.join('/')]
  return {
    id: ref.id,
    exists: () => Boolean(found),
    data: () => found ? { ...revive(found) } : undefined,
  }
}

const mutate = (fn) => {
  const data = load()
  fn(data)
  save(data)
}

const writeTo = (data, ref, fields, { merge = false } = {}) => {
  const [col, ...ids] = ref.path.split('/')
  const key = ids.join('/')
  data[col] ??= {}
  const prev = merge ? (data[col][key] ?? {}) : {}
  data[col][key] = applyFields(prev, fields)
}

export const setDoc = async (ref, fields, opts) => mutate(d => writeTo(d, ref, fields, opts))
export const updateDoc = async (ref, fields) => mutate(d => writeTo(d, ref, fields, { merge: true }))
export const deleteDoc = async (ref) => mutate(d => {
  const [col, ...ids] = ref.path.split('/')
  delete d[col]?.[ids.join('/')]
})
export const addDoc = async (coll, fields) => {
  const ref = doc(coll)
  await setDoc(ref, fields)
  return { id: ref.id }
}

export const writeBatch = () => {
  const ops = []
  return {
    set: (ref, fields, opts) => ops.push(['set', ref, fields, opts]),
    update: (ref, fields) => ops.push(['update', ref, fields]),
    delete: (ref) => ops.push(['delete', ref]),
    commit: async () => mutate(d => {
      for (const [type, ref, fields, opts] of ops) {
        if (type === 'set') writeTo(d, ref, fields, opts)
        if (type === 'update') writeTo(d, ref, fields, { merge: true })
        if (type === 'delete') {
          const [col, ...ids] = ref.path.split('/')
          delete d[col]?.[ids.join('/')]
        }
      }
    }),
  }
}
