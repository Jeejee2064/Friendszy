"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { getOrCreateConversation } from "@/lib/messages/queries";
import { addFriend, removeFriend, type FriendshipInfo } from "@/lib/friends/queries";
import { languageLabel, type Interest, type LookingFor } from "@/lib/profile/types";
import { localizedInterestLabel } from "@/lib/interests/label";
import type { Database } from "@/types/supabase";
import type { EventCardData } from "@/lib/events/types";
import { PageHeader } from "@/components/layout/page-header";
import { OnlineDot } from "@/components/social/online-dot";
import { ReportButton } from "@/components/social/report-button";
import { RemoveFriendButton } from "@/components/social/remove-friend-button";
import { BlockButton } from "@/components/social/block-button";
import { PhotoLightbox } from "@/components/media/photo-lightbox";
import { EventCard } from "@/components/events/event-card";

type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"];

export function PublicProfileClient({
  userId,
  profile,
  interests,
  profileInterestIds,
  myInterestIds,
  partnerInterestIds,
  friendshipInfo,
  photos,
  interestedEvents,
}: {
  userId: string;
  profile: ProfileRow;
  interests: Interest[];
  profileInterestIds: number[];
  myInterestIds: number[];
  partnerInterestIds: number[];
  friendshipInfo: FriendshipInfo | null;
  photos: string[];
  interestedEvents: EventCardData[];
}) {
  const t = useTranslations("Friends");
  const tCommon = useTranslations("Common");
  const tGender = useTranslations("Gender");
  const tFields = useTranslations("ProfileFields");
  const tLookingFor = useTranslations("LookingFor");
  const locale = useLocale();
  const router = useRouter();

  const [added, setAdded] = useState(friendshipInfo !== null);
  const [messaging, setMessaging] = useState(false);
  const [sendingRequest, setSendingRequest] = useState(false);
  const [friendshipId, setFriendshipId] = useState<string | null>(
    friendshipInfo?.friendshipId ?? null
  );
  const [expanded, setExpanded] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  // Une seule galerie plein écran pour toutes les photos du profil — l'avatar
  // d'abord (s'il existe), puis les photos supplémentaires — pour permettre
  // de naviguer d'une photo à l'autre sans fermer/réouvrir la visionneuse.
  const galleryPhotos = [
    ...(profile.avatar_url ? [profile.avatar_url] : []),
    ...photos,
  ];

  const displayName = profile.full_name
    ? [profile.full_name, profile.last_name].filter(Boolean).join(" ")
    : tCommon("deletedUser");
  const isDeleted = !profile.full_name;

  const interestLabel = (id: number) => {
    const interest = interests.find((i) => i.id === id);
    if (!interest) return "";
    return localizedInterestLabel(interest, locale);
  };

  const sortedInterestIds = [...profileInterestIds].sort((a, b) => {
    const aShared = myInterestIds.includes(a) ? 0 : 1;
    const bShared = myInterestIds.includes(b) ? 0 : 1;
    return aShared - bShared;
  });
  const visibleInterestIds = expanded ? sortedInterestIds : sortedInterestIds.slice(0, 3);
  const hiddenCount = sortedInterestIds.length - visibleInterestIds.length;

  async function handleMessage() {
    setMessaging(true);
    try {
      const supabase = createClient();
      const conversationId = await getOrCreateConversation(supabase, userId, profile.id);
      router.push(`/messages?c=${conversationId}`);
    } finally {
      setMessaging(false);
    }
  }

  async function handleAddFriend() {
    setSendingRequest(true);
    try {
      const supabase = createClient();
      await addFriend(supabase, userId, profile.id);
      setAdded(true);
    } finally {
      setSendingRequest(false);
    }
  }

  async function handleRemoveFriend() {
    if (!friendshipId) return;
    const supabase = createClient();
    await removeFriend(supabase, friendshipId);
    setAdded(false);
    setFriendshipId(null);
  }

  return (
    <div className="flex flex-col">
      <PageHeader title={displayName} onBack={() => router.back()} backLabel={tCommon("back")} />

      <div className="p-6 md:p-10">
        <div className="mx-auto flex max-w-lg flex-col items-center gap-4 rounded-2xl border border-border bg-card p-8 text-center">
          <div className="relative h-24 w-24 shrink-0">
            <div
              className="h-24 w-24 overflow-hidden rounded-full"
              style={!profile.avatar_url ? { backgroundImage: "var(--grad)" } : undefined}
            >
              {profile.avatar_url ? (
                <button
                  type="button"
                  onClick={() => setLightboxIndex(0)}
                  className="h-full w-full"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={profile.avatar_url}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                </button>
              ) : (
                <div className="flex h-full w-full items-center justify-center text-3xl font-bold text-white">
                  {displayName.charAt(0).toUpperCase()}
                </div>
              )}
            </div>
            <OnlineDot
              userId={profile.id}
              className="absolute bottom-1 right-1 h-4 w-4"
            />
          </div>

          <div>
            <p className="text-xl font-extrabold text-text">{displayName}</p>
            <p className="text-sm text-muted">
              {[profile.city, profile.age].filter(Boolean).join(" · ")}
              {profile.gender ? ` · ${tGender(profile.gender)}` : ""}
            </p>
          </div>

          {profile.bio && <p className="text-sm text-text">{profile.bio}</p>}

          {(profile.looking_for.length > 0 || profile.languages.length > 0) && (
            <div className="flex w-full flex-col gap-3 text-center">
              {profile.looking_for.length > 0 && (
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-muted">
                    {tFields("lookingForLabel")}
                  </p>
                  <p className="mt-1 text-sm font-semibold text-text">
                    {(profile.looking_for as LookingFor[])
                      .map((option) => {
                        if (option === "other" && profile.looking_for_other) {
                          return profile.looking_for_other;
                        }
                        if (option === "activity_partner") {
                          const names = partnerInterestIds
                            .map((id) => interests.find((i) => i.id === id))
                            .filter((i): i is Interest => Boolean(i))
                            .map((i) => localizedInterestLabel(i, locale));
                          return names.length > 0
                            ? tLookingFor("activityPartnerOf", { list: names.join(", ") })
                            : tLookingFor("activityPartnerAny");
                        }
                        return tLookingFor(option);
                      })
                      .join(", ")}
                  </p>
                </div>
              )}
              {profile.languages.length > 0 && (
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-muted">
                    {tFields("languagesLabel")}
                  </p>
                  <div className="mt-1 flex flex-wrap justify-center gap-2">
                    {profile.languages.map((code) => (
                      <span
                        key={code}
                        className="rounded-full border border-border px-3 py-1 text-sm font-semibold text-text"
                      >
                        {languageLabel(code, locale)}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {sortedInterestIds.length > 0 && (
            <div className="flex flex-col items-center gap-2">
              <div className="flex flex-wrap justify-center gap-2">
                {visibleInterestIds.map((id) => {
                  const shared = myInterestIds.includes(id);
                  return (
                    <span
                      key={id}
                      className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${
                        shared ? "border-teal2 text-teal-ink" : "border-border text-text"
                      }`}
                    >
                      {shared ? "✓ " : ""}
                      {interestLabel(id)}
                    </span>
                  );
                })}
              </div>
              {sortedInterestIds.length > 3 && (
                <button
                  type="button"
                  onClick={() => setExpanded((prev) => !prev)}
                  className="text-xs font-semibold text-teal-ink hover:underline"
                >
                  {expanded ? tFields("showLess") : tFields("showMore", { count: hiddenCount })}
                </button>
              )}
            </div>
          )}

          {photos.length > 0 && (
            <div className="flex w-full flex-wrap justify-center gap-2">
              {photos.map((url) => (
                <button
                  key={url}
                  type="button"
                  onClick={() => setLightboxIndex(galleryPhotos.indexOf(url))}
                  className="h-24 w-24 overflow-hidden rounded-lg border border-border"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={url} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}

          {!isDeleted && (
            <div className="mt-2 flex w-full flex-col items-center gap-3">
              <div className="flex w-full flex-col gap-2">
                <button
                  onClick={handleMessage}
                  disabled={messaging}
                  className="w-full rounded-full px-6 py-2.5 text-sm font-bold text-white disabled:opacity-60"
                  style={{ backgroundImage: "var(--grad)" }}
                >
                  💬 {t("message")}
                </button>

                {added ? (
                  <span className="text-center text-xs font-semibold text-teal-ink">
                    {t("friendsBadge")}
                  </span>
                ) : (
                  <button
                    onClick={handleAddFriend}
                    disabled={sendingRequest}
                    className="w-full rounded-full border-2 border-teal2 px-6 py-2 text-sm font-bold text-teal-ink disabled:opacity-60"
                  >
                    + {t("addFriend")}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-full border border-border">
                  <ReportButton
                    reporterId={userId}
                    targetType="profile"
                    targetId={profile.id}
                    compact
                  />
                </div>
                <div className="flex h-8 w-8 items-center justify-center rounded-full border border-border">
                  <BlockButton
                    blockerId={userId}
                    blockedId={profile.id}
                    blockedName={displayName}
                    onBlocked={() => router.push("/friends")}
                    compact
                  />
                </div>
                {added && friendshipId && (
                  <RemoveFriendButton
                    name={displayName}
                    avatarUrl={profile.avatar_url}
                    onConfirm={handleRemoveFriend}
                  />
                )}
              </div>
            </div>
          )}
        </div>

        {interestedEvents.length > 0 && (
          <div className="mx-auto mt-6 max-w-lg">
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-muted">
              {t("interestedEventsTitle")}
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {interestedEvents.map((event) => (
                <EventCard key={event.id} event={event} />
              ))}
            </div>
          </div>
        )}
      </div>

      {lightboxIndex !== null && (
        <PhotoLightbox
          photos={galleryPhotos}
          index={lightboxIndex}
          onClose={() => setLightboxIndex(null)}
          onNavigate={setLightboxIndex}
          closeLabel={tCommon("lightboxClose")}
          prevLabel={tCommon("lightboxPrev")}
          nextLabel={tCommon("lightboxNext")}
        />
      )}
    </div>
  );
}
