"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Trash2, UserMinus } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Notice } from "@/components/ui/notice";

export function RemoveFriendButton({
  name,
  avatarUrl,
  onConfirm,
  size = "sm",
}: {
  name: string;
  avatarUrl?: string | null;
  onConfirm: () => Promise<void>;
  size?: "sm" | "md";
}) {
  const t = useTranslations("Friends");
  const tReport = useTranslations("Report");
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  function closeModal() {
    if (pending) return;
    setOpen(false);
    setError(false);
  }

  async function handleConfirm() {
    setPending(true);
    setError(false);
    try {
      await onConfirm();
      setOpen(false);
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={t("remove")}
        aria-label={t("remove")}
        style={{ color: "#c42b2b" }}
        className={`flex items-center justify-center rounded-full border border-border transition-colors hover:border-[#c42b2b] hover:bg-[#fdecec] ${
          size === "md" ? "h-11 w-11" : "h-8 w-8"
        }`}
      >
        <Trash2 className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
      </button>

      <Modal open={open} onClose={closeModal}>
        <div className="flex flex-col items-center gap-3 pt-1 text-center">
          <div className="relative">
            <div
              className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full text-2xl font-extrabold text-white"
              style={!avatarUrl ? { backgroundImage: "var(--grad)" } : undefined}
            >
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                name.charAt(0).toUpperCase()
              )}
            </div>
            <span
              className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-white text-white"
              style={{ background: "#c42b2b" }}
            >
              <UserMinus className="h-4 w-4" strokeWidth={2.2} aria-hidden />
            </span>
          </div>

          <h3 className="mt-1 text-lg font-extrabold text-text">{t("confirmRemoveTitle")}</h3>
          <p className="text-sm text-muted">{t("confirmRemoveBody", { name })}</p>

          {error && (
            <div className="w-full">
              <Notice kind="error" message={tReport("error")} />
            </div>
          )}

          <div className="mt-2 flex w-full flex-col gap-2 sm:flex-row-reverse">
            <button
              type="button"
              onClick={handleConfirm}
              disabled={pending}
              className="flex-1 rounded-full px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60"
              style={{ background: "#c42b2b" }}
            >
              {pending ? "…" : t("confirmRemoveAction")}
            </button>
            <button
              type="button"
              onClick={closeModal}
              disabled={pending}
              className="flex-1 rounded-full border border-border px-4 py-2.5 text-sm font-semibold text-muted disabled:opacity-60"
            >
              {tReport("cancel")}
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
