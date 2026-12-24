import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/supabase";

type Client = SupabaseClient<Database>;

export type AdminEventRow = {
  id: string;
  title: string;
  city: string;
  starts_at: string;
  capacity: number | null;
  creator_id: string | null;
  interest_id: number;
  registrations: number;
};

export async function listEventsForAdmin(supabase: Client): Promise<AdminEventRow[]> {
  const { data, error } = await supabase
    .from("events")
    .select("id, title, city, starts_at, capacity, creator_id, interest_id")
    .order("starts_at", { ascending: false })
    .limit(300);
  if (error) throw error;
  const events = data ?? [];
  const counts = new Map<string, number>();
  if (events.length > 0) {
    const { data: rows } = await supabase.rpc("get_event_registration_counts", {
      p_event_ids: events.map((e) => e.id),
    });
    for (const r of rows ?? []) counts.set(r.event_id, r.registration_count);
  }
  return events.map((e) => ({ ...e, registrations: counts.get(e.id) ?? 0 }));
}

export async function deleteEventAsAdmin(supabase: Client, id: string) {
  const { error } = await supabase.from("events").delete().eq("id", id);
  if (error) throw error;
}

export type AdminGroupRow = {
  id: string;
  name: string;
  created_at: string;
  max_members: number;
  creator_id: string | null;
  interest_id: number | null;
  members: number;
};

export async function listGroupsForAdmin(supabase: Client): Promise<AdminGroupRow[]> {
  const { data, error } = await supabase
    .from("groups")
    .select("id, name, created_at, max_members, creator_id, interest_id")
    .order("created_at", { ascending: false })
    .limit(300);
  if (error) throw error;
  const groups = data ?? [];
  const counts = new Map<string, number>();
  if (groups.length > 0) {
    const { data: rows } = await supabase.rpc("get_group_member_counts", {
      p_group_ids: groups.map((g) => g.id),
    });
    for (const r of rows ?? []) counts.set(r.group_id, r.member_count);
  }
  return groups.map((g) => ({ ...g, members: counts.get(g.id) ?? 0 }));
}

export async function deleteGroupAsAdmin(supabase: Client, id: string) {
  const { error } = await supabase.from("groups").delete().eq("id", id);
  if (error) throw error;
}

export type AdminReviewRow = {
  id: string;
  content: string;
  created_at: string;
  author_id: string;
  listing_id: string;
  listing_name: string | null;
  photos: number;
};

export async function listReviewsForAdmin(supabase: Client): Promise<AdminReviewRow[]> {
  const { data, error } = await supabase
    .from("partner_reviews")
    .select("id, content, created_at, author_id, listing_id, image_urls")
    .order("created_at", { ascending: false })
    .limit(300);
  if (error) throw error;
  const reviews = data ?? [];
  const listingIds = [...new Set(reviews.map((r) => r.listing_id))];
  const names = new Map<string, string>();
  if (listingIds.length > 0) {
    const { data: listings } = await supabase
      .from("partner_listings")
      .select("id, name")
      .in("id", listingIds);
    for (const l of listings ?? []) names.set(l.id, l.name);
  }
  return reviews.map((r) => ({
    id: r.id,
    content: r.content,
    created_at: r.created_at,
    author_id: r.author_id,
    listing_id: r.listing_id,
    listing_name: names.get(r.listing_id) ?? null,
    photos: r.image_urls?.length ?? 0,
  }));
}

export async function deleteReviewAsAdmin(supabase: Client, id: string) {
  const { error } = await supabase.from("partner_reviews").delete().eq("id", id);
  if (error) throw error;
}

export type ContentCounts = {
  upcomingEvents: number | null;
  groups: number | null;
  activePartners: number | null;
  reviews: number | null;
};

async function count(
  p: PromiseLike<{ count: number | null; error: unknown }>
): Promise<number | null> {
  try {
    const { count: c, error } = await p;
    return error ? null : (c ?? 0);
  } catch {
    return null;
  }
}

export async function getContentCounts(supabase: Client): Promise<ContentCounts> {
  const [upcomingEvents, groups, activePartners, reviews] = await Promise.all([
    count(
      supabase
        .from("events")
        .select("*", { count: "exact", head: true })
        .gte("starts_at", new Date().toISOString())
    ),
    count(supabase.from("groups").select("*", { count: "exact", head: true })),
    count(
      supabase
        .from("partner_listings")
        .select("*", { count: "exact", head: true })
        .eq("status", "active")
    ),
    count(supabase.from("partner_reviews").select("*", { count: "exact", head: true })),
  ]);
  return { upcomingEvents, groups, activePartners, reviews };
}
