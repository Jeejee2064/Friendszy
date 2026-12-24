"use client";

import { useLocale, useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";
import { deleteGroupAsAdmin, type AdminGroupRow } from "@/lib/admin/content-queries";
import { AdminContentList } from "@/components/admin/admin-content-list";

export function AdminGroupsClient({ adminId, rows }: { adminId: string; rows: AdminGroupRow[] }) {
  const t = useTranslations("Admin.groups");
  const locale = useLocale();
  return (
    <AdminContentList
      adminId={adminId}
      title={t("title")}
      description={t("description")}
      rows={rows}
      searchText={(r) => r.name}
      deleteActionType="delete_group"
      targetType="group"
      deleteTitle={(r) => t("deleteTitle", { name: r.name })}
      deleteBody={t("deleteBody")}
      emptyLabel={t("empty")}
      onDelete={(r) => deleteGroupAsAdmin(createClient(), r.id)}
      renderRow={(r) => (
        <>
          <p className="truncate text-sm font-bold text-text">{r.name}</p>
          <p className="mt-0.5 text-xs text-muted">
            {t("members", { count: r.members, max: r.max_members })} ·{" "}
            {t("created", { date: new Date(r.created_at).toLocaleDateString(locale, { dateStyle: "medium" }) })}
          </p>
        </>
      )}
    />
  );
}
