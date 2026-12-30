create table profiles (
  id uuid primary key references auth.users on delete cascade,
  username text check (char_length(username) <= 50),
  created_at timestamptz not null default now()
);
create table user_settings (
  user_id uuid primary key references auth.users on delete cascade,
  daily_new_limit int not null default 20 check (daily_new_limit >= 0),
  daily_review_limit int not null default 200 check (daily_review_limit >= 0),
  desired_retention real not null default 0.9 check (desired_retention between 0.7 and 0.97),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table decks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  parent_id uuid,
  name text not null check (char_length(name) between 1 and 100),
  description text not null default '',
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (parent_id, user_id) references decks (id, user_id) on delete cascade
);
create table cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  deck_id uuid not null,
  front text not null check (char_length(front) between 1 and 10000),
  back text not null check (char_length(back) between 1 and 10000),
  description text not null default '',
  tags text[] not null default '{}',
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (deck_id, user_id) references decks (id, user_id) on delete cascade
);
create table card_scheduling (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  card_id uuid not null unique,
  stability double precision not null default 0,
  difficulty double precision not null default 0,
  due timestamptz not null default now(),
  last_review timestamptz,
  state smallint not null default 0 check (state between 0 and 3),
  reps int not null default 0,
  lapses int not null default 0,
  elapsed_days int not null default 0,
  scheduled_days int not null default 0,
  learning_steps int not null default 0,
  version int not null default 1,
  foreign key (card_id, user_id) references cards (id, user_id) on delete cascade
);
-- id создаётся на устройстве: повторная отправка из офлайна не даст дубль
create table card_reviews (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  card_id uuid,
  rating smallint not null check (rating between 1 and 4),
  was_new boolean not null default false,
  reviewed_at timestamptz not null,
  review_day date not null,
  previous_due_date timestamptz,
  next_due_date timestamptz not null,
  -- история остаётся после удаления карточки
  foreign key (card_id, user_id) references cards (id, user_id) on delete set null (card_id)
);
create view daily_activity with (security_invoker = true) as
  select user_id, review_day as activity_date,
         count(*) as reviewed_cards, count(*) filter (where was_new) as new_cards
  from card_reviews group by user_id, review_day;

create index on decks (user_id, parent_id);
create index on cards (user_id, deck_id);
create index on cards using gin (tags);
create index on card_scheduling (user_id, due);
create index on card_reviews (user_id, review_day);
create index on card_reviews (card_id);

create function touch() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
create trigger t before update on decks for each row execute function public.touch();
create trigger t before update on cards for each row execute function public.touch();
create trigger t before update on user_settings for each row execute function public.touch();

create function handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id);
  insert into public.user_settings (user_id) values (new.id);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

create function delete_account() returns void language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid() $$;
revoke execute on function delete_account() from public, anon;
grant execute on function delete_account() to authenticated;

-- RLS
alter table profiles enable row level security;
create policy own on profiles for all to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
do $$ declare t text; begin
  foreach t in array array['user_settings','decks','cards','card_scheduling'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy own on %I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;
alter table card_reviews enable row level security;
create policy read_own on card_reviews for select to authenticated using (user_id = auth.uid());
create policy add_own on card_reviews for insert to authenticated with check (user_id = auth.uid());

revoke all on profiles, user_settings, decks, cards, card_scheduling, card_reviews, daily_activity from anon, authenticated;
grant select, insert, update, delete on profiles, user_settings, decks, cards, card_scheduling to authenticated;
grant select, insert on card_reviews to authenticated;
grant select on daily_activity to authenticated;
