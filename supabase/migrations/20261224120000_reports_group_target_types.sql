-- Signalements des chats de groupe / d'événement et des groupes eux-mêmes
-- (exigence App Store 1.2 : tout contenu généré par les utilisateurs doit
-- pouvoir être signalé). Ajoute 'group', 'group_message' et 'partner_review' (avis sur une fiche partenaire) aux types de cible
-- autorisés de public.reports ('event' et 'event_message' existaient déjà).
--
-- La contrainte d'origine vit hors des migrations suivies (schéma créé dans
-- Studio) : on retrouve donc dynamiquement tout CHECK portant sur target_type
-- avant de le remplacer, au lieu de supposer son nom.
--
-- À APPLIQUER après avoir vérifié sur la prod qu'aucune policy d'insertion de
-- public.reports ne filtre target_type (select polname, pg_get_expr(polwithcheck, polrelid)
-- from pg_policy where polrelid = 'public.reports'::regclass;).

do $$
declare
  c record;
begin
  for c in
    select conname
    from pg_constraint
    where conrelid = 'public.reports'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%target_type%'
  loop
    execute format('alter table public.reports drop constraint %I', c.conname);
  end loop;
end
$$;

alter table public.reports
  add constraint reports_target_type_check
  check (target_type in (
    'profile', 'message', 'partner_listing',
    'event', 'event_message', 'group', 'group_message', 'partner_review'
  ));
