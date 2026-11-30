-- « Donne ton avis » sur les fiches d'activités (partner_listings) :
-- avis texte + jusqu'à 4 photos, visibles par tous les comptes actifs.

create table public.partner_reviews (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.partner_listings(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null default '' check (char_length(content) <= 2000),
  image_urls text[] not null default '{}'
    check (coalesce(array_length(image_urls, 1), 0) <= 4),
  created_at timestamptz not null default now(),
  check (char_length(btrim(content)) > 0 or coalesce(array_length(image_urls, 1), 0) > 0)
);

create index idx_partner_reviews_listing on public.partner_reviews(listing_id, created_at desc);

alter table public.partner_reviews enable row level security;

-- GRANT explicite en plus du RLS (voir CLAUDE.md). Pas d'update : un avis
-- publié est figé, on ne peut que le supprimer.
grant select, insert, delete on public.partner_reviews to authenticated;

create policy partner_reviews_select on public.partner_reviews
  for select to authenticated
  using (
    is_active_user()
    and not is_blocked_between(auth.uid(), author_id)
    and exists (select 1 from public.partner_listings l where l.id = listing_id)
  );

create policy partner_reviews_insert on public.partner_reviews
  for insert to authenticated
  with check (author_id = auth.uid() and is_active_user());

create policy partner_reviews_delete on public.partner_reviews
  for delete to authenticated
  using (author_id = auth.uid() or is_admin());

-- Bucket public, dossier par utilisateur ({user_id}/...).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('partner-review-photos', 'partner-review-photos', true, 5 * 1024 * 1024,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists partner_review_photos_insert_own on storage.objects;
create policy partner_review_photos_insert_own on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'partner-review-photos'
    and is_active_user()
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists partner_review_photos_delete_own on storage.objects;
create policy partner_review_photos_delete_own on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'partner-review-photos'
    and ((storage.foldername(name))[1] = auth.uid()::text or is_admin())
  );
