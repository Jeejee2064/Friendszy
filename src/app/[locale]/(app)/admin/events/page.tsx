import { createClient } from "@/lib/supabase/server";
import { listEventsForAdmin } from "@/lib/admin/content-queries";
import { AdminEventsClient } from "./admin-events-client";

export default async function AdminEventsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const rows = await listEventsForAdmin(supabase);
  return <AdminEventsClient adminId={user!.id} rows={rows} />;
}
