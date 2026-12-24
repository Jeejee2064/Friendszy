import { createClient } from "@/lib/supabase/server";
import { listGroupsForAdmin } from "@/lib/admin/content-queries";
import { AdminGroupsClient } from "./admin-groups-client";

export default async function AdminGroupsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const rows = await listGroupsForAdmin(supabase);
  return <AdminGroupsClient adminId={user!.id} rows={rows} />;
}
