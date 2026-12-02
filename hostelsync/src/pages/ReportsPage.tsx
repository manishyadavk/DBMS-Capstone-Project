import { useMemo, useState } from 'react';
import { BarChart3, Download } from 'lucide-react';
import { useReport } from '../hooks/queries';
import { PageHeader, StatCard } from '../components/ui/Misc';
import { Button } from '../components/ui/Button';
import { Card, CardBody, CardHeader } from '../components/ui/Card';
import { Field, Input } from '../components/ui/Field';
import { Select } from '../components/ui/Field';
import { EmptyState, ErrorState, Skeleton } from '../components/ui/States';
import { COMPLAINT_CATEGORY, COMPLAINT_STATUS, SHIFT } from '../lib/constants';
import type { ComplaintCategory, ComplaintStatus, HostelReport } from '../lib/types';
import { formatShortDate, hoursLabel, parseLocalDate, pluralize, toISODate } from '../lib/format';

const PRESETS = [
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: 'custom', label: 'Custom range' },
];

export default function ReportsPage() {
  const [preset, setPreset] = useState('30');
  const [custom, setCustom] = useState(() => {
    const to = new Date();
    const from = new Date();
    from.setDate(from.getDate() - 30);
    return { from: toISODate(from), to: toISODate(to) };
  });
  const range = useMemo(() => {
    if (preset === 'custom') return custom;
    const to = new Date();
    const from = new Date();
    from.setDate(from.getDate() - Number(preset) + 1);
    return { from: toISODate(from), to: toISODate(to) };
  }, [preset, custom]);
  const report = useReport(range.from, range.to);
  const r = report.data;

  const verificationRate = r && r.cleaning.verified + r.cleaning.awaiting_verification + r.cleaning.disputed_open > 0
    ? Math.round((r.cleaning.verified_by_resident / (r.cleaning.verified + r.cleaning.awaiting_verification + r.cleaning.disputed_open)) * 100)
    : null;
  const recleanRate = r && r.cleaning.total ? Math.round((r.cleaning.recleaned / r.cleaning.total) * 100) : null;
  const hasData = r && (r.cleaning.total > 0 || r.complaints.total > 0 || r.rooms.total > 0);

  return (
    <>
      <PageHeader
        title="Reports"
        description="Calculated live from your hostel’s records."
        actions={
          <Button icon={<Download />} disabled={!r} onClick={() => r && downloadCsv(r, range)}>
            Export CSV
          </Button>
        }
      />
      <Card className="mb-5">
        <CardBody className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <Field label="Period" className="sm:w-48">
            {(id) => (
              <Select id={id} value={preset} onChange={(e) => setPreset(e.target.value)}>
                {PRESETS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          {preset === 'custom' && (
            <>
              <Field label="From">{(id) => <Input id={id} type="date" value={custom.from} max={custom.to} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />}</Field>
              <Field label="To">{(id) => <Input id={id} type="date" value={custom.to} min={custom.from} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />}</Field>
            </>
          )}
          <p className="text-[12.5px] text-ink-3 sm:ml-auto">
            {formatShortDate(range.from)} – {formatShortDate(range.to)} · cleaning by scheduled date, complaints by submission date
          </p>
        </CardBody>
      </Card>

      {report.isLoading ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : report.isError ? (
        <Card>
          <ErrorState error={report.error} onRetry={() => report.refetch()} />
        </Card>
      ) : !r || !hasData ? (
        <Card>
          <EmptyState icon={<BarChart3 />} title="No data for this period" description="Reports fill in as rooms, cleaning tasks and complaints are recorded. Nothing here is estimated." />
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Rooms" value={r.rooms.total} hint={`${r.rooms.vacant_rooms} vacant · ${r.rooms.full_rooms} full · ${r.rooms.maintenance} maintenance`} />
            <StatCard
              label="Occupancy"
              value={r.rooms.capacity ? `${Math.round((r.rooms.occupied_beds / r.rooms.capacity) * 100)}%` : '—'}
              hint={`${r.rooms.occupied_beds} of ${r.rooms.capacity} beds`}
              tone="brand"
            />
            <StatCard label="Cleaning tasks" value={r.cleaning.total} hint={`${r.cleaning.verified} verified · ${r.cleaning.scheduled + r.cleaning.in_progress} pending`} />
            <StatCard
              label="Resident verification rate"
              value={verificationRate === null ? '—' : `${verificationRate}%`}
              hint={`Avg. ${hoursLabel(r.cleaning.avg_verification_hours)} to verify`}
              tone="success"
            />
            <StatCard label="Disputed cleanings" value={r.cleaning.ever_disputed} hint={`${r.cleaning.disputed_open} still open`} tone={r.cleaning.disputed_open ? 'danger' : 'neutral'} />
            <StatCard label="Re-clean rate" value={recleanRate === null ? '—' : `${recleanRate}%`} hint={`${pluralize(r.cleaning.recleaned, 'task')} re-cleaned`} tone="warning" />
            <StatCard label="Complaints" value={r.complaints.total} hint={`${r.complaints.open} open · ${r.complaints.urgent_open} high/urgent`} />
            <StatCard label="Avg. resolution time" value={hoursLabel(r.complaints.avg_resolution_hours)} hint={`${r.complaints.resolved} resolved`} />
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <CardHeader title="Cleaning per day" description="Tasks scheduled each day and how they ended" />
              <CardBody>
                <DailyChart data={fillDays(r.cleaning_by_day, range.from, range.to)} />
              </CardBody>
            </Card>
            <Card className="lg:col-span-2">
              <CardHeader title="Complaints by category" />
              <CardBody>
                <CategoryBars data={r.complaints_by_category} total={r.complaints.total} />
                {r.complaints.total > 0 && (
                  <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-3 text-[12.5px] text-ink-3">
                    {(Object.keys(r.complaints_by_status) as ComplaintStatus[]).map((s) => (
                      <span key={s}>
                        {COMPLAINT_STATUS[s].label}: <span className="tabular font-medium text-ink-2">{r.complaints_by_status[s]}</span>
                      </span>
                    ))}
                  </div>
                )}
              </CardBody>
            </Card>
          </div>

          <Card className="mt-5">
            <CardHeader title="Staff workload & completion" description="Cleaning tasks in the selected period" />
            {r.staff.length === 0 ? (
              <EmptyState compact title="No staff yet" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-[13px]">
                  <thead className="border-b border-line bg-subtle/60 text-[12px] text-ink-3">
                    <tr>
                      <th className="px-5 py-2.5 font-medium">Staff</th>
                      <th className="px-3 py-2.5 font-medium">Shift</th>
                      <th className="px-3 py-2.5 text-right font-medium">Assigned</th>
                      <th className="px-3 py-2.5 text-right font-medium">Open</th>
                      <th className="px-3 py-2.5 text-right font-medium">Awaiting</th>
                      <th className="px-3 py-2.5 text-right font-medium">Verified</th>
                      <th className="px-3 py-2.5 text-right font-medium">Disputed</th>
                      <th className="px-5 py-2.5 text-right font-medium">Completion</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {r.staff.map((s) => {
                      const pct = s.assigned ? Math.round((s.verified / s.assigned) * 100) : null;
                      return (
                        <tr key={s.id}>
                          <td className="px-5 py-2.5 font-medium">{s.name}</td>
                          <td className="px-3 py-2.5 text-ink-2">{SHIFT[s.shift].split(' ·')[0]}</td>
                          <td className="tabular px-3 py-2.5 text-right">{s.assigned}</td>
                          <td className="tabular px-3 py-2.5 text-right">{s.open}</td>
                          <td className="tabular px-3 py-2.5 text-right">{s.awaiting}</td>
                          <td className="tabular px-3 py-2.5 text-right">{s.verified}</td>
                          <td className="tabular px-3 py-2.5 text-right">{s.disputed}</td>
                          <td className="px-5 py-2.5">
                            <div className="flex items-center justify-end gap-2">
                              <div className="h-1.5 w-20 overflow-hidden rounded-full bg-muted">
                                <div className="h-full rounded-full bg-brand-500" style={{ width: `${pct ?? 0}%` }} />
                              </div>
                              <span className="tabular w-9 text-right text-ink-2">{pct === null ? '—' : `${pct}%`}</span>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </>
  );
}

function DailyChart({ data }: { data: HostelReport['cleaning_by_day'] }) {
  const [hover, setHover] = useState<number | null>(null);
  if (!data.some((d) => d.total > 0)) return <p className="py-10 text-center text-[13px] text-ink-3">No cleaning scheduled in this period.</p>;
  const max = Math.max(...data.map((d) => d.total), 1);
  const H = 160;
  const h = hover !== null ? data[hover] : null;
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-4 text-[12px] text-ink-3">
        <Legend className="bg-success-600" label="Verified" />
        <Legend className="bg-danger-600" label="Disputed" />
        <Legend className="bg-line-strong" label="Other / pending" />
        <span className="ml-auto tabular text-ink-2">
          {h ? `${formatShortDate(h.date)}: ${h.total} tasks · ${h.verified} verified · ${h.disputed} disputed` : `Peak ${max} tasks/day`}
        </span>
      </div>
      <div className="relative">
        <div className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-line" />
        <div className="pointer-events-none absolute left-0 top-0 -translate-y-1/2 bg-surface pr-1 text-[10.5px] text-ink-4">{max}</div>
        <div className="flex items-end justify-between gap-[2px]" style={{ height: H }} role="img" aria-label="Cleaning tasks per day">
          {data.map((d, i) => {
            const verifiedH = (d.verified / max) * H;
            const disputedH = (Math.min(d.disputed, d.total - d.verified) / max) * H;
            const otherH = Math.max(0, (d.total / max) * H - verifiedH - disputedH);
            return (
              <div
                key={d.date}
                className="group flex h-full min-w-[3px] max-w-7 flex-1 cursor-default flex-col justify-end"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                title={`${formatShortDate(d.date)}: ${d.total} tasks, ${d.verified} verified, ${d.disputed} disputed`}
              >
                <div className={hover === i ? 'opacity-100' : hover !== null ? 'opacity-60' : ''}>
                  {otherH > 0 && <div className="rounded-t-[3px] bg-line-strong" style={{ height: otherH, marginBottom: 2 }} />}
                  {disputedH > 0 && <div className={otherH > 0 ? 'bg-danger-600' : 'rounded-t-[3px] bg-danger-600'} style={{ height: disputedH, marginBottom: verifiedH > 0 ? 2 : 0 }} />}
                  {verifiedH > 0 && <div className={otherH + disputedH > 0 ? 'bg-success-600' : 'rounded-t-[3px] bg-success-600'} style={{ height: verifiedH }} />}
                </div>
              </div>
            );
          })}
        </div>
        <div className="mt-1.5 flex justify-between border-t border-line pt-1 text-[10.5px] text-ink-4">
          <span>{formatShortDate(data[0].date)}</span>
          {data.length > 2 && <span>{formatShortDate(data[Math.floor(data.length / 2)].date)}</span>}
          <span>{formatShortDate(data[data.length - 1].date)}</span>
        </div>
      </div>
    </div>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`size-2.5 rounded-sm ${className}`} />
      {label}
    </span>
  );
}

function CategoryBars({ data, total }: { data: HostelReport['complaints_by_category']; total: number }) {
  const rows = (Object.entries(data) as [ComplaintCategory, number][]).sort((a, b) => b[1] - a[1]);
  if (!rows.length) return <p className="py-10 text-center text-[13px] text-ink-3">No complaints in this period.</p>;
  const max = Math.max(...rows.map((r) => r[1]));
  return (
    <ul className="space-y-3">
      {rows.map(([cat, n]) => (
        <li key={cat} title={`${COMPLAINT_CATEGORY[cat]}: ${n} (${Math.round((n / total) * 100)}%)`}>
          <div className="mb-1 flex justify-between text-[12.5px]">
            <span className="text-ink-2">{COMPLAINT_CATEGORY[cat]}</span>
            <span className="tabular text-ink-2">
              {n} <span className="text-ink-4">· {Math.round((n / total) * 100)}%</span>
            </span>
          </div>
          <div className="h-2 rounded-full bg-subtle">
            <div className="h-full rounded-full bg-brand-500" style={{ width: `${(n / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function downloadCsv(r: HostelReport, range: { from: string; to: string }) {
  const lines: string[][] = [
    ['HostelSync report', `${range.from} to ${range.to}`],
    [],
    ['Metric', 'Value'],
    ['Rooms', String(r.rooms.total)],
    ['Beds occupied', `${r.rooms.occupied_beds}/${r.rooms.capacity}`],
    ['Vacant rooms', String(r.rooms.vacant_rooms)],
    ['Cleaning tasks', String(r.cleaning.total)],
    ['Verified', String(r.cleaning.verified)],
    ['Verified by resident', String(r.cleaning.verified_by_resident)],
    ['Pending', String(r.cleaning.scheduled + r.cleaning.in_progress)],
    ['Awaiting verification', String(r.cleaning.awaiting_verification)],
    ['Disputed (ever)', String(r.cleaning.ever_disputed)],
    ['Re-cleaned', String(r.cleaning.recleaned)],
    ['Avg verification hours', String(r.cleaning.avg_verification_hours ?? '')],
    ['Complaints', String(r.complaints.total)],
    ['Complaints resolved', String(r.complaints.resolved)],
    ['Avg resolution hours', String(r.complaints.avg_resolution_hours ?? '')],
    [],
    ['Date', 'Tasks', 'Verified', 'Disputed'],
    ...r.cleaning_by_day.map((d) => [d.date, String(d.total), String(d.verified), String(d.disputed)]),
    [],
    ['Staff', 'Shift', 'Assigned', 'Open', 'Awaiting', 'Verified', 'Disputed', 'Open complaints'],
    ...r.staff.map((s) => [s.name, s.shift, String(s.assigned), String(s.open), String(s.awaiting), String(s.verified), String(s.disputed), String(s.complaints_open)]),
  ];
  const csv = lines.map((row) => row.map((c) => `"${(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `hostelsync-report-${range.from}-to-${range.to}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/** One entry per calendar day so the time axis is continuous. */
function fillDays(data: HostelReport['cleaning_by_day'], from: string, to: string) {
  const byDate = new Map(data.map((d) => [d.date, d]));
  const out: HostelReport['cleaning_by_day'] = [];
  const d = parseLocalDate(from);
  const end = parseLocalDate(to);
  for (let i = 0; d <= end && i < 400; i++) {
    const key = toISODate(d);
    out.push(byDate.get(key) ?? { date: key, total: 0, verified: 0, disputed: 0 });
    d.setDate(d.getDate() + 1);
  }
  return out;
}
