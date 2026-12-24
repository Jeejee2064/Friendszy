"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Flag } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { createReport, type ReportTargetType } from "@/lib/reports/queries";
import { Modal } from "@/components/ui/modal";
import { Notice } from "@/components/ui/notice";

const REPORT_REASONS = [
  "harassment",
  "inappropriate_content",
  "fake_profile",
  "spam",
  "other",
] as const;

/**
 * Fenêtre de signalement (sans bouton déclencheur). À monter seulement quand
 * elle doit être visible : l'état interne (motif, détails, succès) repart de
 * zéro à chaque montage. Utilisée par le bouton « Signaler » ci-dessous et par
 * le menu contextuel des messages de groupe / d'événement.
 */
export function ReportModal({
  reporterId,
  targetType,
  targetId,
  onClose,
  onReported,
}: {
  reporterId: string;
  targetType: ReportTargetType;
  targetId: string;
  onClose: () => void;
  onReported?: () => void;
}) {
  const t = useTranslations("Report");
  const [reasonCode, setReasonCode] =
    useState<(typeof REPORT_REASONS)[number]>("harassment");
  const [details, setDetails] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const [success, setSuccess] = useState(false);

  function handleClose() {
    if (pending) return;
    if (success) onReported?.();
    onClose();
  }

  async function handleSubmit() {
    setPending(true);
    setError(false);
    const trimmed = details.trim();
    const reason = trimmed ? `${reasonCode}: ${trimmed}` : reasonCode;
    try {
      const supabase = createClient();
      await createReport(supabase, reporterId, targetType, targetId, reason);
      setSuccess(true);
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <Modal
        open
        onClose={handleClose}
        title={
          targetType === "profile"
            ? t("modalTitleProfile")
            : targetType === "partner_listing"
              ? t("modalTitlePartnerListing")
              : targetType === "event"
                ? t("modalTitleEvent")
                : targetType === "group"
                  ? t("modalTitleGroup")
                  : targetType === "event_message" || targetType === "group_message"
                    ? t("modalTitleEventMessage")
                    : t("modalTitleMessage")
        }
      >
        {success ? (
          <div className="flex flex-col gap-3">
            <Notice kind="success" message={t("success")} />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleClose}
                className="rounded-full px-4 py-2.5 text-sm font-bold text-white"
                style={{ backgroundImage: "var(--grad)" }}
              >
                {t("close")}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-2">
              {REPORT_REASONS.map((code) => (
                <label key={code} className="flex items-center gap-2 text-sm text-text">
                  <input
                    type="radio"
                    name={`report-reason-${targetId}`}
                    checked={reasonCode === code}
                    onChange={() => setReasonCode(code)}
                  />
                  {t(`reasons.${code}`)}
                </label>
              ))}
            </div>

            <textarea
              rows={3}
              placeholder={t("detailsPlaceholder")}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              className="rounded-lg border border-border px-3 py-2.5 text-sm outline-none focus:border-teal2"
            />

            {error && <Notice kind="error" message={t("error")} />}

            <div className="mt-1 flex justify-end gap-2">
              <button
                type="button"
                onClick={handleClose}
                disabled={pending}
                className="rounded-full border border-border px-4 py-2.5 text-sm font-semibold text-muted disabled:opacity-60"
              >
                {t("cancel")}
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={pending}
                className="rounded-full px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60"
                style={{ backgroundImage: "var(--grad)" }}
              >
                {pending ? "…" : t("submit")}
              </button>
            </div>
          </div>
        )}
      </Modal>
  );
}

export function ReportButton({
  reporterId,
  targetType,
  targetId,
  compact = false,
}: {
  reporterId: string;
  targetType: ReportTargetType;
  targetId: string;
  compact?: boolean;
}) {
  const t = useTranslations("Report");
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState(false);

  if (done) {
    return <span className="text-xs text-muted">{t("reported")}</span>;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={compact ? t("action") : undefined}
        aria-label={compact ? t("action") : undefined}
        style={{ color: "#c42b2b" }}
        className={
          compact
            ? "flex h-11 w-11 items-center justify-center rounded-full border border-border transition-colors hover:border-[#c42b2b] hover:bg-[#fdecec]"
            : "inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-2 text-sm font-semibold transition-colors hover:border-[#c42b2b] hover:bg-[#fdecec]"
        }
      >
        <Flag className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} strokeWidth={2} aria-hidden />
        {!compact && t("action")}
      </button>

      {open && (
        <ReportModal
          reporterId={reporterId}
          targetType={targetType}
          targetId={targetId}
          onClose={() => setOpen(false)}
          onReported={() => setDone(true)}
        />
      )}
    </>
  );
}
