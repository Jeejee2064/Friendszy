-- admin_actions.target_id était un uuid, mais certaines cibles ont un
-- identifiant texte (slug de catégorie) ou numérique (villes, intérêts) :
-- leur journalisation échouait en silence (logAdminAction est best-effort).
-- Passer en text est sans perte : les uuid existants deviennent leur
-- représentation texte, et les comparaisons côté app se font déjà sur des
-- chaînes.
alter table public.admin_actions
  alter column target_id type text using target_id::text;
