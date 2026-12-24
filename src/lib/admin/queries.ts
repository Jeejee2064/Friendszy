import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/supabase";
import { getProfilesByIds } from "@/lib/profile/queries";
import type { ProfileSummary } from "@/lib/profile/types";
import { getMessagesByIds, type MessageRow } from "@/lib/messages/queries";
import { listOpenReports, listAllReports, type ReportRow } from "@/lib/reports/queries";
import { getPartnerListingsByIds, type PartnerListingRow } from "@/lib/partners/queries";
import { listPendingInterestSuggestions } from "@/lib/interest-suggestions/queries";
import type { City, Interest, InterestCategory } from "@/lib/profile/types";
import type {
  ModerationStatus,
  ReportWithTarget,
  ReportTargetContent,
  InterestSuggestionWithProfile,
} from "./types";

type Client = SupabaseClient<Database>;

async function getModerationStatuses(
  supabase: Client,
  ids: string[]
): Promise<Map<string, ModerationStatus>> {
  if (ids.length === 0) return new Map();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, moderation_status")
    .in("id", ids);
  if (error) throw error;
  return new Map(
    (data ?? []).map((row) => [row.id, row.moderation_status as ModerationStatus])
  );
}

async function getProfileCreatedAtMap(
  supabase: Client,
  ids: string[]
): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const { data, error } = await supabase.from("profiles").select("id, created_at").in("id", ids);
  if (error) throw error;
  return new Map((data ?? []).map((row) => [row.id, row.created_at]));
}

async function hydrateReports(
  supabase: Client,
  reports: ReportRow[]
): Promise<ReportWithTarget[]> {
  const profileTargetIds = reports
    .filter((r) => r.target_type === "profile")
    .map((r) => r.target_id);
  const messageTargetIds = reports
    .filter((r) => r.target_type === "message")
    .map((r) => r.target_id);
  const partnerListingTargetIds = reports
    .filter((r) => r.target_type === "partner_listing")
    .map((r) => r.target_id);
  const reporterIds = [
    ...new Set(reports.map((r) => r.reporter_id).filter((v): v is string => !!v)),
  ];

  const [targetProfiles, targetMessages, targetPartnerListings, reporterProfiles] =
    await Promise.all([
      getProfilesByIds(supabase, profileTargetIds),
      getMessagesByIds(supabase, messageTargetIds),
      getPartnerListingsByIds(supabase, partnerListingTargetIds),
      getProfilesByIds(supabase, reporterIds),
    ]);

  const senderIds = [...new Set(targetMessages.map((m) => m.sender_id))];
  const listingCreatorIds = [
    ...new Set(
      targetPartnerListings.map((l) => l.profile_id).filter((v): v is string => !!v)
    ),
  ];
  const [senderProfiles, listingCreatorProfiles] = await Promise.all([
    getProfilesByIds(supabase, senderIds),
    getProfilesByIds(supabase, listingCreatorIds),
  ]);
  const relevantIds = [...profileTargetIds, ...senderIds];
  const [moderationStatusById, createdAtById] = await Promise.all([
    getModerationStatuses(supabase, relevantIds),
    getProfileCreatedAtMap(supabase, relevantIds),
  ]);

  const profileById = new Map<string, ProfileSummary>(
    targetProfiles.map((p) => [p.id, p])
  );
  const reporterById = new Map<string, ProfileSummary>(
    reporterProfiles.map((p) => [p.id, p])
  );
  const senderById = new Map<string, ProfileSummary>(senderProfiles.map((p) => [p.id, p]));
  const messageById = new Map<string, MessageRow>(targetMessages.map((m) => [m.id, m]));
  const listingCreatorById = new Map<string, ProfileSummary>(
    listingCreatorProfiles.map((p) => [p.id, p])
  );
  const listingById = new Map<string, PartnerListingRow>(
    targetPartnerListings.map((l) => [l.id, l])
  );

  const contentById = await getReportedChatContent(supabase, reports);
  const chatSenderIds = [...contentById.values()]
    .map((c) => c.senderId)
    .filter((v): v is string => !!v);
  const chatStatusById = await getModerationStatuses(supabase, chatSenderIds);

  return reports.map((report) => {
    const reporterProfile = report.reporter_id
      ? (reporterById.get(report.reporter_id) ?? null)
      : null;

    if (report.target_type === "profile") {
      return {
        ...report,
        reporterProfile,
        targetProfile: profileById.get(report.target_id) ?? null,
        targetMessage: null,
        targetPartnerListing: null,
        targetModerationStatus: moderationStatusById.get(report.target_id) ?? null,
        targetCreatedAt: createdAtById.get(report.target_id) ?? null,
      };
    }

    if (report.target_type === "message") {
      const message = messageById.get(report.target_id);
      return {
        ...report,
        reporterProfile,
        targetProfile: null,
        targetMessage: message
          ? { ...message, senderProfile: senderById.get(message.sender_id) ?? null }
          : null,
        targetPartnerListing: null,
        targetModerationStatus: message
          ? (moderationStatusById.get(message.sender_id) ?? null)
          : null,
        targetCreatedAt: message ? (createdAtById.get(message.sender_id) ?? null) : null,
      };
    }

    if (report.target_type === "partner_listing") {
      const listing = listingById.get(report.target_id);
      return {
        ...report,
        reporterProfile,
        targetProfile: null,
        targetMessage: null,
        targetPartnerListing: listing
          ? { ...listing, creatorProfile: listing.profile_id ? (listingCreatorById.get(listing.profile_id) ?? null) : null }
          : null,
        targetModerationStatus: null,
        targetCreatedAt: null,
      };
    }

    const targetContent = contentById.get(report.id) ?? null;
    return {
      ...report,
      reporterProfile,
      targetProfile: null,
      targetMessage: null,
      targetPartnerListing: null,
      targetContent,
      targetModerationStatus: targetContent?.senderId
        ? (chatStatusById.get(targetContent.senderId) ?? null)
        : null,
      targetCreatedAt: null,
    };
  });
}

/**
 * Charge (au mieux : une cible illisible ou supprimée donne simplement `null`)
 * le contenu des signalements de groupes, d'événements et de messages de leur
 * chat, indexé par id de signalement.
 */
async function getReportedChatContent(
  supabase: Client,
  reports: ReportRow[]
): Promise<Map<string, ReportTargetContent>> {
  const result = new Map<string, ReportTargetContent>();
  const idsOf = (type: string) =>
    reports.filter((r) => r.target_type === type).map((r) => r.target_id);

  const [groups, events, groupMessages, eventMessages] = await Promise.all([
    idsOf("group").length
      ? supabase.from("groups").select("id, name").in("id", idsOf("group"))
      : Promise.resolve({ data: [] }),
    idsOf("event").length
      ? supabase.from("events").select("id, title").in("id", idsOf("event"))
      : Promise.resolve({ data: [] }),
    idsOf("group_message").length
      ? supabase
          .from("group_messages")
          .select("id, group_id, sender_id, content, removed_at")
          .in("id", idsOf("group_message"))
      : Promise.resolve({ data: [] }),
    idsOf("event_message").length
      ? supabase
          .from("event_messages")
          .select("id, event_id, sender_id, content, removed_at")
          .in("id", idsOf("event_message"))
      : Promise.resolve({ data: [] }),
  ]);

  const reviewIds = idsOf("partner_review");
  const { data: reviewRows } = reviewIds.length
    ? await supabase
        .from("partner_reviews")
        .select("id, listing_id, author_id, content")
        .in("id", reviewIds)
    : { data: [] };
  const reviews = reviewRows ?? [];
  const groupMsgs = groupMessages.data ?? [];
  const eventMsgs = eventMessages.data ?? [];
  const senderProfiles = await getProfilesByIds(supabase, [
    ...new Set([
      ...groupMsgs.map((m) => m.sender_id),
      ...eventMsgs.map((m) => m.sender_id),
      ...reviews.map((r) => r.author_id),
    ]),
  ]);
  const senderById = new Map(senderProfiles.map((p) => [p.id, p]));
  const [chatGroups, chatEvents] = await Promise.all([
    groupMsgs.length
      ? supabase
          .from("groups")
          .select("id, name")
          .in("id", [...new Set(groupMsgs.map((m) => m.group_id))])
      : Promise.resolve({ data: [] }),
    eventMsgs.length
      ? supabase
          .from("events")
          .select("id, title")
          .in("id", [...new Set(eventMsgs.map((m) => m.event_id))])
      : Promise.resolve({ data: [] }),
  ]);
  const groupName = new Map([...(groups.data ?? []), ...(chatGroups.data ?? [])].map((g) => [g.id, g.name]));
  const eventTitle = new Map([...(events.data ?? []), ...(chatEvents.data ?? [])].map((e) => [e.id, e.title]));
  const groupMsgById = new Map(groupMsgs.map((m) => [m.id, m]));
  const eventMsgById = new Map(eventMsgs.map((m) => [m.id, m]));
  const reviewById = new Map(reviews.map((r) => [r.id, r]));
  const { data: listingRows } = reviews.length
    ? await supabase
        .from("partner_listings")
        .select("id, name")
        .in("id", [...new Set(reviews.map((r) => r.listing_id))])
    : { data: [] };
  const listingName = new Map((listingRows ?? []).map((l) => [l.id, l.name]));

  for (const r of reports) {
    if (r.target_type === "group") {
      result.set(r.id, {
        kind: "group", title: groupName.get(r.target_id) ?? null, content: null,
        removed: false, senderId: null, senderProfile: null,
      });
    } else if (r.target_type === "event") {
      result.set(r.id, {
        kind: "event", title: eventTitle.get(r.target_id) ?? null, content: null,
        removed: false, senderId: null, senderProfile: null,
      });
    } else if (r.target_type === "group_message") {
      const m = groupMsgById.get(r.target_id);
      if (m) {
        result.set(r.id, {
          kind: "group_message", title: groupName.get(m.group_id) ?? null, content: m.content,
          removed: !!m.removed_at, senderId: m.sender_id, senderProfile: senderById.get(m.sender_id) ?? null,
        });
      }
    } else if (r.target_type === "partner_review") {
      const rv = reviewById.get(r.target_id);
      if (rv) {
        result.set(r.id, {
          kind: "partner_review", title: listingName.get(rv.listing_id) ?? null, content: rv.content,
          removed: false, senderId: rv.author_id, senderProfile: senderById.get(rv.author_id) ?? null,
        });
      }
    } else if (r.target_type === "event_message") {
      const m = eventMsgById.get(r.target_id);
      if (m) {
        result.set(r.id, {
          kind: "event_message", title: eventTitle.get(m.event_id) ?? null, content: m.content,
          removed: !!m.removed_at, senderId: m.sender_id, senderProfile: senderById.get(m.sender_id) ?? null,
        });
      }
    }
  }
  return result;
}

export async function listOpenReportsWithTargets(
  supabase: Client
): Promise<ReportWithTarget[]> {
  const reports = await listOpenReports(supabase);
  return hydrateReports(supabase, reports);
}

export async function listAllReportsWithTargets(
  supabase: Client,
  limit = 200
): Promise<ReportWithTarget[]> {
  const reports = await listAllReports(supabase, limit);
  return hydrateReports(supabase, reports);
}

export async function listPendingInterestSuggestionsWithProfiles(
  supabase: Client
): Promise<InterestSuggestionWithProfile[]> {
  const suggestions = await listPendingInterestSuggestions(supabase);
  const suggesterIds = [...new Set(suggestions.map((s) => s.suggested_by))];
  const suggesterProfiles = await getProfilesByIds(supabase, suggesterIds);
  const suggesterById = new Map(suggesterProfiles.map((p) => [p.id, p]));

  return suggestions.map((suggestion) => ({
    ...suggestion,
    suggesterProfile: suggesterById.get(suggestion.suggested_by) ?? null,
  }));
}

export type AdminActionRow = Database["public"]["Tables"]["admin_actions"]["Row"];
export type AdminActionWithNames = AdminActionRow & {
  adminProfile: ProfileSummary | null;
  targetProfile: ProfileSummary | null;
};

export async function listAdminActions(
  supabase: Client,
  limit = 200
): Promise<AdminActionWithNames[]> {
  const { data, error } = await supabase
    .from("admin_actions")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  const actions = data ?? [];

  const adminIds = [...new Set(actions.map((a) => a.admin_id))];
  const profileTargetIds = [
    ...new Set(actions.filter((a) => a.target_type === "profile").map((a) => a.target_id)),
  ];

  const [adminProfiles, targetProfiles] = await Promise.all([
    getProfilesByIds(supabase, adminIds),
    getProfilesByIds(supabase, profileTargetIds),
  ]);
  const adminById = new Map(adminProfiles.map((p) => [p.id, p]));
  const targetById = new Map(targetProfiles.map((p) => [p.id, p]));

  return actions.map((a) => ({
    ...a,
    adminProfile: adminById.get(a.admin_id) ?? null,
    targetProfile: a.target_type === "profile" ? (targetById.get(a.target_id) ?? null) : null,
  }));
}

export async function setModerationStatus(
  supabase: Client,
  targetUserId: string,
  status: ModerationStatus
) {
  const { error } = await supabase
    .from("profiles")
    .update({ moderation_status: status })
    .eq("id", targetUserId);
  if (error) throw error;
}

/**
 * Best-effort: a failed audit-log write shouldn't surface as an error on an
 * otherwise-successful moderation action, so callers should not await this
 * inline with the primary action's error handling.
 */
export async function logAdminAction(
  supabase: Client,
  params: {
    adminId: string;
    actionType: string;
    targetType: string;
    targetId: string;
    reason?: string;
  }
) {
  const { error } = await supabase.from("admin_actions").insert({
    admin_id: params.adminId,
    action_type: params.actionType,
    target_type: params.targetType,
    target_id: params.targetId,
    reason: params.reason ?? null,
  });
  if (error) throw error;
}

export async function removeMessageAsAdmin(
  supabase: Client,
  messageId: string,
  adminId: string
) {
  const { error } = await supabase
    .from("messages")
    .update({ removed_at: new Date().toISOString(), removed_by: adminId })
    .eq("id", messageId);
  if (error) throw error;
}

// Manual catalogue management (create/edit/delete interests directly, not
// via a suggestion) — allowed for admins only by RLS
// (interests_insert_admin/interests_update_admin/interests_delete_admin).
export async function createInterest(
  supabase: Client,
  interest: {
    slug: string;
    labelFr: string;
    labelEn: string;
    labelEs: string;
    category: string;
    emoji: string | null;
  }
): Promise<Interest> {
  const { data, error } = await supabase
    .from("interests")
    .insert({
      slug: interest.slug,
      label_fr: interest.labelFr,
      label_en: interest.labelEn,
      label_es: interest.labelEs,
      category: interest.category,
      emoji: interest.emoji,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function updateInterest(
  supabase: Client,
  interestId: number,
  interest: {
    slug: string;
    labelFr: string;
    labelEn: string;
    labelEs: string;
    category: string;
    emoji: string | null;
  }
): Promise<Interest> {
  const { data, error } = await supabase
    .from("interests")
    .update({
      slug: interest.slug,
      label_fr: interest.labelFr,
      label_en: interest.labelEn,
      label_es: interest.labelEs,
      category: interest.category,
      emoji: interest.emoji,
    })
    .eq("id", interestId)
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

/**
 * Throws with a Postgres error code of "23503" (foreign_key_violation) if the
 * interest is still referenced (profile_interests, groups, events,
 * partner_listings) — those FKs have no ON DELETE cascade on purpose.
 */
export async function deleteInterest(supabase: Client, interestId: number) {
  const { error } = await supabase.from("interests").delete().eq("id", interestId);
  if (error) throw error;
}

// Cities catalogue: admin-only add/edit/delete (see
// 20260914140000_cities_catalogue.sql — cities_insert_admin/
// cities_update_admin/cities_delete_admin). No suggestion queue here, unlike
// interests — admins add missing cities directly.
//
// `cities` isn't in the generated Database type yet (see City in
// profile/types.ts) — `as any` needed until `npm run supabase:types` is
// re-run post-migration.
export async function createCity(supabase: Client, name: string): Promise<City> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- see comment above
  const { data, error } = await (supabase as any)
    .from("cities")
    .insert({ name })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function updateCity(supabase: Client, cityId: number, name: string): Promise<City> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- see comment above
  const { data, error } = await (supabase as any)
    .from("cities")
    .update({ name })
    .eq("id", cityId)
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

// cities is not a foreign key target (profiles.city etc. stay free text, see
// the migration) — nothing else in the schema can block this delete with a
// 23503 the way deleteInterest's comment above describes.
export async function deleteCity(supabase: Client, cityId: number) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- see comment above
  const { error } = await (supabase as any).from("cities").delete().eq("id", cityId);
  if (error) throw error;
}

// Interest categories (see 20261001120000_interest_categories.sql). Slugs are
// never edited once created — interests.category references them as plain
// text, so a rename would orphan every interest in the category.
// `interest_categories` isn't in the generated Database type yet — `as any`
// needed until `npm run supabase:types` is re-run post-migration.
export async function listInterestCategories(supabase: Client): Promise<InterestCategory[]> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- see comment above
  const { data, error } = await (supabase as any)
    .from("interest_categories")
    .select("*")
    .order("sort_order")
    .order("label_fr");
  if (error) throw error;
  return data ?? [];
}

type InterestCategoryInput = {
  labelFr: string;
  labelEn: string;
  labelEs: string | null;
  emoji: string | null;
  sortOrder: number;
};

export async function createInterestCategory(
  supabase: Client,
  category: InterestCategoryInput & { slug: string }
): Promise<InterestCategory> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- see comment above
  const { data, error } = await (supabase as any)
    .from("interest_categories")
    .insert({
      slug: category.slug,
      label_fr: category.labelFr,
      label_en: category.labelEn,
      label_es: category.labelEs,
      emoji: category.emoji,
      sort_order: category.sortOrder,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function updateInterestCategory(
  supabase: Client,
  slug: string,
  category: InterestCategoryInput
): Promise<InterestCategory> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- see comment above
  const { data, error } = await (supabase as any)
    .from("interest_categories")
    .update({
      label_fr: category.labelFr,
      label_en: category.labelEn,
      label_es: category.labelEs,
      emoji: category.emoji,
      sort_order: category.sortOrder,
    })
    .eq("slug", slug)
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

// Callers must check no interest still uses the slug first (no FK to do it).
export async function deleteInterestCategory(supabase: Client, slug: string) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- see comment above
  const { error } = await (supabase as any).from("interest_categories").delete().eq("slug", slug);
  if (error) throw error;
}
