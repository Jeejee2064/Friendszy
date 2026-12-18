import { splitLinks } from "@/lib/text";

// Texte libre avec liens http(s) cliquables (ouverts dans un nouvel onglet) ;
// le texte reste sélectionnable/copiable.
export function LinkifiedText({ text, className }: { text: string; className?: string }) {
  return (
    <p className={`select-text break-words [-webkit-user-select:text] ${className ?? ""}`}>
      {splitLinks(text).map((part, i) =>
        part.type === "link" ? (
          <a
            key={i}
            href={part.value}
            target="_blank"
            rel="noopener noreferrer nofollow ugc"
            className="break-all font-semibold text-teal-ink underline"
          >
            {part.value}
          </a>
        ) : (
          <span key={i}>{part.value}</span>
        ),
      )}
    </p>
  );
}
