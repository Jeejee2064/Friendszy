"use client";

import { useLocale, useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";
import { deleteReviewAsAdmin, type AdminReviewRow } from "@/lib/admin/content-queries";
import { AdminContentList } from "@/components/admin/admin-content-list";

export function AdminReviewsClient({ adminId, rows }: { adminId: string; rows: AdminReviewRow[] }) {
  const t = useTranslations("Admin.reviews");
  const locale = useLocale();
  return (
    <AdminContentList
      adminId={adminId}
      title={t("title")}
      description={t("description")}
      rows={rows}
      searchText={(r) => `${r.content} ${r.listing_name ?? ""}`}
      deleteActionType="delete_partner_review"
      targetType="partner_review"
      deleteTitle={() => t("deleteTitle")}
      deleteBody={t("deleteBody")}
      emptyLabel={t("empty")}
      onDelete={(r) => deleteReviewAsAdmin(createClient(), r.id)}
      renderRow={(r) => (
        <>
          <p className="truncate text-sm font-bold text-text">{r.listing_name ?? t("unknownListing")}</p>
          <p className="mt-0.5 line-clamp-2 text-sm text-text">{r.content || t("photoOnly")}</p>
          <p className="mt-0.5 text-xs text-muted">
            {new Date(r.created_at).toLocaleDateString(locale, { dateStyle: "medium" })}
            {r.photos > 0 && ` · ${t("photos", { count: r.photos })}`}
          </p>
        </>
      )}
    />
  );
}
