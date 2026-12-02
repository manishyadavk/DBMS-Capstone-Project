import { supabase } from '../lib/supabase';
import type { AssetCondition, Block, Room, RoomAllocation, RoomAsset, RoomStatus, RoomType } from '../lib/types';
import { check, unwrap } from './client';

export interface RoomInput {
  block_id: string;
  room_number: string;
  floor: number;
  room_type: RoomType;
  capacity: number;
  status: RoomStatus;
  notes: string | null;
}

export interface AssetInput {
  name: string;
  asset_code: string | null;
  quantity: number;
  condition: AssetCondition;
  last_inspected_at: string | null;
  notes: string | null;
}

const ROOM_SELECT = '*, block:blocks(block_code, block_name)';

export const roomService = {
  async listBlocks(hostelId: string): Promise<Block[]> {
    return unwrap<Block[]>(await supabase.from('blocks').select('*').eq('hostel_id', hostelId).order('block_code'));
  },

  async createBlock(hostelId: string, name: string, code: string): Promise<Block> {
    return unwrap<Block>(
      await supabase
        .from('blocks')
        .insert({ hostel_id: hostelId, block_name: name.trim(), block_code: code.trim().toUpperCase() })
        .select('*')
        .single(),
    );
  },

  async listRooms(hostelId: string): Promise<Room[]> {
    return unwrap<Room[]>(
      await supabase.from('rooms').select(ROOM_SELECT).eq('hostel_id', hostelId).order('room_number'),
    );
  },

  async getRoom(id: string): Promise<Room | null> {
    return unwrap<Room | null>(await supabase.from('rooms').select(ROOM_SELECT).eq('id', id).maybeSingle());
  },

  async createRoom(hostelId: string, input: RoomInput): Promise<Room> {
    return unwrap<Room>(
      await supabase
        .from('rooms')
        .insert({ ...input, hostel_id: hostelId, room_number: input.room_number.trim().toUpperCase() })
        .select(ROOM_SELECT)
        .single(),
    );
  },

  async updateRoom(id: string, input: Partial<RoomInput>): Promise<Room> {
    const patch = { ...input };
    if (patch.room_number) patch.room_number = patch.room_number.trim().toUpperCase();
    return unwrap<Room>(await supabase.from('rooms').update(patch).eq('id', id).select(ROOM_SELECT).single());
  },

  async deleteRoom(id: string) {
    const res = await supabase.from('rooms').delete().eq('id', id).select('id');
    const rows = unwrap<{ id: string }[]>(res);
    if (!rows.length) throw new Error('Only empty rooms can be deleted.');
  },

  async listAllocations(hostelId: string, activeOnly = true): Promise<RoomAllocation[]> {
    let q = supabase
      .from('room_allocations')
      .select('*, room:rooms(room_number)')
      .eq('hostel_id', hostelId)
      .order('allocation_date', { ascending: false });
    if (activeOnly) q = q.eq('status', 'active');
    return unwrap<RoomAllocation[]>(await q);
  },

  async myAllocations(userId: string): Promise<RoomAllocation[]> {
    return unwrap<RoomAllocation[]>(
      await supabase
        .from('room_allocations')
        .select('*, room:rooms(room_number)')
        .eq('resident_id', userId)
        .order('allocation_date', { ascending: false }),
    );
  },

  async allocate(residentId: string, roomId: string, date: string, notes?: string) {
    check(
      await supabase.rpc('allocate_room', {
        p_resident: residentId,
        p_room: roomId,
        p_allocation_date: date,
        p_notes: notes || null,
      }),
    );
  },

  async vacate(residentId: string, date: string, notes?: string) {
    check(
      await supabase.rpc('vacate_room', { p_resident: residentId, p_vacating_date: date, p_notes: notes || null }),
    );
  },

  async listAssets(roomId: string): Promise<RoomAsset[]> {
    return unwrap<RoomAsset[]>(await supabase.from('room_assets').select('*').eq('room_id', roomId).order('name'));
  },

  async createAsset(roomId: string, hostelId: string, input: AssetInput): Promise<RoomAsset> {
    return unwrap<RoomAsset>(
      await supabase
        .from('room_assets')
        .insert({ ...input, room_id: roomId, hostel_id: hostelId })
        .select('*')
        .single(),
    );
  },

  async updateAsset(id: string, input: Partial<AssetInput>): Promise<RoomAsset> {
    return unwrap<RoomAsset>(await supabase.from('room_assets').update(input).eq('id', id).select('*').single());
  },

  async deleteAsset(id: string) {
    check(await supabase.from('room_assets').delete().eq('id', id));
  },
};
