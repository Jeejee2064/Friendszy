import { createClient } from "@/lib/supabase/server";
import { getDashboardKpis } from "@/lib/admin/dashboard-queries";
import { getContentCounts } from "@/lib/admin/content-queries";
import { listOpenReportsWithTargets } from "@/lib/admin/queries";
import { countPendingPartnerListings } from "@/lib/partners/queries";
import { countPendingInterestSuggestions } from "@/lib/interest-suggestions/queries";
import { AdminDashboardClient } from "./admin-dashboard-client";

export default async function AdminDashboardPage() {
  const supabase = await createClient();

  const [kpis, reports, content, pendingPartners, pendingInterests] = await Promise.all([
    getDashboardKpis(supabase),
    listOpenReportsWithTargets(supabase),
    getContentCounts(supabase),
    countPendingPartnerListings(supabase),
    countPendingInterestSuggestions(supabase),
  ]);

  return (
    <AdminDashboardClient
      kpis={kpis}
      recentReports={reports.slice(0, 5)}
      content={content}
      todo={{
        reports: reports.length,
        partners: pendingPartners,
        interests: pendingInterests,
      }}
    />
  );
}
