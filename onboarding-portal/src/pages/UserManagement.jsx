import { useEffect, useState } from 'react'
import {
  CheckCircleOutlined,
  DeleteOutlined,
  EditOutlined,
  FilterOutlined,
  KeyOutlined,
  StopOutlined,
  TeamOutlined,
  UndoOutlined,
  UserAddOutlined,
} from '@ant-design/icons'
import { deleteUserPermanently, getUsers, updateUser } from '../api/users.js'
import { listTeams } from '../api/teams.js'
import MiniStat from '../components/MiniStat.jsx'
import NameAvatar from '../components/NameAvatar.jsx'
import PageHeader from '../components/PageHeader.jsx'
import UserFormModal from '../components/UserFormModal.jsx'
import { Badge, Button, Card, Input, Select, Table, Pagination, Tooltip, cn, useConfirm, useToast } from '../ui/index.js'
import { useAuth } from '../context/AuthContext.js'
import { getErrorMessage } from '../utils/errors.js'
import { formatDateTime, formatRelative } from '../utils/format.js'
import { ENTITY_ROLES, ROLE_LABELS, ROLE_OPTIONS } from '../utils/roles.js'
import { tagColor } from '../utils/colors.js'

// A color per role tag, so roles are easy to tell apart in the table
const ROLE_COLORS = {
  RECRUITER: 'blue',
  SALES_LEAD: 'geekblue',
  SALES_MANAGER: 'green',
  HR: 'cyan',
  CONTRACTS: 'purple',
  PAYROLL: 'gold',
  ACCOUNTS: 'orange',
  ADMIN: 'volcano',
  SUPER_ADMIN: 'magenta',
}

export default function UserManagement() {
  const { user: currentUser } = useAuth()
  const toast = useToast()
  const confirm = useConfirm()
  const [users, setUsers] = useState([])
  const [teams, setTeams] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState(undefined)
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [editing, setEditing] = useState(null)

  useEffect(() => {
    Promise.all([getUsers(), listTeams()])
      .then(([usersData, teamsData]) => {
        setUsers(usersData)
        setTeams(teamsData)
      })
      .catch((error) => toast.error(getErrorMessage(error, 'Could not load users')))
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function upsertUser(saved) {
    setUsers((previous) =>
      previous.some((u) => u.id === saved.id) ? previous.map((u) => (u.id === saved.id ? saved : u)) : [...previous, saved],
    )
  }

  async function removeUser(user) {
    const ok = await confirm({
      title: `Permanently delete ${user.name}?`,
      description: "This can't be undone. (Blocked if they've submitted candidates — deactivate instead.)",
      confirmText: 'Delete',
      danger: true,
    })
    if (!ok) return
    try {
      await deleteUserPermanently(user.id)
      setUsers((previous) => previous.filter((u) => u.id !== user.id))
      toast.success(`${user.name} permanently deleted`)
    } catch (error) {
      toast.error(error.response?.data?.message ?? getErrorMessage(error, 'Could not delete the user'))
    }
  }

  async function toggleActive(user) {
    const ok = await confirm({
      title: user.active ? `Deactivate ${user.name}?` : `Activate ${user.name}?`,
      description: user.active ? "They won't be able to sign in." : 'They will be able to sign in again.',
      confirmText: user.active ? 'Deactivate' : 'Activate',
      danger: user.active,
    })
    if (!ok) return
    try {
      const saved = await updateUser(user.id, { ...user, active: !user.active })
      upsertUser(saved)
      toast.success(saved.active ? `${saved.name} can sign in again` : `${saved.name} deactivated`)
    } catch (error) {
      toast.error(error.response?.data?.errors?.[0]?.message ?? getErrorMessage(error, 'Could not update the user'))
    }
  }

  const term = search.trim().toLowerCase()
  const shownUsers = users.filter(
    (u) =>
      (!roleFilter || u.role === roleFilter) &&
      (!term || u.name.toLowerCase().includes(term) || u.email.toLowerCase().includes(term)),
  )
  const pageUsers = shownUsers.slice(page * pageSize, (page + 1) * pageSize)

  // A Sales Manager has no single team; they oversee several (teams.sales_manager_id).
  // Build managerId → [team names] so the Team column can list them all.
  const teamsByManager = {}
  for (const t of teams) {
    if (t.salesManager) (teamsByManager[t.salesManager.id] ??= []).push(t.name)
  }

  // How many users hold each role (over every user, not just the filtered page).
  const roleCounts = {}
  for (const u of users) roleCounts[u.role] = (roleCounts[u.role] ?? 0) + 1

  // Analytics strip (computed over every user, not just the filtered page).
  const userStats = [
    { title: 'Total users', value: users.length, icon: <TeamOutlined />, color: '#4f46e5', background: '#eef2ff' },
    { title: 'Active', value: users.filter((u) => u.active).length, icon: <CheckCircleOutlined />, color: '#16a34a', background: '#f0fdf4' },
    { title: 'Deactivated', value: users.filter((u) => !u.active).length, icon: <StopOutlined />, color: '#475569', background: '#f1f5f9' },
    {
      title: 'Awaiting password set-up',
      value: users.filter((u) => u.active && u.mustChangePassword).length,
      icon: <KeyOutlined />,
      color: '#d97706',
      background: '#fffbeb',
    },
  ]

  const columns = [
    {
      title: 'User',
      dataIndex: 'name',
      render: (name, user) => (
        <div className="flex items-center gap-3">
          <NameAvatar name={name} />
          <div className="leading-tight">
            <span className="font-semibold text-ink">{name}</span>
            {user.id === currentUser.id && <Badge tone="neutral" className="ml-2">You</Badge>}
            <div className="text-xs text-muted">{user.email}</div>
          </div>
        </div>
      ),
    },
    { title: 'Role', dataIndex: 'role', render: (role) => <Badge color={tagColor(ROLE_COLORS[role])}>{ROLE_LABELS[role]}</Badge> },
    {
      title: 'Team / Entity',
      dataIndex: 'teamName',
      render: (teamName, user) => {
        // HR / Contracts / Payroll / Accounts belong to an entity, not a team.
        if (ENTITY_ROLES.includes(user.role)) {
          return user.internalEntity ? <Badge tone="neutral">{user.internalEntity}</Badge> : '—'
        }
        if (user.role === 'SALES_MANAGER') {
          const names = teamsByManager[user.id] ?? []
          return names.length ? (
            <div className="flex flex-wrap gap-1">
              {names.map((n) => (
                <Badge key={n} tone="neutral">
                  {n}
                </Badge>
              ))}
            </div>
          ) : (
            '—'
          )
        }
        return teamName ?? '—'
      },
    },
    { title: 'Location', dataIndex: 'location', render: (location) => location ?? '—' },
    {
      title: 'Status',
      dataIndex: 'active',
      render: (active, user) => (
        <div className="flex flex-wrap gap-1">
          {active ? <Badge tone="success">Active</Badge> : <Badge tone="neutral">Deactivated</Badge>}
          {active && user.mustChangePassword && <Badge tone="warning">Temporary password</Badge>}
        </div>
      ),
    },
    {
      title: 'Last sign-in',
      dataIndex: 'lastLoginAt',
      render: (at) => (at ? <Tooltip title={formatDateTime(at)}><span className="text-muted">{formatRelative(at)}</span></Tooltip> : <span className="text-muted">Never</span>),
    },
    {
      title: '',
      key: 'actions',
      align: 'right',
      render: (_, user) => {
        const isSelf = user.id === currentUser.id
        const canManageRow = currentUser.role === 'SUPER_ADMIN' || (currentUser.role === 'ADMIN' && user.role !== 'SUPER_ADMIN')
        if (!canManageRow) return <span className="text-muted">—</span>
        return (
          <div className="flex justify-end gap-2">
            <Button size="sm" icon={<EditOutlined />} onClick={() => setEditing(user)}>
              Edit
            </Button>
            {!isSelf && (
              <Button size="sm" variant={user.active ? 'danger-ghost' : 'default'} icon={user.active ? <StopOutlined /> : <UndoOutlined />} onClick={() => toggleActive(user)}>
                {user.active ? 'Deactivate' : 'Activate'}
              </Button>
            )}
            {!isSelf && (
              <Button size="sm" variant="danger-ghost" icon={<DeleteOutlined />} onClick={() => removeUser(user)}>
                Delete
              </Button>
            )}
          </div>
        )
      },
    },
  ]

  return (
    <>
      <PageHeader
        title="Users"
        subtitle="Everyone who can sign in to the portal, their role and team."
        extra={
          <Button variant="primary" icon={<UserAddOutlined />} onClick={() => setEditing('new')}>
            Add user
          </Button>
        }
      />

      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {userStats.map((s) => (
          <MiniStat key={s.title} {...s} loading={loading} />
        ))}
      </div>

      <Card className="mb-5" bodyClassName="p-4">
        <p className="mb-3 text-sm font-semibold text-ink">Users by role</p>
        <div className="flex flex-wrap gap-2">
          {ROLE_OPTIONS.map(({ value, label }) => {
            const active = roleFilter === value
            return (
              <button
                key={value}
                type="button"
                title={active ? 'Clear filter' : `Show only ${label}`}
                onClick={() => {
                  setRoleFilter(active ? undefined : value)
                  setPage(0)
                }}
                className={cn(
                  'flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors',
                  active ? 'border-brand bg-brand-soft' : 'border-line bg-white hover:border-brand/40',
                )}
              >
                <Badge color={tagColor(ROLE_COLORS[value])}>{label}</Badge>
                <span className="font-semibold tabular-nums text-ink">{roleCounts[value] ?? 0}</span>
              </button>
            )
          })}
        </div>
      </Card>

      <Card>
        <div className="mb-4 flex flex-wrap gap-3">
          <Input
            className="max-w-sm flex-1"
            placeholder="Search name or email"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(0)
            }}
          />
          <Select
            className="w-full sm:w-56"
            placeholder="All roles"
            allowClear
            options={ROLE_OPTIONS}
            value={roleFilter}
            onChange={(value) => {
              setRoleFilter(value)
              setPage(0)
            }}
          />
          <span className="hidden items-center text-faint sm:flex">
            <FilterOutlined />
          </span>
        </div>

        <Table columns={columns} data={pageUsers} loading={loading} empty="No users match." />
        <Pagination
          current={page}
          pageSize={pageSize}
          total={shownUsers.length}
          label="users"
          onChange={(p, size) => {
            setPage(p)
            setPageSize(size)
          }}
        />
      </Card>

      {editing && (
        <UserFormModal
          user={editing === 'new' ? null : editing}
          teams={teams}
          currentUserId={currentUser.id}
          onCancel={() => setEditing(null)}
          onSaved={(saved) => {
            upsertUser(saved)
            setEditing(null)
          }}
        />
      )}
    </>
  )
}
