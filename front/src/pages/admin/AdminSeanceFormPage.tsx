import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  createAdminSeance,
  deleteAdminSeance,
  getAdminSeance,
  getAdminSeanceOptions,
  updateAdminSeance,
  type AdminSeanceInput,
  type AdminSeanceOptions,
} from '../../api/admin'
import { ApiError } from '../../api/client'
import type { Seance } from '../../api/types'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { LoadingIndicator } from '../../components/ui/LoadingIndicator'
import { SelectField } from '../../components/ui/SelectField'
import { TextField } from '../../components/ui/TextField'
import { toParisDateTimeLocal } from '../../utils/dates'

const EMPTY_FORM: AdminSeanceInput = {
  title: '',
  classroomId: 0,
  trainerId: 0,
  startsAt: '',
  endsAt: '',
  location: '',
}

/** Formulaire création/modification de séance admin. */
export function AdminSeanceFormPage() {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const navigate = useNavigate()
  const [form, setForm] = useState<AdminSeanceInput>(EMPTY_FORM)
  const [options, setOptions] = useState<AdminSeanceOptions>({ classrooms: [], trainers: [] })
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [status, setStatus] = useState<Seance['status']>('PLANNED')
  const isReadOnly = isEdit && status !== 'PLANNED'

  useEffect(() => {
    async function loadForm() {
      setIsLoading(true)
      setErrorMessage(null)
      try {
        const [seanceOptions, response] = await Promise.all([
          getAdminSeanceOptions(),
          id ? getAdminSeance(Number(id)) : Promise.resolve(null),
        ])
        setOptions(seanceOptions)
        if (response) {
          const seance = response.seance
          setForm({
            title: seance.title,
            classroomId: seance.classroom.id,
            trainerId: seance.trainer.id,
            startsAt: toParisDateTimeLocal(seance.startsAt),
            endsAt: toParisDateTimeLocal(seance.endsAt),
            location: seance.location,
          })
          setStatus(seance.status)
        }
      } catch (error) {
        setErrorMessage(error instanceof ApiError ? error.message : 'Impossible de charger le formulaire.')
      } finally {
        setIsLoading(false)
      }
    }

    void loadForm()
  }, [id])

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (isSubmitting || isReadOnly) return
    setIsSubmitting(true)
    setErrorMessage(null)
    try {
      if (id) await updateAdminSeance(Number(id), form)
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
      {isReadOnly ? <Alert tone="info">Cette séance ne peut plus être modifiée.</Alert> : null}
      <form className="admin-seance-form" onSubmit={handleSubmit}>
        <TextField label="Intitulé de la séance" required disabled={isReadOnly} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
        <SelectField
          label="Classe"
          placeholder="Choisir une classe"
          required
          disabled={isReadOnly}
          value={form.classroomId ? String(form.classroomId) : ''}
          options={options.classrooms.map(({ id: classroomId, name }) => ({ value: String(classroomId), label: name }))}
          onChange={(value) => setForm({ ...form, classroomId: Number(value) })}
        />
        <SelectField
          label="Formateur"
          placeholder="Choisir un formateur"
          required
          disabled={isReadOnly}
          value={form.trainerId ? String(form.trainerId) : ''}
          options={options.trainers.map(({ id: trainerId, firstName, lastName }) => ({
            value: String(trainerId),
            label: `${firstName} ${lastName}`,
          }))}
          onChange={(value) => setForm({ ...form, trainerId: Number(value) })}
        />
        <TextField label="Début" type="datetime-local" required disabled={isReadOnly} value={form.startsAt} onChange={(event) => setForm({ ...form, startsAt: event.target.value })} />
        <TextField label="Fin" type="datetime-local" required disabled={isReadOnly} value={form.endsAt} onChange={(event) => setForm({ ...form, endsAt: event.target.value })} />
        <TextField label="Salle ou lieu" required disabled={isReadOnly} value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} />
        <div className="admin-seance-form__actions">
          <Link className="button button--secondary" to="/admin">Annuler</Link>
          {isEdit && status === 'PLANNED' ? (
            <Button type="button" variant="secondary" onClick={() => void handleDelete()}>Supprimer</Button>
          ) : null}
          <Button type="submit" disabled={isSubmitting || isReadOnly}>{isSubmitting ? 'Enregistrement…' : isEdit ? 'Enregistrer' : 'Créer la séance'}</Button>
        </div>
      </form>
    </section>
  )
}
