import { useEffect, useState } from 'react';
import { Wrench } from 'lucide-react';
import { Dialog } from '../ui/Dialog';
import { Button } from '../ui/Button';
import { ChoiceGroup, Field, Input, Select, Textarea } from '../ui/Field';
import { InlineAlert } from '../ui/States';
import { PhotoPicker } from '../PhotoPicker';
import { useAction } from '../../hooks/useAction';
import { useRooms } from '../../hooks/queries';
import { useCurrentUser } from '../../context/AuthContext';
import { useToast } from '../ui/Toast';
import { complaintService } from '../../services/complaintService';
import { COMPLAINT_CATEGORY, COMPLAINT_PRIORITY } from '../../lib/constants';
import type { ComplaintCategory, ComplaintPriority } from '../../lib/types';

export function ComplaintDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated?: (id: string) => void }) {
  const { role, hostelId, profile } = useCurrentUser();
  const toast = useToast();
  const rooms = useRooms(open && role === 'staff');
  const [category, setCategory] = useState<ComplaintCategory>('plumbing');
  const [priority, setPriority] = useState<ComplaintPriority>('medium');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [roomId, setRoomId] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (open) {
      setCategory('plumbing');
      setPriority('medium');
      setTitle('');
      setDescription('');
      setRoomId('');
      setFiles([]);
      setTouched(false);
    }
  }, [open]);

  const errors = {
    title: title.trim().length < 4 ? 'Summarise the problem in at least 4 characters.' : null,
    description: description.trim().length < 10 ? 'Describe the problem in at least 10 characters.' : null,
  };

  const create = useAction(
    () =>
      complaintService.create(
        { hostel_id: hostelId!, category, priority, title, description, room_id: role === 'staff' ? roomId || null : null },
        files,
      ),
    {
      success: (r) => `Complaint ${r.complaint.ticket_number} submitted`,
      invalidate: [['complaints'], ['report']],
      onSuccess: (r) => {
        if (r.failedUploads) toast.error(`${r.failedUploads} photo(s) could not be uploaded`, 'You can add them from the complaint.');
        onClose();
        onCreated?.(r.complaint.id);
      },
    },
  );

  return (
    <Dialog
      open={open}
      onClose={() => !create.isPending && onClose()}
      size="lg"
      icon={<Wrench className="text-brand-600" />}
      title={role === 'staff' ? 'Report a maintenance issue' : 'Raise a complaint'}
      description={
        role === 'resident'
          ? profile.room_id
            ? 'This complaint is linked to your room and sent to the warden.'
            : 'You don’t have a room allocated yet — the complaint is sent to the warden without a room.'
          : 'Wardens are notified immediately.'
      }
      footer={
        <>
          <Button onClick={onClose} disabled={create.isPending}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={create.isPending}
            onClick={() => {
              setTouched(true);
              if (!errors.title && !errors.description && hostelId) create.mutate(undefined);
            }}
          >
            Submit complaint
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {!hostelId && <InlineAlert tone="warning">Your account isn’t linked to a hostel yet, so complaints can’t be submitted.</InlineAlert>}
        <Field label="Category" required>
          {() => (
            <ChoiceGroup
              name="category"
              columns={4}
              value={category}
              onChange={setCategory}
              options={(Object.keys(COMPLAINT_CATEGORY) as ComplaintCategory[]).map((c) => ({ value: c, label: COMPLAINT_CATEGORY[c] }))}
            />
          )}
        </Field>
        <Field label="Priority" required hint="Urgent: safety hazards, no water or electricity, flooding.">
          {(_, d) => (
            <div aria-describedby={d}>
              <ChoiceGroup
                name="priority"
                columns={4}
                value={priority}
                onChange={setPriority}
                options={(Object.keys(COMPLAINT_PRIORITY) as ComplaintPriority[]).map((p) => ({ value: p, label: COMPLAINT_PRIORITY[p].label }))}
              />
            </div>
          )}
        </Field>
        {role === 'staff' && (
          <Field label="Room (optional)">
            {(id) => (
              <Select id={id} value={roomId} onChange={(e) => setRoomId(e.target.value)}>
                <option value="">Common area / not room-specific</option>
                {rooms.data?.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.room_number}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <Field label="Title" required error={touched ? errors.title : null}>
          {(id, d) => (
            <Input id={id} aria-describedby={d} maxLength={120} placeholder="e.g. Bathroom tap leaking" value={title}
              invalid={touched && !!errors.title} onChange={(e) => setTitle(e.target.value)} />
          )}
        </Field>
        <Field label="Description" required error={touched ? errors.description : null}>
          {(id, d) => (
            <Textarea id={id} aria-describedby={d} rows={4} maxLength={2000} value={description}
              placeholder="What’s wrong, since when, and where exactly?"
              invalid={touched && !!errors.description} onChange={(e) => setDescription(e.target.value)} />
          )}
        </Field>
        <Field label="Photos (optional)">{() => <PhotoPicker files={files} onChange={setFiles} max={3} />}</Field>
      </div>
    </Dialog>
  );
}
