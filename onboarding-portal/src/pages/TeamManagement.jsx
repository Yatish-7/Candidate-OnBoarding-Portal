import { useEffect, useState } from 'react'
import {
  ApartmentOutlined,
  AppstoreOutlined,
  DeleteOutlined,
  EditOutlined,
  PlusOutlined,
  RightOutlined,
  SearchOutlined,
  TeamOutlined,
  UnorderedListOutlined,
  UserOutlined,
  WarningOutlined,
} from '@ant-design/icons'
import {
  addMember,
  assignSalesLead,
  assignSalesLead2,
  assignSalesManager,
  createTeam,
  deleteTeam,
  listTeams,
  removeMember,
  removeSalesLead,
  removeSalesLead2,
  removeSalesManager,
  teamLeads,
  updateTeam,
} from '../api/teams.js'
import { getUsersByRole } from '../api/users.js'
import MiniStat from '../components/MiniStat.jsx'
import PageHeader from '../components/PageHeader.jsx'
import { Button, Card, CenterSpinner, Drawer, Field, Input, Modal, Select, cn, useConfirm, useToast } from '../ui/index.js'
import { useAuth } from '../context/AuthContext.js'
import { getErrorMessage } from '../utils/errors.js'

export default function TeamManagement() {
  const toast = useToast()
  const confirm = useConfirm()
  const { user } = useAuth()
  const isAdmin = user.role === 'SUPER_ADMIN' || user.role === 'ADMIN'
  const [teams, setTeams] = useState([])
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [managerFilter, setManagerFilter] = useState(undefined) // undefined | managerId | 'none'
  const [coverageFilter, setCoverageFilter] = useState(undefined) // undefined | 'needs-lead' | 'no-recruiters' | 'full'
  // Grid or list view (remembered per browser)
  const [view, setView] = useState(() => {
    try {
      return localStorage.getItem('oi-teams-view') === 'list' ? 'list' : 'grid'
    } catch {
      return 'grid'
    }
  })
  function changeView(next) {
    setView(next)
    try {
      localStorage.setItem('oi-teams-view', next)
    } catch {
      /* ignore storage errors (private mode) */
    }
  }
  const [formOpen, setFormOpen] = useState(null) // null | 'new' | team
  const [teamForm, setTeamForm] = useState({ name: '', salesLeadId: undefined, salesLead2Id: undefined, salesManagerId: undefined })
  const [nameError, setNameError] = useState(null)
  const [saving, setSaving] = useState(false)
  const [manageId, setManageId] = useState(null) // which team's manage drawer is open
  const [toAdd, setToAdd] = useState({})

  function load() {
    return Promise.all([
      listTeams(),
      getUsersByRole('RECRUITER'),
      getUsersByRole('SALES_LEAD'),
      isAdmin ? getUsersByRole('SALES_MANAGER') : Promise.resolve([]),
    ])
      .then(([teamsData, recruiterUsers, leadUsers, managerUsers]) => {
        setTeams(teamsData)
        setUsers([...recruiterUsers, ...leadUsers, ...managerUsers])
      })
      .catch((error) => toast.error(getErrorMessage(error, 'Could not load teams')))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const recruiters = users.filter((u) => u.role === 'RECRUITER' && u.active)
  const leadOptions = users.filter((u) => u.role === 'SALES_LEAD' && u.active).map((l) => ({ value: l.id, label: `${l.name} (${l.email})` }))
  const managerOptions = users.filter((u) => u.role === 'SALES_MANAGER' && u.active).map((m) => ({ value: m.id, label: `${m.name} (${m.email})` }))

  async function run(promise, okMessage, failMessage) {
    try {
      await promise
      toast.success(okMessage)
      await load()
    } catch (error) {
      toast.error(getErrorMessage(error, failMessage))
    }
  }

  async function addSelected(team) {
    const ids = toAdd[team.id] || []
    if (!ids.length) return
    try {
      for (const userId of ids) await addMember(team.id, userId)
      setToAdd((current) => ({ ...current, [team.id]: [] }))
      toast.success(ids.length === 1 ? 'Recruiter added' : `${ids.length} recruiters added`)
      await load()
    } catch (error) {
      toast.error(getErrorMessage(error, 'Could not add the recruiter(s)'))
    }
  }

  function openForm(team) {
    setNameError(null)
    setFormOpen(team ?? 'new')
    setTeamForm(
      team
        ? { name: team.name, salesLeadId: team.salesLead?.id, salesLead2Id: team.salesLead2?.id, salesManagerId: team.salesManager?.id }
        : { name: '', salesLeadId: undefined, salesLead2Id: undefined, salesManagerId: undefined },
    )
  }

  async function handleOk() {
    if (!teamForm.name.trim()) return setNameError('Enter a team name')
    const isNew = formOpen === 'new'
    setSaving(true)
    try {
      const payload = { name: teamForm.name, salesLeadId: teamForm.salesLeadId, salesLead2Id: teamForm.salesLead2Id, salesManagerId: teamForm.salesManagerId }
      if (isNew) await createTeam(payload)
      else await updateTeam(formOpen.id, payload)
      toast.success(isNew ? 'Team created' : 'Team updated')
      setFormOpen(null)
      await load()
    } catch (error) {
      toast.error(getErrorMessage(error, 'Could not save the team'))
    } finally {
      setSaving(false)
    }
  }

  async function removeTeam(team) {
    const ok = await confirm({
      title: `Delete "${team.name}"?`,
      description: 'Its recruiters and candidates are unassigned (not deleted).',
      confirmText: 'Delete',
      danger: true,
    })
    if (ok) {
      setManageId(null)
      run(deleteTeam(team.id), `Team "${team.name}" deleted`, 'Could not delete the team')
    }
  }

  async function removeRecruiter(team, r) {
    const ok = await confirm({ title: `Remove ${r.name} from ${team.name}?`, confirmText: 'Remove', danger: true })
    if (ok) run(removeMember(team.id, r.id), 'Recruiter removed', 'Could not remove the recruiter')
  }

  const visibleTeams = isAdmin
    ? teams
    : teams.filter((t) => t.salesLead?.id === user.id || t.salesManager?.id === user.id || t.id === user.teamId)

  // Analytics strip, over the teams this user can see.
  const totalRecruiters = visibleTeams.reduce((sum, t) => sum + recruiterCount(t), 0)
  const teamStats = [
    { title: 'Teams', value: visibleTeams.length, icon: <ApartmentOutlined />, color: '#4f46e5', background: '#eef2ff' },
    { title: 'Recruiters', value: totalRecruiters, icon: <TeamOutlined />, color: '#16a34a', background: '#f0fdf4' },
    {
      title: 'Needs a lead',
      value: visibleTeams.filter((t) => teamLeads(t).length === 0).length,
      icon: <WarningOutlined />,
      color: '#d97706',
      background: '#fffbeb',
    },
    { title: 'No manager', value: visibleTeams.filter((t) => !t.salesManager).length, icon: <UserOutlined />, color: '#475569', background: '#f1f5f9' },
  ]

  const term = search.trim().toLowerCase()
  let shownTeams = term ? visibleTeams.filter((t) => t.name.toLowerCase().includes(term)) : visibleTeams
  if (managerFilter === 'none') shownTeams = shownTeams.filter((t) => !t.salesManager)
  else if (managerFilter) shownTeams = shownTeams.filter((t) => t.salesManager?.id === managerFilter)
  if (coverageFilter === 'needs-lead') shownTeams = shownTeams.filter((t) => teamLeads(t).length === 0)
  else if (coverageFilter === 'no-recruiters') shownTeams = shownTeams.filter((t) => recruiterCount(t) === 0)
  else if (coverageFilter === 'full') shownTeams = shownTeams.filter((t) => teamLeads(t).length > 0 && recruiterCount(t) > 0)

  // The team whose manage drawer is open — re-derived from state so it stays fresh after a reload
  const manageTeam = manageId != null ? visibleTeams.find((t) => t.id === manageId) ?? null : null

  function recruiterCount(team) {
    return team.members.filter((m) => m.role === 'RECRUITER').length
  }

  function TeamCard({ team }) {
    const count = recruiterCount(team)
    return (
      <button
        type="button"
        onClick={() => setManageId(team.id)}
        className="group flex h-full flex-col rounded-2xl border border-line bg-white p-5 text-left shadow-[var(--shadow-card)] transition-all duration-200 hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-[var(--shadow-lift)]"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate text-[15px] font-bold text-ink">{team.name}</div>
            <div className="mt-0.5 text-xs text-muted">
              {count} recruiter{count === 1 ? '' : 's'}
            </div>
          </div>
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand transition-transform duration-200 group-hover:scale-105">
            <ApartmentOutlined />
          </span>
        </div>
        <div className="mt-4 space-y-1.5 text-sm">
          <div className="flex items-center gap-2">
            <span className="w-16 shrink-0 text-xs font-medium uppercase tracking-wide text-faint">{teamLeads(team).length > 1 ? 'Leads' : 'Lead'}</span>
            <span className="truncate text-ink">{teamLeads(team).map((l) => l.name).join(', ') || '— none —'}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-16 shrink-0 text-xs font-medium uppercase tracking-wide text-faint">Manager</span>
            <span className="truncate text-ink">{team.salesManager?.name ?? '— none —'}</span>
          </div>
        </div>
        <div className="mt-4 flex items-center gap-1 text-sm font-semibold text-brand">
          Manage
          <RightOutlined className="text-[11px] transition-transform duration-200 group-hover:translate-x-0.5" />
        </div>
      </button>
    )
  }

  // The management panel shown in the drawer for the selected team
  function ManagePanel({ team }) {
    const teamRecruiters = team.members.filter((m) => m.role === 'RECRUITER')
    const addable = recruiters.filter((r) => !r.teamId)
    const picked = toAdd[team.id] || []
    return (
      <div className="space-y-6">
        {isAdmin && (
          <div className="flex gap-2">
            <Button size="sm" icon={<EditOutlined />} onClick={() => openForm(team)}>
              Rename
            </Button>
            <Button size="sm" variant="danger-ghost" icon={<DeleteOutlined />} onClick={() => removeTeam(team)}>
              Delete team
            </Button>
          </div>
        )}

        <div>
          <p className="text-sm font-semibold text-ink">Sales Leads</p>
          {isAdmin ? (
            <>
              <p className="mb-2 mt-0.5 text-xs text-muted">Up to two. Either one approves this team&apos;s candidates, and both are emailed.</p>
              <div className="space-y-2">
                <Select
                  placeholder="Sales Lead 1"
                  allowClear
                  value={team.salesLead?.id}
                  options={leadOptions.filter((o) => o.value !== team.salesLead2?.id)}
                  onChange={(userId) =>
                    userId
                      ? run(assignSalesLead(team.id, userId), 'Sales Lead updated', 'Could not set the lead')
                      : run(removeSalesLead(team.id), 'Sales Lead removed', 'Could not remove the lead')
                  }
                />
                <Select
                  placeholder="Sales Lead 2 (optional)"
                  allowClear
                  value={team.salesLead2?.id}
                  options={leadOptions.filter((o) => o.value !== team.salesLead?.id)}
                  onChange={(userId) =>
                    userId
                      ? run(assignSalesLead2(team.id, userId), 'Second Sales Lead updated', 'Could not set the lead')
                      : run(removeSalesLead2(team.id), 'Second Sales Lead removed', 'Could not remove the lead')
                  }
                />
              </div>
            </>
          ) : (
            <p className="mt-0.5 text-sm text-ink">{teamLeads(team).map((l) => l.name).join(', ') || '— none —'}</p>
          )}
        </div>

        <div>
          <p className="text-sm font-semibold text-ink">Sales Manager</p>
          {isAdmin ? (
            <>
              <p className="mb-2 mt-0.5 text-xs text-muted">Oversees this team (and others) and can approve its candidates, just like the Sales Lead. Either one is enough.</p>
              <Select
                placeholder="Choose a Sales Manager"
                allowClear
                value={team.salesManager?.id}
                options={managerOptions}
                onChange={(userId) =>
                  userId
                    ? run(assignSalesManager(team.id, userId), 'Sales Manager updated', 'Could not set the manager')
                    : run(removeSalesManager(team.id), 'Sales Manager removed', 'Could not remove the manager')
                }
              />
            </>
          ) : (
            <p className="mt-0.5 text-sm text-ink">{team.salesManager ? team.salesManager.name : '— none —'}</p>
          )}
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold text-ink">Recruiters ({teamRecruiters.length})</p>
          {teamRecruiters.length === 0 ? (
            <p className="text-sm text-muted">No recruiters in this team yet.</p>
          ) : (
            <ul className="divide-y divide-line rounded-xl border border-line">
              {teamRecruiters.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium text-ink">{r.name}</div>
                    <div className="truncate text-xs text-muted">{r.email}</div>
                  </div>
                  <Button size="sm" variant="danger-ghost" icon={<DeleteOutlined />} onClick={() => removeRecruiter(team, r)}>
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4">
            <p className="mb-2 text-sm font-semibold text-ink">Add recruiters</p>
            {addable.length === 0 ? (
              <p className="text-sm text-muted">
                No unassigned recruiters available. A recruiter already in a team must be removed first (or create new recruiters on the Users page).
              </p>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  {addable.map((r) => {
                    const on = picked.includes(r.id)
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setToAdd((cur) => ({ ...cur, [team.id]: on ? picked.filter((x) => x !== r.id) : [...picked, r.id] }))}
                        className={cn(
                          'rounded-full border px-3 py-1 text-sm transition-colors',
                          on ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink hover:border-brand',
                        )}
                      >
                        {r.name}
                      </button>
                    )
                  })}
                </div>
                <Button variant="primary" icon={<PlusOutlined />} className="mt-3" disabled={!picked.length} onClick={() => addSelected(team)}>
                  Add {picked.length || ''} {picked.length === 1 ? 'recruiter' : 'recruiters'}
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <>
      <PageHeader
        title={isAdmin ? 'Teams' : user.role === 'SALES_MANAGER' ? 'My Teams' : 'My Team'}
        subtitle={isAdmin ? 'Create teams, assign a Sales Lead and Sales Manager, and manage recruiters.' : 'Add or remove the recruiters in your team(s).'}
        extra={
          isAdmin ? (
            <Button variant="primary" icon={<PlusOutlined />} onClick={() => openForm(null)}>
              Create team
            </Button>
          ) : null
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {teamStats.map((s) => (
          <MiniStat key={s.title} {...s} loading={loading} />
        ))}
      </div>

      {loading ? (
        <CenterSpinner />
      ) : visibleTeams.length === 0 ? (
        <Card>
          <p className="py-8 text-center text-muted">No teams to show.</p>
        </Card>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <Input
                className="w-full sm:w-64"
                prefix={<SearchOutlined />}
                placeholder="Search teams"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              {isAdmin && (
                <Select
                  className="w-full sm:w-52"
                  placeholder="Any manager"
                  allowClear
                  value={managerFilter}
                  onChange={setManagerFilter}
                  options={[{ value: 'none', label: 'No manager' }, ...managerOptions]}
                />
              )}
              <Select
                className="w-full sm:w-48"
                placeholder="Any coverage"
                allowClear
                value={coverageFilter}
                onChange={setCoverageFilter}
                options={[
                  { value: 'needs-lead', label: 'Needs a lead' },
                  { value: 'no-recruiters', label: 'No recruiters' },
                  { value: 'full', label: 'Lead + recruiters' },
                ]}
              />
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm text-muted">
                {shownTeams.length} of {visibleTeams.length} team{visibleTeams.length === 1 ? '' : 's'}
              </span>
              {/* Grid / list view toggle */}
              <div className="inline-flex rounded-xl border border-line bg-white p-1">
                <button
                  type="button"
                  onClick={() => changeView('grid')}
                  aria-label="Grid view"
                  title="Grid view"
                  className={cn('grid size-8 place-items-center rounded-lg transition-colors', view === 'grid' ? 'bg-brand text-white' : 'text-muted hover:text-ink')}
                >
                  <AppstoreOutlined />
                </button>
                <button
                  type="button"
                  onClick={() => changeView('list')}
                  aria-label="List view"
                  title="List view"
                  className={cn('grid size-8 place-items-center rounded-lg transition-colors', view === 'list' ? 'bg-brand text-white' : 'text-muted hover:text-ink')}
                >
                  <UnorderedListOutlined />
                </button>
              </div>
            </div>
          </div>

          {shownTeams.length === 0 ? (
            <Card>
              <p className="py-8 text-center text-muted">No teams match your search or filters.</p>
            </Card>
          ) : view === 'grid' ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {shownTeams.map((team) => (
                <TeamCard key={team.id} team={team} />
              ))}
            </div>
          ) : (
            <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white shadow-[var(--shadow-card)]">
              {shownTeams.map((team) => {
                const count = recruiterCount(team)
                return (
                  <button
                    key={team.id}
                    type="button"
                    onClick={() => setManageId(team.id)}
                    className="flex w-full items-center gap-4 px-4 py-3 text-left transition-colors hover:bg-brand-soft/50"
                  >
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand">
                      <ApartmentOutlined />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold text-ink">{team.name}</div>
                      <div className="truncate text-xs text-muted">
                        {teamLeads(team).length > 1 ? 'Leads' : 'Lead'}: {teamLeads(team).map((l) => l.name).join(', ') || '— none —'} · Manager:{' '}
                        {team.salesManager?.name ?? '— none —'} · {count} recruiter{count === 1 ? '' : 's'}
                      </div>
                    </div>
                    <span className="hidden text-sm font-semibold text-brand sm:inline">Manage</span>
                    <RightOutlined className="shrink-0 text-faint" />
                  </button>
                )
              })}
            </div>
          )}
        </>
      )}

      {/* Manage one team */}
      <Drawer open={!!manageTeam} onClose={() => setManageId(null)} width={480} title={manageTeam ? manageTeam.name : ''}>
        {manageTeam && <ManagePanel team={manageTeam} />}
      </Drawer>

      {/* Create / rename team */}
      <Modal
        open={!!formOpen}
        onClose={() => setFormOpen(null)}
        title={formOpen === 'new' ? 'Create team' : 'Rename team'}
        footer={
          <>
            <Button variant="default" onClick={() => setFormOpen(null)}>
              Cancel
            </Button>
            <Button variant="primary" loading={saving} onClick={handleOk}>
              {formOpen === 'new' ? 'Create' : 'Save'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Team name" required error={nameError}>
            <Input
              value={teamForm.name}
              invalid={!!nameError}
              onChange={(e) => {
                setTeamForm((f) => ({ ...f, name: e.target.value }))
                setNameError(null)
              }}
            />
          </Field>
          <Field label="Sales Lead (optional)">
            <Select allowClear placeholder="Choose a Sales Lead" options={leadOptions.filter((o) => o.value !== teamForm.salesLead2Id)} value={teamForm.salesLeadId} onChange={(val) => setTeamForm((f) => ({ ...f, salesLeadId: val }))} />
          </Field>
          <Field label="Second Sales Lead (optional)" hint="A team can have up to two leads; either approves and both are emailed.">
            <Select allowClear placeholder="Choose a second Sales Lead" options={leadOptions.filter((o) => o.value !== teamForm.salesLeadId)} value={teamForm.salesLead2Id} onChange={(val) => setTeamForm((f) => ({ ...f, salesLead2Id: val }))} />
          </Field>
          <Field label="Sales Manager (optional)" hint="A Sales Manager can oversee several teams. To take one away, open its Manage panel.">
            <Select allowClear placeholder="Choose a Sales Manager" options={managerOptions} value={teamForm.salesManagerId} onChange={(val) => setTeamForm((f) => ({ ...f, salesManagerId: val }))} />
          </Field>
        </div>
      </Modal>
    </>
  )
}
