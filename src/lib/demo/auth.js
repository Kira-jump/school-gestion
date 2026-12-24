// Implémentation locale minimale de firebase/auth pour le mode démo.
import { AUTH_KEY, readJson, uid, writeJson } from './store'
import { ensureSeed } from './seed'

const listeners = new Set()

const load = () => { ensureSeed(); return readJson(AUTH_KEY, { users: [], currentUid: null }) }
const save = (state) => writeJson(AUTH_KEY, state)

const toUser = (record) => record ? ({
  uid: record.uid,
  email: record.email,
  displayName: record.displayName ?? null,
  emailVerified: true,
}) : null

const currentUser = () => {
  const state = load()
  return toUser(state.users.find(u => u.uid === state.currentUid))
}

const notify = () => {
  const user = currentUser()
  listeners.forEach(fn => fn(user))
}

export const getAuth = () => ({
  app: { options: {} },
  get currentUser() { return currentUser() },
  onAuthStateChanged: (cb) => {
    listeners.add(cb)
    queueMicrotask(() => cb(currentUser()))
    return () => listeners.delete(cb)
  },
  signOut: async () => {
    const state = load()
    state.currentUid = null
    save(state)
    notify()
  },
})

export const onAuthStateChanged = (auth, cb) => auth.onAuthStateChanged(cb)
export const signOut = (auth) => auth.signOut()

const fail = (code, message) => {
  const err = new Error(message)
  err.code = code
  throw err
}

export const signInWithEmailAndPassword = async (auth, email, password) => {
  const state = load()
  const found = state.users.find(u => u.email?.toLowerCase() === email?.toLowerCase().trim())
  if (!found || found.password !== password) {
    fail('auth/invalid-credential', 'Email ou mot de passe incorrect.')
  }
  state.currentUid = found.uid
  save(state)
  notify()
  return { user: toUser(found) }
}

// Ne change pas la session courante : Users.jsx crée les comptes via une instance secondaire.
export const createUserWithEmailAndPassword = async (auth, email, password) => {
  const state = load()
  const clean = email?.toLowerCase().trim()
  if (state.users.some(u => u.email?.toLowerCase() === clean)) {
    fail('auth/email-already-in-use', 'Cette adresse email est déjà utilisée.')
  }
  const record = { uid: uid(), email: clean, password }
  state.users.push(record)
  save(state)
  return { user: toUser(record) }
}

export const updatePassword = async (user, newPassword) => {
  const state = load()
  const found = state.users.find(u => u.uid === user?.uid)
  if (!found) fail('auth/user-not-found', 'Utilisateur introuvable.')
  found.password = newPassword
  save(state)
}
