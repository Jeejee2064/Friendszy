export function normalizeForSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

const URL_RE = /(https?:\/\/[^\s<]+)/g;

export type TextPart = { type: "text" | "link"; value: string };

/** Découpe un texte en segments texte / lien http(s) (ponctuation finale exclue du lien). */
export function splitLinks(value: string): TextPart[] {
  const parts: TextPart[] = [];
  for (const chunk of value.split(URL_RE)) {
    if (!chunk) continue;
    if (/^https?:\/\//.test(chunk)) {
      const m = chunk.match(/^([^]*?)([.,;:!?)\]]*)$/);
      const url = m ? m[1] : chunk;
      const tail = m ? m[2] : "";
      parts.push({ type: "link", value: url });
      if (tail) parts.push({ type: "text", value: tail });
    } else {
      parts.push({ type: "text", value: chunk });
    }
  }
  return parts;
}
