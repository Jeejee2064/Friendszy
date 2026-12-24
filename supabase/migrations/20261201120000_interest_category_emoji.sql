-- Emoji propre à chaque catégorie d'intérêts (affiché devant le nom de la
-- catégorie), indépendant des emojis des intérêts. Nullable : tant qu'une
-- catégorie n'en a pas, l'app retombe sur l'emoji de son premier intérêt.
-- Les GRANT/RLS existants de la table couvrent déjà la nouvelle colonne.
alter table public.interest_categories
  add column if not exists emoji text check (emoji is null or char_length(emoji) <= 16);
