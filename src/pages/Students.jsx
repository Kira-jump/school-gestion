import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { GraduationCap, Filter, Pencil, Plus, Copy, Check } from 'lucide-react'
import { useToast } from '../contexts/ToastContext'
import { useAuth } from '../contexts/AuthContext'
import { isAdmin, isPedagogy, isTeacher } from '../lib/roles'
import { getStudents, updateStudent } from '../lib/db'
import { createUserAccount } from '../lib/accounts'
import { useMyClasses } from '../lib/useMyClasses'
import PageHeader from '../components/ui/PageHeader'
import Modal from '../components/ui/Modal'
import EmptyState from '../components/ui/EmptyState'
import Spinner from '../components/ui/Spinner'

const blankStudent = (classId = '') => ({
  first_name: '', last_name: '', matricule: '', class_id: classId,
  birth_date: '', gender: '', parent_name: '', parent_phone: '', password: '',
})

export default function Students() {
  const toast = useToast()
  const qc = useQueryClient()
  const { profile } = useAuth()
  const canEdit = isPedagogy(profile?.role)
  const canCreate = isAdmin(profile?.role) // seuls Fondateur / DG créent des comptes
  const [search, setSearch] = useState('')
  const [classFilter, setClassFilter] = useState('')
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState({})
  const [addOpen, setAddOpen] = useState(false)
  const [newForm, setNewForm] = useState(blankStudent())
  const [saving, setSaving] = useState(false)
  const [created, setCreated] = useState(null)
  const [copied, setCopied] = useState(false)

  const classes = useMyClasses()
  const isT = isTeacher(profile?.role)
  // Un prof ne voit que les élèves de ses classes
  const classIds = isT ? (classes.data ?? []).map(c => c.id) : null
  const students = useQuery({
    queryKey: ['students', classFilter, classIds?.join(',') ?? 'all'],
    enabled: !isT || !!classes.data,
    queryFn: () => getStudents(classFilter, classIds),
  })

  const filtered = (students.data ?? []).filter(s => {
    if (!search) return true
    const t = search.toLowerCase()
    return s.matricule?.toLowerCase().includes(t) ||
      s.first_name?.toLowerCase().includes(t) ||
      s.last_name?.toLowerCase().includes(t)
  })

  const openEdit = (s) => {
    setEditing(s)
    setForm({ class_id: s.class_id ?? '', parent_name: s.parent_name ?? '', parent_phone: s.parent_phone ?? '' })
  }

  const submitEdit = async (e) => {
    e.preventDefault()
    try {
      await updateStudent(editing.id, {
        class_id: form.class_id || null,
        parent_name: form.parent_name || null,
        parent_phone: form.parent_phone || null,
      })
      toast.success('Élève mis à jour')
      qc.invalidateQueries({ queryKey: ['students'] })
      setEditing(null)
    } catch (err) { toast.error(err?.message ?? 'Échec') }
  }

  const openAdd = () => {
    setCreated(null)
    setCopied(false)
    setNewForm(blankStudent(classFilter || classes.data?.[0]?.id || ''))
    setAddOpen(true)
  }

  const submitAdd = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      const result = await createUserAccount({ ...newForm, role: 'eleve' })
      setCreated(result)
      setNewForm(blankStudent(classFilter || classes.data?.[0]?.id || ''))
      qc.invalidateQueries({ queryKey: ['students'] })
      qc.invalidateQueries({ queryKey: ['students-all'] })
      qc.invalidateQueries({ queryKey: ['profiles'] })
      qc.invalidateQueries({ queryKey: ['dashboard-stats'] })
      toast.success('Élève ajouté')
    } catch (err) { toast.error(err?.message ?? 'Création échouée') } finally { setSaving(false) }
  }

  const copyCredentials = () => {
    navigator.clipboard?.writeText(`Matricule : ${created.matricule}\nMot de passe : ${created.temporary_password}`)
    setCopied(true)
  }

  const getClassName = (id) => classes.data?.find(c => c.id === id)?.name

  return (
    <div>
      <PageHeader
        title="Élèves"
        description={isT ? 'Élèves de tes classes' : 'Liste des élèves inscrits, filtrable par classe'}
        actions={canCreate && <button onClick={openAdd} className="btn-primary"><Plus size={16} /> Ajouter un élève</button>}
      />

      <div className="card">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <input className="input pl-9" placeholder="Rechercher par nom ou matricule…" value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <div className="relative sm:w-64">
            <Filter size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <select className="input pl-9" value={classFilter} onChange={e => setClassFilter(e.target.value)}>
              <option value="">Toutes les classes</option>
              {classes.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
        </div>

        {students.isLoading ? (
          <div className="flex justify-center py-12"><Spinner /></div>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={GraduationCap}
            title="Aucun élève"
            description={canCreate ? 'Clique sur « Ajouter un élève » pour inscrire un nouvel élève.' : 'Aucun élève dans ce filtre.'}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="table-th">Matricule</th>
                  <th className="table-th">Nom complet</th>
                  <th className="table-th">Classe</th>
                  <th className="table-th">Parent</th>
                  {canEdit && <th className="table-th text-right">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {filtered.map(s => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="table-td"><code className="text-xs bg-slate-100 px-1.5 py-0.5 rounded">{s.matricule}</code></td>
                    <td className="table-td">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-brand-100 text-brand-700 flex items-center justify-center text-sm font-semibold">
                          {(s.first_name?.[0] ?? '') + (s.last_name?.[0] ?? '')}
                        </div>
                        <div>
                          <p className="font-medium text-slate-900">{s.first_name} {s.last_name}</p>
                          <p className="text-xs text-slate-500">{s.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="table-td">{getClassName(s.class_id) ?? <span className="text-slate-400">—</span>}</td>
                    <td className="table-td">
                      {s.parent_name ? (
                        <div>
                          <p className="text-sm">{s.parent_name}</p>
                          <p className="text-xs text-slate-500">{s.parent_phone}</p>
                        </div>
                      ) : <span className="text-slate-400">—</span>}
                    </td>
                    {canEdit && (
                      <td className="table-td text-right">
                        <button onClick={() => openEdit(s)} className="btn-ghost p-1.5"><Pencil size={14} /></button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Ajout direct d'un élève (compte + fiche) */}
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Ajouter un élève"
        footer={<>
          <button onClick={() => setAddOpen(false)} className="btn-secondary">Fermer</button>
          {!created && <button form="add-student" type="submit" disabled={saving} className="btn-primary">Créer l'élève</button>}
        </>}
      >
        {created ? (
          <div className="space-y-4">
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-4 text-sm">
              <p className="font-semibold text-emerald-900">Compte créé pour {created.first_name} {created.last_name}</p>
              <p className="text-emerald-800 mt-1">Communique ces identifiants : l'élève devra changer son mot de passe à la première connexion.</p>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-500">Matricule / identifiant</p>
                <p className="font-mono font-semibold mt-1">{created.matricule}</p>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <p className="text-xs text-slate-500">Mot de passe temporaire</p>
                <p className="font-mono font-semibold mt-1">{created.temporary_password}</p>
              </div>
            </div>
            <button onClick={copyCredentials} className="btn-secondary w-full">
              {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? 'Copié !' : 'Copier les identifiants'}
            </button>
          </div>
        ) : (
          <form id="add-student" onSubmit={submitAdd} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><label className="label">Prénom *</label><input className="input" required value={newForm.first_name} onChange={e => setNewForm(f => ({ ...f, first_name: e.target.value }))} /></div>
              <div><label className="label">Nom *</label><input className="input" required value={newForm.last_name} onChange={e => setNewForm(f => ({ ...f, last_name: e.target.value }))} /></div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="label">Classe</label>
                <select className="input" value={newForm.class_id} onChange={e => setNewForm(f => ({ ...f, class_id: e.target.value }))}>
                  <option value="">— Aucune —</option>
                  {classes.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div><label className="label">Matricule (généré si vide)</label><input className="input" value={newForm.matricule} onChange={e => setNewForm(f => ({ ...f, matricule: e.target.value }))} placeholder="EL-…" /></div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><label className="label">Sexe</label>
                <select className="input" value={newForm.gender} onChange={e => setNewForm(f => ({ ...f, gender: e.target.value }))}>
                  <option value="">— Choisir —</option><option value="M">Masculin</option><option value="F">Féminin</option>
                </select>
              </div>
              <div><label className="label">Date de naissance</label><input type="date" className="input" value={newForm.birth_date} onChange={e => setNewForm(f => ({ ...f, birth_date: e.target.value }))} /></div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div><label className="label">Nom du parent</label><input className="input" value={newForm.parent_name} onChange={e => setNewForm(f => ({ ...f, parent_name: e.target.value }))} /></div>
              <div><label className="label">Téléphone du parent</label><input className="input" value={newForm.parent_phone} onChange={e => setNewForm(f => ({ ...f, parent_phone: e.target.value }))} /></div>
            </div>
            <div><label className="label">Mot de passe temporaire (généré si vide)</label><input className="input" value={newForm.password} onChange={e => setNewForm(f => ({ ...f, password: e.target.value }))} placeholder="Laisser vide pour générer" /></div>
          </form>
        )}
      </Modal>

      <Modal open={!!editing} onClose={() => setEditing(null)} title="Modifier l'élève"
        footer={
          <>
            <button onClick={() => setEditing(null)} className="btn-secondary">Annuler</button>
            <button form="edit-student" type="submit" className="btn-primary">Enregistrer</button>
          </>
        }
      >
        {editing && (
          <form id="edit-student" onSubmit={submitEdit} className="space-y-4">
            <div>
              <p className="text-sm text-slate-500">Élève</p>
              <p className="font-medium">{editing.first_name} {editing.last_name}</p>
              <p className="text-xs text-slate-400">{editing.matricule}</p>
            </div>
            <div><label className="label">Classe</label>
              <select className="input" value={form.class_id} onChange={e => setForm({ ...form, class_id: e.target.value })}>
                <option value="">— Aucune —</option>
                {classes.data?.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select></div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div><label className="label">Nom du parent</label>
                <input className="input" value={form.parent_name} onChange={e => setForm({ ...form, parent_name: e.target.value })} /></div>
              <div><label className="label">Téléphone</label>
                <input className="input" value={form.parent_phone} onChange={e => setForm({ ...form, parent_phone: e.target.value })} /></div>
            </div>
          </form>
        )}
      </Modal>
    </div>
  )
}
