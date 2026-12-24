/**
 * Fond décoratif de l'app : dégradé menthe très doux, grandes vagues teal/bleu
 * en bas et en haut à droite, quelques bulles. Purement statique (aucune
 * animation, aucun filtre coûteux) pour rester fluide sur mobile.
 * Posé en `fixed` derrière tout le contenu, ne capte aucun clic.
 */
export function AppBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      <svg
        className="h-full w-full"
        viewBox="0 0 1200 800"
        preserveAspectRatio="xMidYMid slice"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="bd-sky" x1="0" y1="0" x2="0.6" y2="1">
            <stop offset="0" stopColor="#d3f4ee" />
            <stop offset="0.55" stopColor="#e8f8f5" />
            <stop offset="1" stopColor="#d9f3f1" />
          </linearGradient>
          <linearGradient id="bd-wave" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#1ecfb0" />
            <stop offset="0.5" stopColor="#1ab8c0" />
            <stop offset="1" stopColor="#1a90c8" />
          </linearGradient>
          <radialGradient id="bd-glow" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#1ecfb0" stopOpacity="0.28" />
            <stop offset="1" stopColor="#1ecfb0" stopOpacity="0" />
          </radialGradient>
          <radialGradient id="bd-glow-blue" cx="0.5" cy="0.5" r="0.5">
            <stop offset="0" stopColor="#1a90c8" stopOpacity="0.2" />
            <stop offset="1" stopColor="#1a90c8" stopOpacity="0" />
          </radialGradient>
        </defs>

        <rect width="1200" height="800" fill="url(#bd-sky)" />

        {/* Halos de lumière */}
        <circle cx="1020" cy="90" r="320" fill="url(#bd-glow)" />
        <circle cx="120" cy="620" r="360" fill="url(#bd-glow-blue)" />

        {/* Vagues du haut (coin droit) */}
        <path
          d="M1200 0 L1200 250 C1080 230 980 150 900 90 C860 60 820 30 780 0 Z"
          fill="url(#bd-wave)"
          opacity="0.1"
        />
        <path
          d="M1200 0 L1200 150 C1110 140 1040 90 990 45 C975 30 960 14 945 0 Z"
          fill="url(#bd-wave)"
          opacity="0.12"
        />

        {/* Vagues du bas */}
        <path
          d="M0 560 C220 500 380 640 620 590 C860 540 1010 430 1200 470 L1200 800 L0 800 Z"
          fill="url(#bd-wave)"
          opacity="0.08"
        />
        <path
          d="M0 640 C200 590 390 700 640 660 C880 620 1040 540 1200 570 L1200 800 L0 800 Z"
          fill="url(#bd-wave)"
          opacity="0.12"
        />
        <path
          d="M0 720 C240 680 420 770 680 740 C900 715 1060 660 1200 680 L1200 800 L0 800 Z"
          fill="url(#bd-wave)"
          opacity="0.16"
        />

        {/* Traits de vague fins, façon courbes de niveau */}
        <g fill="none" stroke="#1ab8c0" strokeWidth="1.5" strokeLinecap="round">
          <path
            d="M0 600 C220 540 380 680 620 630 C860 580 1010 470 1200 510"
            opacity="0.22"
          />
          <path
            d="M0 620 C220 560 380 700 620 650 C860 600 1010 490 1200 530"
            opacity="0.14"
          />
          <path
            d="M780 0 C830 60 900 120 980 170 C1060 220 1130 235 1200 245"
            opacity="0.2"
          />
        </g>

        {/* Bulles */}
        <g fill="#fff">
          <circle cx="90" cy="130" r="46" opacity="0.5" />
          <circle cx="170" cy="70" r="16" opacity="0.6" />
          <circle cx="60" cy="260" r="10" opacity="0.6" />
          <circle cx="560" cy="60" r="22" opacity="0.4" />
          <circle cx="1090" cy="420" r="34" opacity="0.45" />
          <circle cx="1140" cy="350" r="12" opacity="0.55" />
          <circle cx="400" cy="480" r="14" opacity="0.4" />
          <circle cx="260" cy="400" r="28" opacity="0.3" />
        </g>
        <g fill="none" stroke="#1ecfb0" strokeWidth="1.5">
          <circle cx="90" cy="130" r="46" opacity="0.25" />
          <circle cx="1090" cy="420" r="34" opacity="0.25" />
          <circle cx="260" cy="400" r="28" opacity="0.2" />
          <circle cx="560" cy="60" r="22" opacity="0.2" />
        </g>
      </svg>
    </div>
  );
}
