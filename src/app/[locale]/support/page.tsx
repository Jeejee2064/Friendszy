import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { localeAlternates } from "@/lib/seo/site";
import { Link } from "@/i18n/navigation";

// Page PUBLIQUE (aucune session requise) : URL d'assistance exigée par l'App
// Store (Apple) et utile pour Google Play. Ne pas l'ajouter à protectedPaths
// dans proxy.ts.

const SUPPORT_EMAIL = "info@friendszy.ca";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "Support" });
  const alternates = localeAlternates(locale, "/support");
  return {
    title: t("pageTitle"),
    description: t("metaDescription"),
    alternates,
    openGraph: { url: alternates.canonical, title: t("pageTitle"), description: t("metaDescription") },
  };
}

export default async function SupportPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("Support");

  const email = (
    <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold text-teal-ink hover:underline">
      {SUPPORT_EMAIL}
    </a>
  );
  const faq = t.raw("faq") as { q: string; a: string }[];
  const linkClass = "font-semibold text-teal-ink hover:underline";

  return (
    <main className="min-h-dvh bg-bg px-6 py-16">
      <div className="mx-auto w-full max-w-2xl rounded-3xl border border-border bg-card p-8 shadow-lg sm:p-10">
        <Link href="/" className="inline-flex min-h-11 items-center text-sm font-semibold text-teal-ink hover:underline">
          ← {t("backLink")}
        </Link>

        <h1 className="mt-4 text-2xl font-extrabold text-text sm:text-3xl">{t("pageTitle")}</h1>

        <article className="mt-6 flex flex-col gap-4 text-sm leading-relaxed text-text [&_h2]:mt-4 [&_h2]:text-base [&_h2]:font-extrabold [&_h2]:text-dark [&_li]:ml-5 [&_li]:list-disc [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-1.5">
          <p>{t("intro")}</p>

          <h2>{t("contactTitle")}</h2>
          <p>{t.rich("contactBody", { email: () => email })}</p>

          <h2>{t("faqTitle")}</h2>
          <div className="flex flex-col gap-3">
            {faq.map((item) => (
              <div key={item.q}>
                <h3 className="font-bold text-text">{item.q}</h3>
                <p className="mt-0.5 text-muted">{item.a}</p>
              </div>
            ))}
          </div>

          <h2>{t("linksTitle")}</h2>
          <ul>
            <li><Link href="/privacy" className={linkClass}>{t("privacyLink")}</Link></li>
            <li><Link href="/terms" className={linkClass}>{t("termsLink")}</Link></li>
            <li><Link href="/supprimer-mon-compte" className={linkClass}>{t("deleteLink")}</Link></li>
            <li><Link href="/child-safety" className={linkClass}>{t("childSafetyLink")}</Link></li>
          </ul>
        </article>
      </div>
    </main>
  );
}
