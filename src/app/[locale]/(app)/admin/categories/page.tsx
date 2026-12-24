import { createClient } from "@/lib/supabase/server";
import { listInterestCategories } from "@/lib/admin/queries";
import { getInterests } from "@/lib/profile/queries";
import { AdminCategoriesClient } from "./admin-categories-client";

export default async function AdminCategoriesPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const [categories, interests] = await Promise.all([
    listInterestCategories(supabase),
    getInterests(supabase),
  ]);
  return (
    <AdminCategoriesClient adminId={user!.id} initialCategories={categories} interests={interests} />
  );
}
