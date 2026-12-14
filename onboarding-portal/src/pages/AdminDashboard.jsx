import { useEffect, useState } from 'react'
import { getDashboardSummary } from '../api/dashboard.js'
import PageHeader from '../components/PageHeader.jsx'
import CandidateFilters from '../components/CandidateFilters.jsx'
import SummaryCounters from '../components/SummaryCounters.jsx'
import CandidateList from './CandidateList.jsx'
import { useToast } from '../ui/index.js'
import { getErrorMessage } from '../utils/errors.js'

// Super Admin: counts at the top, then the full candidate table (the same one as the Candidates page)
export default function AdminDashboard() {
  const [summary, setSummary] = useState(null)
  const [filters, setFilters] = useState({})
  const toast = useToast()

  useEffect(() => {
    getDashboardSummary(filters)
      .then(setSummary)
      .catch((error) => toast.error(getErrorMessage(error, 'Could not load the summary')))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters])

  return (
    <>
      <PageHeader title="Dashboard" subtitle="Every candidate across all teams and stages." />

      <CandidateFilters filters={filters} onChange={setFilters} />

      <SummaryCounters summary={summary} loading={!summary} />

      <CandidateList embedded filters={filters} />
    </>
  )
}
