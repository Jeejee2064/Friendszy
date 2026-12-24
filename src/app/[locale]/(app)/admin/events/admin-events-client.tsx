"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";
import { deleteEventAsAdmin, type AdminEventRow } from "@/lib/admin/content-queries";
import { AdminContentList } from "@/components/admin/admin-content-list";

export function AdminEventsClient({ adminId, rows }: { adminId: string; rows: AdminEventRow[] }) {
  const t = useTranslations("Admin.events");
  const locale = useLocale();
  const [now] = useState(() => Date.now());
  return (
    <AdminContentList
      adminId={adminId}
      title={t("title")}
      description={t("description")}
      rows={rows}
      searchText={(r) => `${r.title} ${r.city}`}
      deleteActionType="delete_event"
      targetType="event"
      deleteTitle={(r) => t("deleteTitle", { name: r.title })}
      deleteBody={t("deleteBody")}
      emptyLabel={t("empty")}
      onDelete={(r) => deleteEventAsAdmin(createClient(), r.id)}
      renderRow={(r) => {
        const past = new Date(r.starts_at).getTime() < now;
        return (
          <>
            <p className="truncate text-sm font-bold text-text">{r.title}</p>
            <p className="mt-0.5 text-xs text-muted">
              {new Date(r.starts_at).toLocaleDateString(locale, { dateStyle: "medium" })} · {r.city} ·{" "}
              {r.capacity
                ? t("registrationsOfCapacity", { count: r.registrations, capacity: r.capacity })
                : t("registrations", { count: r.registrations })}
              {past && ` · ${t("past")}`}
            </p>
          </>
        );
      }}
    />
  );
}
