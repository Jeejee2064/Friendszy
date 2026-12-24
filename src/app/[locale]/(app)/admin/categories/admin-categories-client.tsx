"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { Interest, InterestCategory } from "@/lib/profile/types";
import { localizedCategoryLabel, invalidateInterestCategories } from "@/lib/interests/categories";
import { AdminCategoriesSection } from "../interest-suggestions/admin-categories-section";
import { AdminPageHeader } from "@/components/admin/admin-page-header";

export function AdminCategoriesClient({
  adminId,
  initialCategories,
  interests,
}: {
  adminId: string;
  initialCategories: InterestCategory[];
  interests: Interest[];
}) {
  const t = useTranslations("Admin.categoriesPage");
  const tCategory = useTranslations("InterestCategories");
  const locale = useLocale();
  const [categories, setCategories] = useState(initialCategories);

  function categoryName(slug: string): string {
    const row = categories.find((c) => c.slug === slug);
    if (row) return localizedCategoryLabel(row, locale);
    return tCategory.has(slug) ? tCategory(slug) : slug;
  }

  return (
    <div className="p-4 md:p-10">
      <AdminPageHeader title={t("title")} description={t("description")} />
      <AdminCategoriesSection
        adminId={adminId}
        categories={categories}
        interests={interests}
        categoryName={categoryName}
        onChange={(next) => {
          setCategories(next);
          invalidateInterestCategories();
        }}
      />
    </div>
  );
}
