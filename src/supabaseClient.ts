import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Rancho, Reservation } from './types';

// Client-side environment variables prefixed with VITE_ are automatically safe in Vite
// @ts-ignore
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
// @ts-ignore
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

let supabaseInstance: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  return !!(supabaseUrl && supabaseAnonKey && supabaseUrl !== 'undefined' && supabaseAnonKey !== 'undefined');
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!supabaseInstance) {
    try {
      supabaseInstance = createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          persistSession: false
        }
      });
    } catch (err) {
      console.error('Falha ao inicializar cliente Supabase:', err);
    }
  }
  return supabaseInstance;
}

/**
 * SQL Schema for database initialization
 */
export const SUPABASE_SQL_SCHEMA = `-- Copie e execute este código SQL no Editor de Queries do Supabase:

-- 1. Criar a tabela de Ranchos
create table if not exists public.ranchos (
  id text primary key,
  name text not null,
  sheet_url text,
  mapping jsonb,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 2. Criar a tabela de Reservas
create table if not exists public.reservations (
  id text primary key,
  rancho_id text references public.ranchos(id) on delete cascadenot null,
  guest_name text not null,
  check_in text not null, -- formato YYYY-MM-DD
  check_out text not null, -- formato YYYY-MM-DD
  total_value numeric default 0 not null,
  signal_value numeric default 0 not null,
  guests_count integer default 2 not null,
  origin text not null,
  status text not null, -- 'Confirmada' | 'Cancelada'
  notes text,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- 3. Habilitar segurança nas tabelas (RLS)
alter table public.ranchos enable row level security;
alter table public.reservations enable row level security;

-- 4. Criar Políticas de Acesso Simplificadas (Acesso Público Total)
drop policy if exists "Acesso livre para Ranchos" on public.ranchos;
create policy "Acesso livre para Ranchos" on public.ranchos for all using (true) with check (true);

drop policy if exists "Acesso livre para Reservas" on public.reservations;
create policy "Acesso livre para Reservas" on public.reservations for all using (true) with check (true);
`;

/**
 * Fetches all Ranchos from Supabase
 */
export async function dbFetchRanchos(): Promise<Rancho[]> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase não configurado');

  const { data, error } = await client
    .from('ranchos')
    .select('*')
    .order('name');

  if (error) {
    console.error('Erro ao buscar ranchos do Supabase:', error);
    throw new Error(`Erro no Supabase: ${error.message}`);
  }

  // Map database fields to front-end types
  return (data || []).map((r: any) => ({
    id: r.id,
    name: r.name,
    sheetUrl: r.sheet_url,
    mapping: r.mapping
  }));
}

/**
 * Saves or updates a Rancho in Supabase
 */
export async function dbSaveRancho(rancho: Rancho): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase não configurado');

  const { error } = await client
    .from('ranchos')
    .upsert({
      id: rancho.id,
      name: rancho.name,
      sheet_url: rancho.sheetUrl,
      mapping: rancho.mapping,
      updated_at: new Date().toISOString()
    });

  if (error) {
    console.error('Erro ao salvar rancho no Supabase:', error);
    throw new Error(`Erro ao salvar Rancho no Supabase: ${error.message}`);
  }
}

/**
 * Deletes a Rancho and all associated reservations
 */
export async function dbDeleteRancho(id: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase não configurado');

  const { error } = await client
    .from('ranchos')
    .delete()
    .eq('id', id);

  if (error) {
    console.error('Erro ao remover rancho do Supabase:', error);
    throw new Error(`Erro ao remover Rancho do Supabase: ${error.message}`);
  }
}

/**
 * Fetches reservations for a specific Rancho
 */
export async function dbFetchReservations(ranchoId: string): Promise<Reservation[]> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase não configurado');

  const { data, error } = await client
    .from('reservations')
    .select('*')
    .eq('rancho_id', ranchoId);

  if (error) {
    console.error(`Erro ao sincronizar reservas do rancho ${ranchoId}:`, error);
    throw new Error(`Erro ao recuperar reservas do Supabase: ${error.message}`);
  }

  return (data || []).map((r: any) => ({
    id: r.id,
    guestName: r.guest_name,
    checkIn: r.check_in,
    checkOut: r.check_out,
    totalValue: Number(r.total_value),
    signalValue: Number(r.signal_value),
    guestsCount: Number(r.guests_count),
    origin: r.origin,
    status: r.status,
    notes: r.notes || ''
  }));
}

/**
 * Saves progress of reservations for a Rancho by overriding items
 */
export async function dbSaveReservations(ranchoId: string, reservations: Reservation[]): Promise<void> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase não configurado');

  // 1. Delete old reservations for this rancho
  const { error: deleteError } = await client
    .from('reservations')
    .delete()
    .eq('rancho_id', ranchoId);

  if (deleteError) {
    console.error(`Erro ao limpar reservas antigas para ${ranchoId}:`, deleteError);
    throw new Error(`Erro ao gerenciar base do Supabase: ${deleteError.message}`);
  }

  if (reservations.length === 0) return;

  // 2. Prepare payload
  const payload = reservations.map(r => ({
    id: r.id,
    rancho_id: ranchoId,
    guest_name: r.guestName,
    check_in: r.checkIn,
    check_out: r.checkOut,
    total_value: r.totalValue,
    signal_value: r.signalValue,
    guests_count: r.guestsCount,
    origin: r.origin,
    status: r.status,
    notes: r.notes || '',
    updated_at: new Date().toISOString()
  }));

  // 3. Insert in batches if large, or single insert
  const { error: insertError } = await client
    .from('reservations')
    .insert(payload);

  if (insertError) {
    console.error(`Erro ao salvar novas reservas para ${ranchoId}:`, insertError);
    throw new Error(`Erro ao inserir reservas no Supabase: ${insertError.message}`);
  }
}

/**
 * Helper to upload existing local data to Supabase (Migration)
 */
export async function dbPushLocalDataToCloud(
  localRanchos: Rancho[],
  getReservationsFn: (id: string) => Reservation[]
): Promise<{ ranchosUploaded: number; reservationsUploaded: number }> {
  let ranchosUploaded = 0;
  let reservationsUploaded = 0;

  for (const r of localRanchos) {
    await dbSaveRancho(r);
    ranchosUploaded++;

    const resList = getReservationsFn(r.id);
    if (resList.length > 0) {
      await dbSaveReservations(r.id, resList);
      reservationsUploaded += resList.length;
    }
  }

  return { ranchosUploaded, reservationsUploaded };
}
