import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { localeAlternates } from "@/lib/seo/site";
import { Link } from "@/i18n/navigation";

// Page PUBLIQUE (aucune session requise) : exigence Google Play « Normes de
// sécurité des enfants » (CSAE). Ne pas l'ajouter à protectedPaths dans
// proxy.ts. Le contenu décrit uniquement des mécanismes qui existent dans
// l'app (signalement, blocage, modération admin) — à mettre à jour si ils changent.

const SUPPORT_EMAIL = "info@friendszy.ca";
const CYBERTIP_URL = "https://www.cybertip.ca";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "ChildSafety" });
  const alternates = localeAlternates(locale, "/child-safety");
  return {
    title: t("pageTitle"),
    description: t("metaDescription"),
    alternates,
    openGraph: { url: alternates.canonical, title: t("pageTitle"), description: t("metaDescription") },
  };
}

export default async function ChildSafetyPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("ChildSafety");

  const email = (
    <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold text-teal-ink hover:underline">
      {SUPPORT_EMAIL}
    </a>
  );
  const cybertip = (
    <a
      href={CYBERTIP_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="font-semibold text-teal-ink hover:underline"
    >
      Cybertip.ca
    </a>
  );

  return (
    <main className="min-h-dvh bg-bg px-6 py-16">
      <div className="mx-auto w-full max-w-2xl rounded-3xl border border-border bg-card p-8 shadow-lg sm:p-10">
        <Link href="/" className="inline-flex min-h-11 items-center text-sm font-semibold text-teal-ink hover:underline">
          ← {t("backLink")}
        </Link>

        <h1 className="mt-4 text-2xl font-extrabold text-text sm:text-3xl">{t("pageTitle")}</h1>
        <p className="mt-1 text-sm text-muted">
          {t("lastUpdated", { date: t("lastUpdatedDate") })}
        </p>

        <article className="mt-6 flex flex-col gap-4 text-sm leading-relaxed text-text [&_h2]:mt-4 [&_h2]:text-base [&_h2]:font-extrabold [&_h2]:text-dark [&_li]:ml-5 [&_li]:list-disc [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-1.5">
          <p>{t("intro")}</p>

          <h2>1. {t("s1Title")}</h2>
          <p>{t("s1Body")}</p>
          <ul>
            {(t.raw("s1Items") as string[]).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p>{t("s1After")}</p>

          <h2>2. {t("s2Title")}</h2>
          <p>{t("s2Body")}</p>

          <h2>3. {t("s3Title")}</h2>
          <p>{t("s3Body")}</p>
          <ul>
            {(t.raw("s3Items") as string[]).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p>{t.rich("s3After", { email: () => email })}</p>

          <h2>4. {t("s4Title")}</h2>
          <p>{t("s4Body")}</p>

          <h2>5. {t("s5Title")}</h2>
          <p>{t.rich("s5Body", { cybertip: () => cybertip })}</p>
          <p>{t("s5Help")}</p>

          <h2>6. {t("s6Title")}</h2>
          <p>{t.rich("s6Body", { email: () => email })}</p>
        </article>
      </div>
    </main>
  );
}
