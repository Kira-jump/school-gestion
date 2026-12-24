import { createUserWithEmailAndPassword, getAuth } from 'firebase/auth'
import { initializeApp } from 'firebase/app'
import { auth } from './firebase'
import { createUserRecord } from './db'

export function generatePassword(length = 10) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
  const limit = 256 - (256 % chars.length) // évite le biais statistique
  let pwd = ''
  while (pwd.length < length) {
    for (const b of crypto.getRandomValues(new Uint8Array(length))) {
      if (b < limit && pwd.length < length) pwd += chars[b % chars.length]
    }
  }
  return pwd
}

export const matriculeToEmail = (matricule) =>
  `${matricule.toLowerCase().replace(/[^a-z0-9]/g, '-')}@ecole-manager.local`

// Crée un compte Auth (instance secondaire pour ne pas déconnecter l'admin)
// puis le profil et, pour les élèves/profs, la fiche associée.
export async function createUserAccount(form) {
  const isStudent = form.role === 'eleve'
  const isTeacher = form.role === 'professeur'
  const needsMatricule = isStudent || isTeacher

  const password = form.password || generatePassword()
  const matricule = form.matricule?.trim() ||
    (isStudent ? 'EL' : 'PR') + '-' + Date.now().toString().slice(-6)
  const authEmail = isStudent ? matriculeToEmail(matricule) : form.email?.trim()

  if (!authEmail) throw new Error('Adresse email obligatoire pour ce rôle')

  const secondaryApp = initializeApp(auth.app.options, 'secondary-' + Date.now())
  const secondaryAuth = getAuth(secondaryApp)
  const cred = await createUserWithEmailAndPassword(secondaryAuth, authEmail, password)
  const uid = cred.user.uid
  await secondaryAuth.signOut()

  const extra = isStudent ? {
    matricule,
    class_id: form.class_id || null,
    birth_date: form.birth_date || null,
    gender: form.gender || null,
    parent_name: form.parent_name || null,
    parent_phone: form.parent_phone || null,
  } : isTeacher ? {
    matricule,
    specialization: form.specialization || null,
  } : {}

  await createUserRecord(uid, {
    email: isStudent ? null : form.email?.trim() || null,
    auth_email: authEmail,
    first_name: form.first_name?.trim() ?? '',
    last_name: form.last_name?.trim() ?? '',
    phone: form.phone?.trim() || null,
  }, form.role, extra)

  return {
    uid,
    email: isStudent ? null : form.email?.trim(),
    first_name: form.first_name?.trim() ?? '',
    last_name: form.last_name?.trim() ?? '',
    role: form.role,
    matricule: needsMatricule ? matricule : null,
    temporary_password: password,
  }
}
