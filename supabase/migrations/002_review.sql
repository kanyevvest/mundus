-- Ответ и новое расписание сохраняются одной транзакцией
create or replace function submit_review(p_id uuid, p_card uuid, p_version int, p_rating int, p_day date, p_at timestamptz, s jsonb)
returns void language plpgsql security invoker set search_path = '' as $$
declare old public.card_scheduling;
begin
  if exists (select 1 from public.card_reviews where id = p_id) then return; end if;
  select * into old from public.card_scheduling where card_id = p_card for update;
  if coalesce(old.version, 0) <> p_version then
    raise exception 'Карточка уже изучена на другом устройстве. Обновите сессию.';
  end if;
  if old.card_id is null then
    insert into public.card_scheduling (card_id) values (p_card);
  end if;
  update public.card_scheduling set
    stability = (s->>'stability')::float8, difficulty = (s->>'difficulty')::float8,
    due = (s->>'due')::timestamptz, last_review = p_at, state = (s->>'state')::smallint,
    reps = (s->>'reps')::int, lapses = (s->>'lapses')::int,
    elapsed_days = (s->>'elapsed_days')::int, scheduled_days = (s->>'scheduled_days')::int,
    learning_steps = (s->>'learning_steps')::int, version = p_version + 1
  where card_id = p_card;
  insert into public.card_reviews (id, card_id, rating, was_new, reviewed_at, review_day, previous_due_date, next_due_date)
  values (p_id, p_card, p_rating, coalesce(old.state, 0) = 0, p_at, p_day, old.due, (s->>'due')::timestamptz);
end $$;
revoke execute on function submit_review from public, anon;
grant execute on function submit_review to authenticated;
