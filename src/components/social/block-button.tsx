"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Ban } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { blockUser } from "@/lib/blocks/queries";
import { Modal } from "@/components/ui/modal";
import { Notice } from "@/components/ui/notice";

/**
 * Confirmation de blocage (sans bouton déclencheur). À monter seulement quand
 * elle doit être visible. Utilisée par BlockButton et par le menu contextuel
 * des messages de groupe / d'événement.
 */
export function BlockModal({
  blockerId,
  blockedId,
  blockedName,
  onClose,
  onBlocked,
}: {
  blockerId: string;
  blockedId: string;
  blockedName?: string | null;
  onClose: () => void;
  onBlocked: () => void;
}) {
  const t = useTranslations("Report");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  function closeModal() {
    if (pending) return;
    onClose();
  }

  async function handleConfirm() {
    setPending(true);
    setError(false);
    try {
      const supabase = createClient();
      await blockUser(supabase, blockerId, blockedId);
      onBlocked();
    } catch {
      setError(true);
      setPending(false);
    }
  }

  return (
    <Modal open onClose={closeModal} title={t("confirmBlockTitle")}>
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted">
            {t("confirmBlockBody", { name: blockedName ?? "" })}
          </p>

          {error && <Notice kind="error" message={t("error")} />}

          <div className="mt-1 flex justify-end gap-2">
            <button
              type="button"
              onClick={closeModal}
              disabled={pending}
              className="rounded-full border border-border px-4 py-2.5 text-sm font-semibold text-muted disabled:opacity-60"
            >
              {t("cancel")}
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              disabled={pending}
              className="rounded-full px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60"
              style={{ background: "#c42b2b" }}
            >
              {pending ? "…" : t("blockAction")}
            </button>
          </div>
        </div>
      </Modal>
  );
}

export function BlockButton({
  blockerId,
  blockedId,
  blockedName,
  onBlocked,
  compact = false,
}: {
  blockerId: string;
  blockedId: string;
  blockedName?: string | null;
  onBlocked?: () => void;
  compact?: boolean;
}) {
  const t = useTranslations("Report");
  const router = useRouter();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={compact ? t("blockAction") : undefined}
        aria-label={compact ? t("blockAction") : undefined}
        style={{ color: "#c42b2b" }}
        className={
          compact
            ? "flex h-11 w-11 items-center justify-center rounded-full border border-border transition-colors hover:border-[#c42b2b] hover:bg-[#fdecec]"
            : "inline-flex items-center gap-1.5 rounded-full border border-border px-3.5 py-2 text-sm font-semibold transition-colors hover:border-[#c42b2b] hover:bg-[#fdecec]"
        }
      >
        <Ban className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} strokeWidth={2} aria-hidden />
        {!compact && t("blockAction")}
      </button>

      {open && (
        <BlockModal
          blockerId={blockerId}
          blockedId={blockedId}
          blockedName={blockedName}
          onClose={() => setOpen(false)}
          onBlocked={() => {
            setOpen(false);
            if (onBlocked) onBlocked();
            else router.refresh();
          }}
        />
      )}
    </>
  );
}
