// Filtre minimal de contenu clairement abusif (exigence App Store 1.2 :
// "un moyen de filtrer le contenu répréhensible"). Volontairement COURT :
// uniquement des insultes graves, injures discriminatoires et incitations
// à l'automutilation/au viol, en français, anglais et espagnol. Pas de mots
// d'usage courant ou régional (risque de bloquer des messages normaux).
//
// Comparaison sur le texte normalisé (minuscules, sans accents) avec
// frontières de mots, pour ne pas bloquer un mot qui en contient un autre.
// Limite connue : filtre côté client uniquement ; le signalement et la
// modération restent la vraie protection.
//
// Pour ajuster : ajouter/retirer des entrées SANS accents et en minuscules.
const BLOCKED_TERMS = [
  // français
  "connard",
  "connasse",
  "salope",
  "enculer",
  "encule",
  "fils de pute",
  "nique ta mere",
  "ntm",
  "pede",
  "tapette",
  "negre",
  "bougnoule",
  "youpin",
  "suicide toi",
  "va te tuer",
  // anglais
  "nigger",
  "faggot",
  "cunt",
  "whore",
  "slut",
  "kill yourself",
  "kys",
  "rape you",
  // espagnol
  "hijo de puta",
  "maricon",
  "negro de mierda",
  "matate",
  "violarte",
];

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[@4]/g, "a")
    .replace(/[3]/g, "e")
    .replace(/[1!|]/g, "i")
    .replace(/[0]/g, "o")
    .replace(/[$5]/g, "s")
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const PATTERN = new RegExp(
  `\\b(?:${BLOCKED_TERMS.map((t) => t.replace(/\s+/g, "\\s+")).join("|")})\\b`
);

export function containsBlockedContent(text: string): boolean {
  return PATTERN.test(normalize(text));
}

export class ContentFilteredError extends Error {
  constructor() {
    super("content_filtered");
    this.name = "ContentFilteredError";
  }
}

export function assertContentAllowed(text: string): void {
  if (containsBlockedContent(text)) throw new ContentFilteredError();
}
