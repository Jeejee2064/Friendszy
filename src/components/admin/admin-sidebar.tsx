"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { AdminIcons, type AdminIconName } from "./admin-icons";

type NavKey =
  | "dashboard" | "analytics" | "moderation" | "members" | "events" | "groups"
  | "partners" | "reviews" | "interestSuggestions" | "categories" | "cities" | "logs";

// Navigation regroupée par tâche : ce qui demande une action, la communauté,
// le contenu publié, puis le référentiel et le système.
const SECTIONS: { key: string; items: { href: string; key: NavKey; icon: AdminIconName }[] }[] = [
  {
    key: "overview",
    items: [
      { href: "/admin", key: "dashboard", icon: "dashboard" },
      { href: "/admin/analytics", key: "analytics", icon: "analytics" },
    ],
  },
  {
    key: "community",
    items: [
      { href: "/admin/moderation", key: "moderation", icon: "moderation" },
      { href: "/admin/members", key: "members", icon: "members" },
    ],
  },
  {
    key: "content",
    items: [
      { href: "/admin/events", key: "events", icon: "events" },
      { href: "/admin/groups", key: "groups", icon: "groups" },
      { href: "/admin/partners", key: "partners", icon: "partners" },
      { href: "/admin/reviews", key: "reviews", icon: "reviews" },
    ],
  },
  {
    key: "catalogue",
    items: [
      { href: "/admin/interest-suggestions", key: "interestSuggestions", icon: "interests" },
      { href: "/admin/categories", key: "categories", icon: "categories" },
      { href: "/admin/cities", key: "cities", icon: "cities" },
    ],
  },
  { key: "system", items: [{ href: "/admin/logs", key: "logs", icon: "logs" }] },
];

export function AdminSidebar({
  pendingReportsCount,
  pendingPartnersCount,
  pendingInterestSuggestionsCount,
}: {
  pendingReportsCount: number;
  pendingPartnersCount: number;
  pendingInterestSuggestionsCount: number;
}) {
  const pathname = usePathname();
  const t = useTranslations("Admin.nav");
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const badges: Partial<Record<NavKey, number>> = {
    moderation: pendingReportsCount,
    partners: pendingPartnersCount,
    interestSuggestions: pendingInterestSuggestionsCount,
  };
  const totalPending = pendingReportsCount + pendingPartnersCount + pendingInterestSuggestionsCount;

  const links = (
    <div className="flex flex-col gap-5">
      {SECTIONS.map((section) => (
        <div key={section.key} className="flex flex-col gap-0.5">
          <p className="px-3 pb-1 text-xs font-bold text-muted">{t(`section.${section.key}`)}</p>
          {section.items.map((item) => {
            const active =
              item.href === "/admin" ? pathname === "/admin" : pathname.startsWith(item.href);
            const Icon = AdminIcons[item.icon];
            const badge = badges[item.key] ?? 0;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                onClick={() => setOpen(false)}
                className={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors ${
                  active ? "bg-bg text-teal-ink" : "text-muted hover:bg-bg hover:text-text"
                }`}
              >
                <Icon className={active ? "text-teal-ink" : ""} />
                <span className="truncate">{t(item.key)}</span>
                {badge > 0 && (
                  <span
                    className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-bold text-white"
                    style={{ background: "#c42b2b" }}
                    aria-label={t("pendingAria", { count: badge })}
                  >
                    {badge}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      ))}
    </div>
  );

  return (
    <>
      {/* Barre mobile */}
      <div className="fixed inset-x-0 top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-card px-3 md:hidden">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={t("openMenu")}
          aria-expanded={open}
          className="relative flex h-11 w-11 items-center justify-center rounded-full text-text hover:bg-bg"
        >
          <AdminIcons.menu />
          {totalPending > 0 && (
            <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full" style={{ background: "#c42b2b" }} />
          )}
        </button>
        <span className="font-pacifico text-lg text-teal-ink">Friendszy</span>
      </div>

      {/* Sidebar desktop */}
      <nav
        aria-label={t("label")}
        className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col overflow-y-auto border-r border-border bg-card p-4 md:flex"
      >
        {links}
      </nav>

      {/* Tiroir mobile */}
      {open && (
        <div className="fixed inset-0 z-40 md:hidden">
          <button
            type="button"
            aria-label={t("closeMenu")}
            className="absolute inset-0 bg-black/40"
            onClick={() => setOpen(false)}
          />
          <nav
            aria-label={t("label")}
            className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col overflow-y-auto bg-card p-4 shadow-xl"
          >
            <div className="mb-4 flex items-center justify-between px-1">
              <span className="font-pacifico text-xl text-teal-ink">Friendszy</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={t("closeMenu")}
                className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-bg"
              >
                <AdminIcons.close />
              </button>
            </div>
            {links}
          </nav>
        </div>
      )}
    </>
  );
}
