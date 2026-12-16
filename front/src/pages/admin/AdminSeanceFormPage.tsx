import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from '../../api/client'
import { createAdminSeance, deleteAdminSeance, updateAdminSeance, type AdminSeanceInput } from '../../api/admin'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { LoadingIndicator } from '../../components/ui/LoadingIndicator'
import { TextField } from '../../components/ui/TextField'

/** Formulaire création/modification de séance admin. */
export function AdminSeanceFormPage() {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const navigate = useNavigate()
  const [form, setForm] = useState<AdminSeanceInput>({
    title: '', classroomId: 0, trainerId: 0, startsAt: '', endsAt: '', location: '',
  })
  const [isLoading] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [status] = useState<'PLANNED' | 'OPEN' | 'CLOSED'>('PLANNED')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSubmitting) return
    setIsSubmitting(true)
    setErrorMessage(null)
    try {
      if (isEdit && id) await updateAdminSeance(Number(id), form)
      else await createAdminSeance(form)
      navigate('/admin')
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : 'Impossible d’enregistrer la séance.')
    } finally {
      setIsSubmitting(false)
    }
  }

  async function handleDelete() {
    if (!id || status !== 'PLANNED') return
    if (!window.confirm('Supprimer cette séance ?')) return
    try {
      await deleteAdminSeance(Number(id))
      navigate('/admin')
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : 'Suppression impossible.')
    }
  }

  if (isLoading) return <LoadingIndicator />

  return (
    <section className="admin-seance-form-page">
      <Link className="admin-seance-form-page__back" to="/admin">← Planning des séances</Link>
      <h1>{isEdit ? 'Modifier la séance' : 'Nouvelle séance'}</h1>
      {errorMessage ? <Alert tone="error">{errorMessage}</Alert> : null}
      <form className="admin-seance-form" onSubmit={handleSubmit}>
        <TextField label="Intitulé de la séance" required value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
        <TextField label="Classe" type="number" required value={form.classroomId || ''} onChange={(event) => setForm({ ...form, classroomId: Number(event.target.value) })} />
        <TextField label="Formateur" type="number" required value={form.trainerId || ''} onChange={(event) => setForm({ ...form, trainerId: Number(event.target.value) })} />
        <TextField label="Début" type="datetime-local" required value={form.startsAt} onChange={(event) => setForm({ ...form, startsAt: event.target.value })} />
        <TextField label="Fin" type="datetime-local" required value={form.endsAt} onChange={(event) => setForm({ ...form, endsAt: event.target.value })} />
        <TextField label="Salle ou lieu" required value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} />
        <div className="admin-seance-form__actions">
          <Link className="button button--secondary" to="/admin">Annuler</Link>
          {isEdit && status === 'PLANNED' ? (
            <Button type="button" variant="secondary" onClick={() => void handleDelete()}>Supprimer</Button>
          ) : null}
          <Button type="submit" disabled={isSubmitting}>{isSubmitting ? 'Enregistrement…' : isEdit ? 'Enregistrer' : 'Créer la séance'}</Button>
        </div>
      </form>
    </section>
  )
}
