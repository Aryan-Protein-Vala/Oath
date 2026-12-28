-- Preserve the chronological order of existing rows. UUIDs give legacy ties
-- a stable fallback because their original insertion order was never recorded.
alter table public.messages add column message_seq bigint;
with numbered as (
 select id, row_number() over (order by created_at, id) as n from public.messages
)
update public.messages m set message_seq = numbered.n from numbered where m.id=numbered.id;
alter table public.messages alter column message_seq set not null;
alter table public.messages alter column message_seq add generated always as identity;
select setval(pg_get_serial_sequence('public.messages','message_seq'),
              coalesce(max(message_seq),0)+1,false) from public.messages;
create unique index messages_oath_sequence on public.messages(oath_id,message_seq);
