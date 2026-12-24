import type { ProfileSummary } from "@/lib/profile/types";
import type { MessageRow } from "@/lib/messages/queries";
import type { ReportRow } from "@/lib/reports/queries";
import type { PartnerListingRow } from "@/lib/partners/queries";
import type { InterestSuggestionRow } from "@/lib/interest-suggestions/queries";

export type ModerationStatus = "active" | "suspended" | "banned";

/** Cible d'un signalement de groupe / événement (ou d'un message de leur chat). */
export type ReportTargetContent = {
  kind: "group" | "group_message" | "event" | "event_message" | "partner_review";
  /** Nom du groupe ou titre de l'événement (pour un message : celui du chat concerné). */
  title: string | null;
  /** Texte du message (null pour un groupe / événement). */
  content: string | null;
  removed: boolean;
  senderId: string | null;
  senderProfile: ProfileSummary | null;
};

export type ReportWithTarget = ReportRow & {
  targetContent?: ReportTargetContent | null;
  reporterProfile: ProfileSummary | null;
  targetProfile: ProfileSummary | null;
  targetMessage: (MessageRow & { senderProfile: ProfileSummary | null }) | null;
  targetPartnerListing: (PartnerListingRow & { creatorProfile: ProfileSummary | null }) | null;
  /** moderation_status of the reported user (profile target, or message sender) */
  targetModerationStatus: ModerationStatus | null;
  /** created_at of the reported user's profile — drives the "new account" flag. */
  targetCreatedAt: string | null;
};

export type InterestSuggestionWithProfile = InterestSuggestionRow & {
  suggesterProfile: ProfileSummary | null;
};

