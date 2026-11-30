-- « Donne ton avis » : photos jointes aux messages du chat d'événement.
--
-- - event_messages.image_urls : URLs publiques (max 4) du bucket
--   event-chat-photos. Posées à l'insertion, jamais modifiables ensuite
--   (même engagement d'immutabilité que content).
-- - Bucket public event-chat-photos, dossier par utilisateur
--   ({user_id}/...), même convention que "avatars". Écriture limitée à son
--   propre dossier ; suppression par le propriétaire ou un admin.
-- - Pas de nouvelle table : les GRANT/RLS existants d'event_messages
--   couvrent la nouvelle colonne.

alter table public.event_messages
  add column if not exists image_urls text[] not null default '{}';

alter table public.event_messages
  drop constraint if exists event_messages_image_urls_max;
alter table public.event_messages
  add constraint event_messages_image_urls_max
  check (coalesce(array_length(image_urls, 1), 0) <= 4);

-- Immutabilité de image_urls pour tout le monde (admin compris), en plus
-- des triggers existants sur event_messages.
create or replace function public.protect_event_message_image_urls()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.image_urls is distinct from old.image_urls then
    raise exception 'Les photos d''un message envoyé ne peuvent pas être modifiées.';
  end if;
  return new;
end;
$$;

drop trigger if exists event_messages_image_urls_immutable on public.event_messages;
create trigger event_messages_image_urls_immutable
  before update on public.event_messages
  for each row execute function public.protect_event_message_image_urls();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-chat-photos', 'event-chat-photos', true, 5 * 1024 * 1024,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists event_chat_photos_insert_own on storage.objects;
create policy event_chat_photos_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'event-chat-photos'
    and is_active_user()
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists event_chat_photos_delete_own on storage.objects;
create policy event_chat_photos_delete_own on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'event-chat-photos'
    and ((storage.foldername(name))[1] = auth.uid()::text or is_admin())
  );
