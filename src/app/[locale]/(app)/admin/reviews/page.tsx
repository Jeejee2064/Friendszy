import { createClient } from "@/lib/supabase/server";
import { listReviewsForAdmin } from "@/lib/admin/content-queries";
import { AdminReviewsClient } from "./admin-reviews-client";

export default async function AdminReviewsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const rows = await listReviewsForAdmin(supabase);
  return <AdminReviewsClient adminId={user!.id} rows={rows} />;
}
