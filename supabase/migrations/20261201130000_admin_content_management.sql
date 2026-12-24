-- Gestion du contenu par l'admin (événements, groupes) depuis le dashboard.
-- Les policies de ces tables ont été créées dans Studio (non suivies ici) :
-- on ajoute des policies DELETE admin sous un nom propre, idempotentes. Les
-- policies permissives s'additionnent (OR), donc sans effet sur l'existant.
-- partner_reviews_delete autorise déjà is_admin() (20261130130000).
grant delete on public.events to authenticated;
grant delete on public.groups to authenticated;

drop policy if exists events_delete_admin on public.events;
create policy events_delete_admin on public.events
  for delete to authenticated
  using (is_admin());

drop policy if exists groups_delete_admin on public.groups;
create policy groups_delete_admin on public.groups
  for delete to authenticated
  using (is_admin());
