import { useState } from 'react';
import { History } from 'lucide-react';
import { useAudit, useDirectory } from '../hooks/queries';
import { PageHeader, Pagination, SearchInput } from '../components/ui/Misc';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Select } from '../components/ui/Field';
import { EmptyState, ErrorState, ListSkeleton } from '../components/ui/States';
import { describeAudit } from '../lib/audit';
import { formatDateTime } from '../lib/format';

const PAGE = 30;
const ENTITY: Record<string, string> = {
  cleaning_task: 'Cleaning',
  complaint: 'Complaint',
  room: 'Room',
  room_allocation: 'Allocation',
  notice: 'Notice',
  staff: 'Staff & accounts',
  hostel: 'Hostel',
};

export default function AuditLogPage() {
  const [page, setPage] = useState(0);
  const [entity, setEntity] = useState('');
  const [search, setSearch] = useState('');
  const audit = useAudit(page, PAGE, entity || undefined, search.trim() || undefined);
  const { nameOf } = useDirectory();

  return (
    <>
      <PageHeader title="Audit log" description="Every significant action in your hostel, recorded by the database. Entries can’t be edited or deleted from the app." />
      <Card>
        <div className="flex flex-col gap-2 border-b border-line p-3 sm:flex-row sm:px-5">
          <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(0); }} placeholder="Filter by action, e.g. disputed" className="sm:w-72" />
          <Select value={entity} onChange={(e) => { setEntity(e.target.value); setPage(0); }} aria-label="Record type" className="sm:w-48">
            <option value="">All record types</option>
            {Object.entries(ENTITY).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </div>
        {audit.isLoading ? (
          <ListSkeleton rows={8} />
        ) : audit.isError ? (
          <ErrorState error={audit.error} onRetry={() => audit.refetch()} />
        ) : !audit.data?.rows.length ? (
          <EmptyState icon={<History />} title="No entries" description="Actions appear here as people use HostelSync." />
        ) : (
          <>
            <ul className="divide-y divide-line">
              {audit.data.rows.map((a) => (
                <li key={a.id} className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:gap-4 sm:px-5">
                  <span className="tabular w-36 shrink-0 text-[12px] text-ink-3">{formatDateTime(a.created_at)}</span>
                  <p className="min-w-0 flex-1 text-[13px] text-ink-2">
                    <span className="font-medium text-ink">{nameOf(a.actor_id, a.actor_id ? 'Former user' : 'System')}</span> {describeAudit(a)}
                  </p>
                  <Badge tone="neutral" className="self-start sm:self-auto">
                    {ENTITY[a.entity_type] ?? a.entity_type}
                  </Badge>
                </li>
              ))}
            </ul>
            <Pagination page={page} pageSize={PAGE} total={audit.data.total} onPage={setPage} />
          </>
        )}
      </Card>
    </>
  );
}
