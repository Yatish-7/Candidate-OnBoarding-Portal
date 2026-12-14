import { useEffect, useState } from 'react'
import { createUser, updateUser } from '../api/users.js'
import { listTeams } from '../api/teams.js'
import Modal from '../ui/Modal.jsx'
import Button from '../ui/Button.jsx'
import Field from '../ui/Field.jsx'
import Select from '../ui/Select.jsx'
import { Input, PasswordInput } from '../ui/Input.jsx'
import { cn } from '../ui/cn.js'
import { useToast } from '../ui/feedback.jsx'
import { useAuth } from '../context/AuthContext.js'
import { fieldErrorMap, getErrorMessage } from '../utils/errors.js'
import { INTERNAL_ENTITY_OPTIONS, RECRUITER_LOCATION_OPTIONS } from '../utils/options.js'
import { ENTITY_ROLES, LOCATION_ROLES, ROLE_OPTIONS, TEAM_ROLES } from '../utils/roles.js'
import { isAllowedEmail } from '../utils/emailDomains.js'
import { PASSWORD_HINT, validatePassword } from '../utils/passwordRules.js'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Pop-up to add a user (user = null) or edit one.
export default function UserFormModal({ user, teams, currentUserId, onCancel, onSaved }) {
  const [values, setValues] = useState(() => ({
    name: user?.name ?? '',
    email: user?.email ?? '',
    password: '',
    role: user?.role ?? 'RECRUITER',
    location: user?.location ?? undefined,
    internalEntity: user?.internalEntity ?? undefined,
    teamId: user?.teamId ?? undefined,
  }))
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  // Sales Managers oversee several teams (teams.sales_manager_id); kept separate from values
  const [managedTeamIds, setManagedTeamIds] = useState([])
  const toast = useToast()
  const { user: currentUser } = useAuth()
  const isEditingSelf = user?.id === currentUserId

  // When editing a Sales Manager, prefill the teams they currently oversee
  useEffect(() => {
    if (user?.role === 'SALES_MANAGER') {
      listTeams()
        .then((all) => setManagedTeamIds(all.filter((t) => t.salesManager?.id === user.id).map((t) => t.id)))
        .catch(() => {})
    }
  }, [user])

  // An Admin manages every role except Super Admin, so hide that option for them.
  const roleOptions = currentUser.role === 'ADMIN' ? ROLE_OPTIONS.filter((o) => o.value !== 'SUPER_ADMIN') : ROLE_OPTIONS
  const needsTeam = TEAM_ROLES.includes(values.role)
  const hasLocation = LOCATION_ROLES.includes(values.role)
  const hasEntity = ENTITY_ROLES.includes(values.role)
  const isManager = values.role === 'SALES_MANAGER'

  function set(name, value) {
    setValues((v) => ({ ...v, [name]: value }))
    setErrors((e) => ({ ...e, [name]: undefined }))
  }

  function validate() {
    const e = {}
    if (!values.name.trim()) e.name = 'Enter the full name'
    if (!values.email.trim()) e.email = 'Enter the work email'
    else if (!EMAIL_RE.test(values.email)) e.email = 'Enter a valid email'
    else if (!isAllowedEmail(values.email)) e.email = 'Please use your correct company email id (for example name@intellectt.com)'
    if (!values.role) e.role = 'Choose a role'
    if (!user) {
      const pw = validatePassword(values.password, 'Set a password for this user')
      if (pw) e.password = pw
    }
    return e
  }

  async function handleOk() {
    const found = validate()
    setErrors(found)
    if (Object.values(found).some(Boolean)) return

    const data = {
      name: values.name,
      email: values.email,
      role: values.role,
      teamId: needsTeam ? values.teamId ?? null : null,
      managedTeamIds: isManager ? managedTeamIds : undefined,
      location: hasLocation ? values.location ?? null : null,
      internalEntity: hasEntity ? values.internalEntity ?? null : null,
      active: user?.active ?? true,
    }
    if (!user) data.password = values.password

    setSaving(true)
    try {
      const saved = user ? await updateUser(user.id, data) : await createUser(data)
      toast.success(user ? 'User updated' : `${saved.name} added`)
      onSaved(saved)
    } catch (error) {
      const map = fieldErrorMap(error)
      if (map) setErrors(map)
      else toast.error(getErrorMessage(error, 'Could not save the user'))
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      onClose={onCancel}
      title={user ? `Edit ${user.name}` : 'Add user'}
      footer={
        <>
          <Button variant="default" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="primary" loading={saving} onClick={handleOk}>
            {user ? 'Save changes' : 'Add user'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Full name" required error={errors.name}>
          <Input placeholder="Priya Shah" value={values.name} invalid={!!errors.name} onChange={(e) => set('name', e.target.value)} />
        </Field>
        <Field label="Work email" required error={errors.email} hint={!user && !errors.email ? 'They sign in with this email.' : undefined}>
          <Input placeholder="name@intellectt.com" value={values.email} invalid={!!errors.email} onChange={(e) => set('email', e.target.value)} />
        </Field>
        {!user && (
          <Field
            label="Temporary password"
            required
            error={errors.password}
            hint={!errors.password ? 'Share it privately. They must replace it with their own at first sign-in.' : undefined}
          >
            <PasswordInput placeholder={PASSWORD_HINT} autoComplete="new-password" value={values.password} invalid={!!errors.password} onChange={(e) => set('password', e.target.value)} />
          </Field>
        )}
        <Field label="Role" required error={errors.role} hint={isEditingSelf ? "You can't change your own role." : undefined}>
          <Select options={roleOptions} value={values.role} disabled={isEditingSelf} onChange={(val) => set('role', val)} />
        </Field>
        {hasLocation && (
          <Field
            label="Location"
            hint={
              values.role === 'RECRUITER'
                ? 'Shown automatically on every candidate this recruiter submits.'
                : 'Their office location.'
            }
          >
            <Select allowClear placeholder="Choose their office" options={RECRUITER_LOCATION_OPTIONS} value={values.location} onChange={(val) => set('location', val)} />
          </Field>
        )}
        {hasEntity && (
          <Field
            label="Entity"
            error={errors.internalEntity}
            hint="Which placement entity they handle. They only see this entity's candidates (and ones whose payroll company is this entity)."
          >
            <Select
              allowClear
              placeholder="Choose their entity"
              options={INTERNAL_ENTITY_OPTIONS}
              value={values.internalEntity}
              invalid={!!errors.internalEntity}
              onChange={(val) => set('internalEntity', val)}
            />
          </Field>
        )}
        {needsTeam && (
          <Field
            label="Team (optional)"
            hint={
              values.role === 'SALES_LEAD'
                ? 'Optional — you can assign the team later from the Teams page (each team has one Sales Lead).'
                : 'Optional — you can add them to a team later from the Teams page.'
            }
          >
            <Select
              allowClear
              placeholder="Choose a team (optional)"
              options={teams.map((team) => ({ value: team.id, label: team.name }))}
              value={values.teamId}
              onChange={(val) => set('teamId', val)}
            />
          </Field>
        )}
        {isManager && (
          <Field label="Teams managed" hint="A Sales Manager can oversee several teams. Pick all of the teams they manage.">
            {teams.length === 0 ? (
              <p className="text-sm text-muted">No teams yet — create teams first on the Teams page.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {teams.map((team) => {
                  const on = managedTeamIds.includes(team.id)
                  return (
                    <button
                      key={team.id}
                      type="button"
                      onClick={() => setManagedTeamIds((cur) => (on ? cur.filter((x) => x !== team.id) : [...cur, team.id]))}
                      className={cn(
                        'rounded-full border px-3 py-1 text-sm transition-colors',
                        on ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink hover:border-brand',
                      )}
                    >
                      {team.name}
                    </button>
                  )
                })}
              </div>
            )}
          </Field>
        )}
      </div>
    </Modal>
  )
}
