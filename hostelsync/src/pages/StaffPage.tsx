import { useMemo, useState } from 'react';
import { Ban, MailPlus, MoreHorizontal, Pencil, RotateCcw, UserCog, X } from 'lucide-react';
import { useBlocks, useInvitations, useReport, useStaffList } from '../hooks/queries';
import { useAction } from '../hooks/useAction';
import { Avatar, ConfirmDialog, PageHeader } from '../components/ui/Misc';
import { Button, IconButton } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Menu } from '../components/ui/Menu';
import { EmptyState, ErrorState, ListSkeleton } from '../components/ui/States';
import { EditStaffDialog, InviteStaffDialog } from '../components/staff/StaffDialogs';
import { staffService, type StaffMember } from '../services/staffService';
import { profileService } from '../services/profileService';
import { EMPLOYMENT, SHIFT } from '../lib/constants';
import { formatDate, timeAgo, toISODate } from '../lib/format';

export default function StaffPage() {
  const staff = useStaffList();
  const invitations = useInvitations();
  const blocks = useBlocks();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [editing, setEditing] = useState<StaffMember | null>(null);
  const [suspending, setSuspending] = useState<StaffMember | null>(null);

  const range = useMemo(() => {
    const to = new Date();
    const from = new Date();
    from.setDate(from.getDate() - 30);
    return { from: toISODate(from), to: toISODate(to) };
  }, []);
  const report = useReport(range.from, range.to);
  const perf = (id: string) => report.data?.staff.find((s) => s.id === id);

  const revoke = useAction(staffService.revokeInvitation, { success: 'Invitation revoked', invalidate: [['invitations']] });
  const setStatus = useAction((p: { id: string; status: 'active' | 'suspended' }) => profileService.setAccountStatus(p.id, p.status), {
    success: (_r, p) => (p.status === 'suspended' ? 'Staff account suspended' : 'Staff account reactivated'),
    invalidate: [['staff'], ['directory']],
    onSuccess: () => setSuspending(null),
  });

  const pending = (invitations.data ?? []).filter((i) => i.status === 'pending');
  const blockName = (id: string | null) => blocks.data?.find((b) => b.id === id)?.block_name ?? 'All blocks';

  return (
    <>
      <PageHeader
        title="Staff"
        description="Housekeeping team, shifts and their last 30 days of work."
        actions={
          <Button variant="primary" icon={<MailPlus />} onClick={() => setInviteOpen(true)}>
            Invite staff
          </Button>
        }
      />

      <Card>
        {staff.isLoading ? (
          <ListSkeleton rows={4} />
        ) : staff.isError ? (
          <ErrorState error={staff.error} onRetry={() => staff.refetch()} />
        ) : (staff.data ?? []).length === 0 ? (
          <EmptyState
            icon={<UserCog />}
            title="No staff accounts yet"
            description="Invite your housekeeping staff by e-mail. Their account becomes staff when they sign up with that address."
            action={<Button variant="primary" icon={<MailPlus />} onClick={() => setInviteOpen(true)}>Invite staff</Button>}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[13px]">
              <thead className="border-b border-line bg-subtle/60 text-[12px] text-ink-3">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Staff member</th>
                  <th className="px-3 py-2.5 font-medium">Shift</th>
                  <th className="px-3 py-2.5 font-medium">Block</th>
                  <th className="px-3 py-2.5 text-right font-medium">Assigned</th>
                  <th className="px-3 py-2.5 text-right font-medium">Verified</th>
                  <th className="px-3 py-2.5 text-right font-medium">Disputed</th>
                  <th className="px-3 py-2.5 text-right font-medium">Open jobs</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="w-12" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {(staff.data ?? []).map((s) => {
                  const p = perf(s.id);
                  const st = s.staff?.employment_status ?? 'active';
                  return (
                    <tr key={s.id} className="hover:bg-subtle/40">
                      <td className="px-5 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <Avatar name={s.full_name} size="sm" />
                          <div>
                            <p className="font-medium">{s.full_name}</p>
                            <p className="text-[12px] text-ink-3">{s.phone ?? s.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-ink-2">{s.staff ? SHIFT[s.staff.shift] : '—'}</td>
                      <td className="px-3 py-2.5 text-ink-2">{blockName(s.staff?.assigned_block_id ?? null)}</td>
                      <td className="tabular px-3 py-2.5 text-right">{p?.assigned ?? '—'}</td>
                      <td className="tabular px-3 py-2.5 text-right">{p?.verified ?? '—'}</td>
                      <td className="tabular px-3 py-2.5 text-right">
                        {p ? <span className={p.disputed ? 'font-medium text-danger-600' : undefined}>{p.disputed}</span> : '—'}
                      </td>
                      <td className="tabular px-3 py-2.5 text-right">{p?.complaints_open ?? '—'}</td>
                      <td className="px-3 py-2.5">
                        {s.account_status === 'suspended' ? (
                          <Badge tone="danger">Suspended</Badge>
                        ) : (
                          <Badge tone={EMPLOYMENT[st].tone}>{EMPLOYMENT[st].label}</Badge>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <Menu
                          trigger={({ toggle }) => (
                            <IconButton label={`Actions for ${s.full_name}`} size="sm" onClick={toggle}>
                              <MoreHorizontal />
                            </IconButton>
                          )}
                          items={[
                            { label: 'Edit shift & status', icon: <Pencil />, onSelect: () => setEditing(s) },
                            'divider',
                            s.account_status === 'active'
                              ? { label: 'Suspend account', icon: <Ban />, danger: true, onSelect: () => setSuspending(s) }
                              : { label: 'Reactivate account', icon: <RotateCcw />, onSelect: () => setStatus.mutate({ id: s.id, status: 'active' }) },
                          ]}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="mt-5">
        <CardHeader title="Invitations" description="Pending invitations become staff accounts on sign-up." icon={<MailPlus />} />
        {invitations.isLoading ? (
          <ListSkeleton rows={2} />
        ) : (invitations.data ?? []).length === 0 ? (
          <EmptyState compact title="No invitations sent" />
        ) : (
          <ul className="divide-y divide-line">
            {(invitations.data ?? []).slice(0, 20).map((i) => (
              <li key={i.id} className="flex items-center gap-3 px-4 py-2.5 sm:px-5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-medium">{i.full_name}</p>
                  <p className="truncate text-[12px] text-ink-3">
                    {i.email} · {SHIFT[i.shift].split(' ·')[0]} · {blockName(i.assigned_block_id)} · sent {timeAgo(i.created_at)}
                  </p>
                </div>
                <Badge tone={i.status === 'pending' ? 'warning' : i.status === 'accepted' ? 'success' : 'neutral'}>
                  {i.status === 'pending' ? 'Pending' : i.status === 'accepted' ? `Joined ${formatDate(i.accepted_at)}` : 'Revoked'}
                </Badge>
                {i.status === 'pending' && (
                  <IconButton label={`Revoke invitation for ${i.email}`} size="sm" onClick={() => revoke.mutate(i.id)}>
                    <X />
                  </IconButton>
                )}
              </li>
            ))}
          </ul>
        )}
        {pending.length > 0 && (
          <p className="border-t border-line px-5 py-2.5 text-[12.5px] text-ink-3">
            Ask invited staff to sign up at <span className="font-mono">{window.location.origin}/sign-up</span> with the invited e-mail.
          </p>
        )}
      </Card>

      <InviteStaffDialog open={inviteOpen} onClose={() => setInviteOpen(false)} />
      <EditStaffDialog member={editing} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={!!suspending}
        onClose={() => setSuspending(null)}
        title={`Suspend ${suspending?.full_name ?? ''}?`}
        description="They lose access immediately. Reassign their open tasks afterwards."
        tone="danger"
        confirmLabel="Suspend"
        loading={setStatus.isPending}
        onConfirm={() => suspending && setStatus.mutate({ id: suspending.id, status: 'suspended' })}
      />
    </>
  );
}
