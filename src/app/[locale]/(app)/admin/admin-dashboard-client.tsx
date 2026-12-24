"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { DashboardKpis } from "@/lib/admin/dashboard-queries";
import type { ReportWithTarget } from "@/lib/admin/types";
import type { ContentCounts } from "@/lib/admin/content-queries";
import { AdminIcons, type AdminIconName } from "@/components/admin/admin-icons";
import { AdminPageHeader } from "@/components/admin/admin-page-header";

function variationLabel(current: number, previous: number): string | null {
  if (previous === 0) return current > 0 ? "+100%" : null;
  const pct = Math.round(((current - previous) / previous) * 100);
  if (pct === 0) return null;
  return `${pct > 0 ? "+" : ""}${pct}%`;
}

function KpiCard({
  label,
  value,
  badge,
  variation,
  unavailable,
  unavailableLabel,
}: {
  label: string;
  value: number | null;
  badge?: string;
  variation?: string | null;
  unavailable?: boolean;
  unavailableLabel?: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <p className="text-xs font-bold uppercase tracking-wide text-muted">{label}</p>
      {unavailable ? (
        <p className="mt-2 text-xs italic text-muted">{unavailableLabel}</p>
      ) : (
        <div className="mt-1 flex items-end gap-2">
          <p className="text-3xl font-extrabold text-text">{value}</p>
          {variation && (
            <span
              className={`mb-1 text-xs font-bold ${
                variation.startsWith("+") ? "text-teal-ink" : "text-[#c42b2b]"
              }`}
            >
              {variation}
            </span>
          )}
        </div>
      )}
      {badge && (
        <span
          className="mt-2 inline-block rounded-full px-2 py-0.5 text-xs font-bold uppercase text-white"
          style={{ backgroundImage: "var(--grad)" }}
        >
          {badge}
        </span>
      )}
    </div>
  );
}

function SignupsChart({ data }: { data: { date: string; count: number }[] }) {
  const width = 600;
  const height = 160;
  const padding = 8;
  const max = Math.max(1, ...data.map((d) => d.count));
  const stepX = (width - padding * 2) / Math.max(1, data.length - 1);

  const points = data
    .map((d, i) => {
      const x = padding + i * stepX;
      const y = height - padding - (d.count / max) * (height - padding * 2);
      return `${x},${y}`;
    })
    .join(" ");

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-40 w-full" preserveAspectRatio="none">
      <polyline points={points} fill="none" stroke="var(--teal2)" strokeWidth="2" />
    </svg>
  );
}

function TopCitiesChart({ data }: { data: { city: string; count: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.count));
  return (
    <div className="flex flex-col gap-2.5">
      {data.map((d) => (
        <div key={d.city} className="flex items-center gap-3">
          <span className="w-24 shrink-0 truncate text-xs text-muted">{d.city}</span>
          <div className="h-3 flex-1 overflow-hidden rounded-full bg-bg">
            <div
              className="h-full rounded-full"
              style={{ width: `${(d.count / max) * 100}%`, backgroundImage: "var(--grad)" }}
            />
          </div>
          <span className="w-8 shrink-0 text-right text-xs font-bold text-text">{d.count}</span>
        </div>
      ))}
    </div>
  );
}

function TodoCard({
  href,
  label,
  count,
  doneLabel,
}: {
  href: string;
  label: string;
  count: number;
  doneLabel: string;
}) {
  const pending = count > 0;
  return (
    <Link
      href={href}
      className={`group flex items-center justify-between gap-3 rounded-2xl border p-4 transition-shadow hover:shadow-md ${
        pending ? "border-[#f3c8c8] bg-[#fdecec]" : "border-border bg-card"
      }`}
    >
      <div className="min-w-0">
        <p className={`text-3xl font-extrabold ${pending ? "text-[#c42b2b]" : "text-teal-ink"}`}>
          {pending ? count : "✓"}
        </p>
        <p className="mt-0.5 text-sm font-semibold text-text">{label}</p>
        {!pending && <p className="text-xs text-muted">{doneLabel}</p>}
      </div>
      <AdminIcons.arrow className="shrink-0 text-muted transition-transform group-hover:translate-x-0.5" />
    </Link>
  );
}

function ManageLink({
  href,
  icon,
  label,
  hint,
}: {
  href: string;
  icon: AdminIconName;
  label: string;
  hint?: string;
}) {
  const Icon = AdminIcons[icon];
  return (
    <Link
      href={href}
      className="flex min-h-14 items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 transition-colors hover:border-teal2"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-bg text-teal-ink">
        <Icon width={18} height={18} />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-bold text-text">{label}</span>
        {hint && <span className="block truncate text-xs text-muted">{hint}</span>}
      </span>
    </Link>
  );
}

export function AdminDashboardClient({
  kpis,
  recentReports,
  content,
  todo,
}: {
  kpis: DashboardKpis;
  recentReports: ReportWithTarget[];
  content: ContentCounts;
  todo: { reports: number; partners: number; interests: number };
}) {
  const t = useTranslations("Admin.dashboard");
  const tCommon = useTranslations("Common");

  return (
    <div className="p-4 md:p-10">
      <AdminPageHeader title={t("title")} description={t("subtitle")} />

      <section aria-labelledby="todo-title" className="mb-8">
        <h2 id="todo-title" className="mb-3 text-sm font-bold text-text">
          {t("todoTitle")}
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <TodoCard href="/admin/moderation" label={t("todoReports")} count={todo.reports} doneLabel={t("todoDone")} />
          <TodoCard href="/admin/partners" label={t("todoPartners")} count={todo.partners} doneLabel={t("todoDone")} />
          <TodoCard href="/admin/interest-suggestions" label={t("todoInterests")} count={todo.interests} doneLabel={t("todoDone")} />
        </div>
      </section>

      <section aria-labelledby="manage-title" className="mb-8">
        <h2 id="manage-title" className="mb-3 text-sm font-bold text-text">
          {t("manageTitle")}
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <ManageLink href="/admin/events" icon="events" label={t("manageEvents")} hint={content.upcomingEvents === null ? undefined : t("manageEventsHint", { count: content.upcomingEvents })} />
          <ManageLink href="/admin/groups" icon="groups" label={t("manageGroups")} hint={content.groups === null ? undefined : t("manageGroupsHint", { count: content.groups })} />
          <ManageLink href="/admin/partners" icon="partners" label={t("managePartners")} hint={content.activePartners === null ? undefined : t("managePartnersHint", { count: content.activePartners })} />
          <ManageLink href="/admin/reviews" icon="reviews" label={t("manageReviews")} hint={content.reviews === null ? undefined : t("manageReviewsHint", { count: content.reviews })} />
          <ManageLink href="/admin/categories" icon="categories" label={t("manageCategories")} hint={t("manageCategoriesHint")} />
          <ManageLink href="/admin/interest-suggestions" icon="interests" label={t("manageInterests")} hint={t("manageInterestsHint")} />
          <ManageLink href="/admin/cities" icon="cities" label={t("manageCities")} />
          <ManageLink href="/admin/members" icon="members" label={t("manageMembers")} />
        </div>
      </section>

      <h2 className="mb-3 text-sm font-bold text-text">{t("activityTitle")}</h2>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <KpiCard
          label={t("totalMembers")}
          value={kpis.totalMembers}
          badge={kpis.newMembersLast24h > 0 ? t("newBadge", { count: kpis.newMembersLast24h }) : undefined}
        />
        <KpiCard
          label={t("newMembersThisMonth")}
          value={kpis.newMembersThisMonth}
          variation={variationLabel(kpis.newMembersThisMonth, kpis.newMembersPrevMonth)}
        />
        <KpiCard label={t("messagesToday")} value={kpis.messagesToday} />
        <KpiCard label={t("reportsPending")} value={kpis.reportsPending} />
        <KpiCard
          label={t("activeGroupChats")}
          value={kpis.activeGroupChats}
          unavailable={kpis.activeGroupChats === null}
          unavailableLabel={t("rlsPendingNotice")}
        />
        <KpiCard
          label={t("friendsThisWeek")}
          value={kpis.friendsThisWeek}
          unavailable={kpis.friendsThisWeek === null}
          unavailableLabel={t("rlsPendingNotice")}
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-5">
          <h2 className="mb-3 text-sm font-bold text-text">{t("signupsChartTitle")}</h2>
          <SignupsChart data={kpis.signupsLast30Days} />
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <h2 className="mb-3 text-sm font-bold text-text">{t("topCitiesChartTitle")}</h2>
          {kpis.topCities.length === 0 ? (
            <p className="text-sm text-muted">{tCommon("deletedUser")}</p>
          ) : (
            <TopCitiesChart data={kpis.topCities} />
          )}
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-border bg-card p-5">
        <h2 className="mb-3 text-sm font-bold text-text">{t("recentReportsTitle")}</h2>
        {recentReports.length === 0 ? (
          <p className="text-sm text-muted">{t("noPendingReports")}</p>
        ) : (
          <div className="flex flex-col gap-2">
            {recentReports.map((report) => (
              <div
                key={report.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-border p-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-text">{report.reason}</p>
                  <p className="text-xs text-muted">
                    {new Date(report.created_at).toLocaleDateString()}
                  </p>
                </div>
                <Link
                  href="/admin/moderation"
                  className="shrink-0 rounded-full border border-teal2 px-3 py-1.5 text-xs font-bold text-teal-ink"
                >
                  {t("moderateLink")}
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
