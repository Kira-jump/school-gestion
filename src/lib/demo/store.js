// Socle du mode démo local (sans Firebase) : stockage localStorage + types Firestore minimaux.
export const DB_KEY = 'ecole_demo_db_v1'
export const AUTH_KEY = 'ecole_demo_auth_v1'

export class Timestamp {
  constructor(date = new Date()) {
    this.__ts = true
    this.seconds = Math.floor(date.getTime() / 1000)
    this.nanoseconds = (date.getTime() % 1000) * 1e6
  }
  toDate() {
    return new Date(this.seconds * 1000 + Math.floor(this.nanoseconds / 1e6))
  }
}

export const serverTimestamp = () => ({ __serverTimestamp: true })
export const arrayUnion = (value) => ({ __arrayUnion: value })
export const increment = (n = 1) => ({ __increment: n })

export const readJson = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

export const writeJson = (key, value) => {
  localStorage.setItem(key, JSON.stringify(value))
}

// Les Timestamp JSON perdent leur méthode toDate() au rechargement : on la restaure à la lecture.
export const revive = (value) => {
  if (Array.isArray(value)) return value.map(revive)
  if (value && typeof value === 'object') {
    if (value.__ts) return new Timestamp(new Date(value.seconds * 1000))
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, revive(v)]))
  }
  return value
}

export const resolveField = (v, current) => {
  if (v && typeof v === 'object') {
    if (v.__serverTimestamp) return new Timestamp()
    if ('__arrayUnion' in v) {
      return [...new Set([...(Array.isArray(current) ? current : []), v.__arrayUnion])]
    }
    if (v.__increment) return (Number(current) || 0) + v.__increment
  }
  return v
}

export const applyFields = (target, fields) => {
  const next = { ...target }
  for (const [k, v] of Object.entries(fields)) next[k] = resolveField(v, target[k])
  return next
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)
