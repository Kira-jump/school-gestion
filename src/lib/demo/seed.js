import { AUTH_KEY, DB_KEY, Timestamp, readJson, writeJson } from './store'

// Données de départ pour développer et tester l'appli sans compte Firebase.
export function ensureSeed() {
  if (readJson(DB_KEY, null) && readJson(AUTH_KEY, null)) return

  const now = new Timestamp()
  const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10)

  const db = readJson(DB_KEY, {})
  const auth = readJson(AUTH_KEY, { users: [], currentUid: null })

  if (!auth.users.length) {
    auth.users = [
      { uid: 'demo-fondateur', email: 'fondateur@ecole.local', password: 'demo1234' },
      { uid: 'demo-prof', email: 'prof@ecole.local', password: 'demo1234' },
      { uid: 'demo-eleve', email: 'el-2026-001@ecole-manager.local', password: 'demo1234' },
    ]
  }

  const put = (col, id, data) => {
    db[col] ??= {}
    db[col][id] ??= data
  }

  put('school_years', '2025-2026', { id: '2025-2026', label: '2025-2026', active: true })
  put('profiles', 'demo-fondateur', {
    first_name: 'Amina', last_name: 'Diallo', email: 'fondateur@ecole.local',
    role: 'fondateur', active: true, must_change_password: false, created_at: now,
  })
  put('profiles', 'demo-prof', {
    first_name: 'Moussa', last_name: 'Traoré', email: 'prof@ecole.local',
    auth_email: 'prof@ecole.local', role: 'professeur', active: true,
    must_change_password: false, created_at: now,
  })
  put('profiles', 'demo-eleve', {
    first_name: 'Awa', last_name: 'Koné', email: null,
    auth_email: 'el-2026-001@ecole-manager.local', role: 'eleve', active: true,
    must_change_password: false, created_at: now,
  })

  const classes = [
    ['ce2-a', { name: 'CE2 A', level: 'primaire', section: null }],
    ['6e-a', { name: '6e A', level: 'college', section: null }],
    ['2nde-a', { name: '2nde A', level: 'lycee', section: null }],
  ]
  classes.forEach(([id, c]) => put('classes', id, { ...c, created_at: now }))

  const subjects = [
    ['maths', 'Mathématiques'], ['francais', 'Français'],
    ['sciences', 'Sciences'], ['histoire', 'Histoire-Géographie'],
  ]
  subjects.forEach(([id, name]) => put('subjects', id, { name, created_at: now }))

  ;[['ce2-a', 3], ['6e-a', 4], ['2nde-a', 4]].forEach(([cid, coef]) => {
    subjects.forEach(([sid]) => put('class_subjects', `${cid}_${sid}`, {
      class_id: cid, subject_id: sid, coefficient: sid === 'maths' || sid === 'francais' ? coef : 2,
    }))
  })

  put('teachers', 'demo-prof', {
    profile_id: 'demo-prof', first_name: 'Moussa', last_name: 'Traoré',
    matricule: 'PR-2026001', specialization: 'Mathématiques', class_ids: ['6e-a'],
    created_at: now,
  })
  put('teaching_assignments', 'demo-prof_6e-a_maths', {
    teacher_id: 'demo-prof', class_id: '6e-a', subject_id: 'maths', created_at: now,
  })
  put('teaching_assignments', 'demo-prof_6e-a_francais', {
    teacher_id: 'demo-prof', class_id: '6e-a', subject_id: 'francais', created_at: now,
  })

  const students = [
    ['demo-eleve', { profile_id: 'demo-eleve', matricule: 'EL-2026001', first_name: 'Awa', last_name: 'Koné', class_id: '6e-a', gender: 'F', birth_date: '2014-05-12', parent_name: 'Fatou Koné', parent_phone: '+221 77 000 00 01' }],
    ['s-002', { matricule: 'EL-2026002', first_name: 'Ibrahim', last_name: 'Sarr', class_id: '6e-a', gender: 'M' }],
    ['s-003', { matricule: 'EL-2026003', first_name: 'Mariam', last_name: 'Diop', class_id: '6e-a', gender: 'F' }],
    ['s-004', { matricule: 'EL-2026004', first_name: 'Ousmane', last_name: 'Fall', class_id: 'ce2-a', gender: 'M' }],
  ]
  students.forEach(([id, s]) => put('students', id, { ...s, created_at: now }))

  put('grades', 'g-1', {
    student_id: 'demo-eleve', class_id: '6e-a', subject_id: 'maths',
    teacher_id: 'demo-prof', term: 'semestre_1', month: day(0).slice(0, 7),
    date: day(-3), value: 15.5, coefficient: 4, created_at: now,
  })
  put('grades', 'g-2', {
    student_id: 's-002', class_id: '6e-a', subject_id: 'maths',
    teacher_id: 'demo-prof', term: 'semestre_1', month: day(0).slice(0, 7),
    date: day(-3), value: 12, coefficient: 4, created_at: now,
  })
  put('attendance', `demo-eleve_${day(-1)}`, {
    student_id: 'demo-eleve', class_id: '6e-a', date: day(-1), status: 'present',
    recorded_by: 'demo-prof', updated_at: now,
  })
  put('announcements', 'a-1', {
    title: 'Bienvenue en mode démo', body: 'Les données sont enregistrées localement dans ton navigateur. Connecte Firebase quand tu veux.',
    audience: [], pinned: true, author_name: 'Amina Diallo', created_at: now,
  })

  writeJson(DB_KEY, db)
  writeJson(AUTH_KEY, auth)
}
