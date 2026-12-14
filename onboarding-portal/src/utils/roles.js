// Friendly names for the role codes the backend sends (e.g. SALES_LEAD → "Sales Lead")
export const ROLE_LABELS = {
  RECRUITER: 'Recruiter',
  SALES_LEAD: 'Sales Lead',
  // Oversees several teams; approves/declines like a Sales Lead (either one is enough).
  SALES_MANAGER: 'Sales Manager',
  HR: 'HR',
  CONTRACTS: 'Contracts',
  PAYROLL: 'Payroll',
  ACCOUNTS: 'Accounts',
  // Manages users and teams only — no candidate access.
  ADMIN: 'Admin',
  SUPER_ADMIN: 'Super Admin',
}

// Options for a role dropdown: [{ value: 'RECRUITER', label: 'Recruiter' }, ...]
export const ROLE_OPTIONS = Object.entries(ROLE_LABELS).map(([value, label]) => ({ value, label }))

// Roles tied to a single team via users.team_id (Recruiter = member, Sales Lead = leads it).
// A Sales Manager is not here: they oversee several teams (picked separately in the user form).
export const TEAM_ROLES = ['RECRUITER', 'SALES_LEAD']

// Roles that have an office location on their profile (everyone except the Super Admin)
export const LOCATION_ROLES = ['RECRUITER', 'SALES_LEAD', 'SALES_MANAGER', 'HR', 'CONTRACTS', 'PAYROLL', 'ACCOUNTS', 'ADMIN']

// Roles scoped to one placement entity: HR, Contracts, Payroll and Accounts. Each entity has its own,
// and they only see their entity's candidates (users.internal_entity on the backend).
export const ENTITY_ROLES = ['HR', 'CONTRACTS', 'PAYROLL', 'ACCOUNTS']

// Roles that take part in the candidate workflow (everyone except Admin, who only
// manages users and teams). Used to gate the candidate pages/menu.
export const CANDIDATE_ROLES = [
  'RECRUITER',
  'SALES_LEAD',
  'SALES_MANAGER',
  'HR',
  'CONTRACTS',
  'PAYROLL',
  'ACCOUNTS',
  'SUPER_ADMIN',
]

// Where each role lands after login. Admin has no candidate access, so it starts
// on the Users page; the Super Admin on their dashboard; everyone else on Candidates.
export function homePathForRole(role) {
  if (role === 'SUPER_ADMIN') return '/admin'
  if (role === 'ADMIN') return '/admin/users'
  return '/candidates'
}
