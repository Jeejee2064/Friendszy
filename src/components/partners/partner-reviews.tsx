"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";
import {
  listPartnerReviews,
  createPartnerReview,
  deletePartnerReview,
  uploadPartnerReviewPhoto,
  removePartnerReviewPhoto,
  type PartnerReviewRow,
} from "@/lib/partners/reviews";
import { getProfilesByIds } from "@/lib/profile/queries";
import type { ProfileSummary } from "@/lib/profile/types";
import { ReportModal } from "@/components/social/report-button";
import { PhotoPicker } from "@/components/media/photo-picker";
import { PhotoLightbox } from "@/components/media/photo-lightbox";

export function PartnerReviews({ listingId, userId }: { listingId: string; userId: string }) {
  const t = useTranslations("PartnerReviews");
  const tCommon = useTranslations("Common");
  const tReport = useTranslations("Report");
  const format = useFormatter();

  const [reviews, setReviews] = useState<PartnerReviewRow[]>([]);
  const [authors, setAuthors] = useState<Map<string, ProfileSummary>>(new Map());
  const [loaded, setLoaded] = useState(false);
  const [content, setContent] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(false);
  const [reportingReviewId, setReportingReviewId] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ urls: string[]; index: number } | null>(null);

  async function loadAuthors(rows: PartnerReviewRow[]) {
    const ids = [...new Set(rows.map((r) => r.author_id))];
    const profiles = await getProfilesByIds(createClient(), ids);
    setAuthors((prev) => {
      const next = new Map(prev);
      profiles.forEach((p) => next.set(p.id, p));
      return next;
    });
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const rows = await listPartnerReviews(createClient(), listingId);
        if (cancelled) return;
        setReviews(rows);
        await loadAuthors(rows);
      } catch {
        // affiche simplement l'état vide
      } finally {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [listingId]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const text = content.trim();
    if ((!text && photos.length === 0) || sending) return;
    setSending(true);
    setError(false);
    try {
      const saved = await createPartnerReview(createClient(), listingId, userId, text, photos);
      setReviews((prev) => [saved, ...prev]);
      await loadAuthors([saved]);
      setContent("");
      setPhotos([]);
    } catch {
      setError(true);
    } finally {
      setSending(false);
    }
  }

  async function handleDelete(review: PartnerReviewRow) {
    try {
      await deletePartnerReview(createClient(), review.id);
      setReviews((prev) => prev.filter((r) => r.id !== review.id));
      review.image_urls.forEach((u) => removePartnerReviewPhoto(createClient(), u).catch(() => {}));
    } catch {
      setError(true);
    }
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <h3 className="mb-3 text-base font-bold text-text">{t("title")}</h3>

      <form onSubmit={handleSubmit} className="mb-5 flex flex-col gap-3">
        <textarea
          rows={3}
          maxLength={2000}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={t("placeholder")}
          className="resize-none rounded-2xl border border-border px-4 py-2.5 text-sm outline-none focus:border-teal2"
        />
        <PhotoPicker
          upload={(blob) => uploadPartnerReviewPhoto(createClient(), userId, blob)}
          remove={(url) => removePartnerReviewPhoto(createClient(), url)}
          value={photos}
          onChange={setPhotos}
          addLabel={t("photoAdd")}
          errorLabel={t("photoError")}
          removeLabel={t("photoRemove")}
          maxPhotos={4}
        />
        {error && (
          <p className="text-xs" style={{ color: "#c42b2b" }}>
            {t("sendError")}
          </p>
        )}
        <button
          type="submit"
          disabled={sending || (!content.trim() && photos.length === 0)}
          className="self-end rounded-full px-6 py-2.5 font-bold text-white disabled:opacity-60"
          style={{ backgroundImage: "var(--grad)" }}
        >
          {t("publish")}
        </button>
      </form>

      {loaded && reviews.length === 0 && <p className="text-sm text-muted">{t("empty")}</p>}

      <div className="flex flex-col gap-4">
        {reviews.map((review) => {
          const author = authors.get(review.author_id);
          const name = author?.full_name
            ? [author.full_name, author.last_name].filter(Boolean).join(" ")
            : tCommon("deletedUser");
          return (
            <div key={review.id} className="flex gap-3">
              <div
                className="h-8 w-8 shrink-0 overflow-hidden rounded-full"
                style={!author?.avatar_url ? { backgroundImage: "var(--grad)" } : undefined}
              >
                {author?.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={author.avatar_url} alt="" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-sm font-bold text-white">
                    {name.charAt(0).toUpperCase()}
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <span className="text-sm font-bold text-text">{name}</span>
                  <span className="text-xs text-muted">
                    {format.dateTime(new Date(review.created_at), { dateStyle: "medium" })}
                  </span>
                  {review.author_id !== userId && (
                    <button
                      type="button"
                      onClick={() => setReportingReviewId(review.id)}
                      className="ml-auto text-xs font-semibold text-[#c42b2b] hover:underline"
                    >
                      {tReport("action")}
                    </button>
                  )}
                  {review.author_id === userId && (
                    <button
                      type="button"
                      onClick={() => handleDelete(review)}
                      className="ml-auto text-xs font-semibold text-muted hover:text-text"
                    >
                      {t("delete")}
                    </button>
                  )}
                </div>
                {review.content && (
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm text-text">
                    {review.content}
                  </p>
                )}
                {review.image_urls.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {review.image_urls.map((url, i) => (
                      <button
                        key={url}
                        type="button"
                        onClick={() => setLightbox({ urls: review.image_urls, index: i })}
                        aria-label={t("photoOpen")}
                        className="h-24 w-24 overflow-hidden rounded-lg border border-border"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={url} alt="" loading="lazy" className="h-full w-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {reportingReviewId && (
        <ReportModal
          reporterId={userId}
          targetType="partner_review"
          targetId={reportingReviewId}
          onClose={() => setReportingReviewId(null)}
        />
      )}

      {lightbox && (
        <PhotoLightbox
          photos={lightbox.urls}
          index={lightbox.index}
          onClose={() => setLightbox(null)}
          onNavigate={(index) => setLightbox({ ...lightbox, index })}
          closeLabel={tCommon("lightboxClose")}
          prevLabel={tCommon("lightboxPrev")}
          nextLabel={tCommon("lightboxNext")}
        />
      )}
    </div>
  );
}
