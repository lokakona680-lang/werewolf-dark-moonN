create table profiles (id uuid primary key references auth.users on delete cascade, name text not null, avatar text, xp int default 0, level int default 1, wins int default 0, losses int default 0, matches int default 0, created_at timestamptz default now());
create table role_stats (user_id uuid references profiles(id) on delete cascade, role text, played int default 0, won int default 0, primary key (user_id, role));
create table rooms (code text primary key, host_id uuid references profiles(id), is_public boolean default false, max_players int check (max_players between 6 and 20), status text default 'lobby', settings jsonb default '{}', created_at timestamptz default now());
create table matches (id uuid primary key default gen_random_uuid(), room_code text, winner text, rounds int, finished_at timestamptz default now());
alter table profiles enable row level security;
create policy "own profile" on profiles for all using (auth.uid() = id);
-- Game state lives only on the server (service role); never expose roles via client-readable tables.
