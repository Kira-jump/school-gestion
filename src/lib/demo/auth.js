// Implémentation locale minimale de firebase/auth pour le mode démo.
import { AUTH_KEY, readJson, uid, writeJson } from './store'
import { ensureSeed } from './seed'

const instances = new WeakMap()

const load = () => { ensureSeed(); return readJson(AUTH_KEY, { users: [], currentUid: null }) }
const save = (state) => writeJson(AUTH_KEY, state)

const toUser = (record) => record ? ({
  uid: record.uid,
  email: record.email,
  displayName: record.displayName ?? null,
  emailVerified: true,
}) : null

export const getAuth = (app = {}) => {
  if (instances.has(app)) return instances.get(app)
  const secondary = Boolean(app?.__name)
  const instance = {
    app: { options: app?.options ?? {}, __name: app?.__name },
    // Lecture différée : getAuth() est appelé au chargement du module, avant tout localStorage en test Node.
    _uid: secondary ? null : (() => { try { return load().currentUid } catch { return null } })(),
    _listeners: new Set(),
    get currentUser() {
      const state = load()
      return toUser(state.users.find(u => u.uid === instance._uid))
    },
    onAuthStateChanged: (cb) => {
      instance._listeners.add(cb)
      queueMicrotask(() => cb(instance.currentUser))
      return () => instance._listeners.delete(cb)
    },
    signOut: async () => {
      instance._uid = null
      if (!secondary) {
        const state = load()
        state.currentUid = null
        save(state)
      }
      instance._listeners.forEach(fn => fn(null))
    },
  }
  instances.set(app, instance)
  return instance
}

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
  auth._uid = found.uid
  state.currentUid = found.uid
  save(state)
  auth._listeners.forEach(fn => fn(toUser(found)))
  return { user: toUser(found) }
}

// Ne change pas la session courante : Users.jsx / Students.jsx créent les comptes via une instance secondaire.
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
