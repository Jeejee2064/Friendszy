"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";
import { logAdminAction } from "@/lib/admin/queries";
import { normalizeForSearch } from "@/lib/text";
import { Modal } from "@/components/ui/modal";
import { Notice } from "@/components/ui/notice";
import { AdminIcons } from "./admin-icons";
import { AdminPageHeader } from "./admin-page-header";

const PAGE_SIZE = 15;

type Row = { id: string };

/**
 * Liste admin générique : recherche, pagination, suppression confirmée +
 * journalisée. Sert aux événements, groupes et avis.
 */
export function AdminContentList<T extends Row>({
  adminId,
  title,
  description,
  rows: initialRows,
  searchText,
  renderRow,
  onDelete,
  deleteActionType,
  targetType,
  deleteTitle,
  deleteBody,
  emptyLabel,
}: {
  adminId: string;
  title: string;
  description: string;
  rows: T[];
  searchText: (row: T) => string;
  renderRow: (row: T) => ReactNode;
  onDelete: (row: T) => Promise<void>;
  deleteActionType: string;
  targetType: string;
  deleteTitle: (row: T) => string;
  deleteBody: string;
  emptyLabel: string;
}) {
  const t = useTranslations("Admin.content");
  const tAdmin = useTranslations("Admin");
  const [rows, setRows] = useState(initialRows);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState<T | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; message: string } | null>(null);

  const filtered = useMemo(() => {
    const q = normalizeForSearch(search);
    return q ? rows.filter((r) => normalizeForSearch(searchText(r)).includes(q)) : rows;
  }, [rows, search, searchText]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const visible = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  async function confirmDelete() {
    if (!target) return;
    setDeleting(true);
    setFeedback(null);
    try {
      await onDelete(target);
      logAdminAction(createClient(), {
        adminId,
        actionType: deleteActionType,
        targetType,
        targetId: target.id,
      }).catch(() => {});
      setRows((prev) => prev.filter((r) => r.id !== target.id));
      setFeedback({ kind: "success", message: tAdmin("actionSuccess") });
      setTarget(null);
    } catch {
      setFeedback({ kind: "error", message: tAdmin("actionError") });
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="p-4 md:p-10">
      <AdminPageHeader title={title} description={description} />

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <label className="relative min-w-0 flex-1 sm:max-w-sm">
          <span className="sr-only">{t("search")}</span>
          <AdminIcons.search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" width={18} height={18} />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={t("search")}
            className="min-h-11 w-full rounded-full border border-border bg-card pl-10 pr-4 text-sm outline-none focus:border-teal2"
          />
        </label>
        <p className="text-sm text-muted" aria-live="polite">
          {t("count", { count: filtered.length })}
        </p>
      </div>

      {feedback && <Notice kind={feedback.kind} message={feedback.message} className="mb-4 max-w-md" />}

      {visible.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border p-8 text-center text-sm text-muted">
          {emptyLabel}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {visible.map((row) => (
            <li
              key={row.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3 sm:p-4"
            >
              <div className="min-w-0 flex-1">{renderRow(row)}</div>
              <button
                type="button"
                onClick={() => setTarget(row)}
                aria-label={t("delete")}
                title={t("delete")}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#c42b2b] transition-colors hover:bg-[#fdecec]"
              >
                <AdminIcons.trash />
              </button>
            </li>
          ))}
        </ul>
      )}

      {pageCount > 1 && (
        <div className="mt-4 flex items-center justify-center gap-3 text-sm">
          <button
            type="button"
            disabled={current === 1}
            onClick={() => setPage(current - 1)}
            className="min-h-11 rounded-full border border-border px-4 font-semibold text-muted disabled:opacity-40"
          >
            {t("previous")}
          </button>
          <span className="text-muted">{t("pageOf", { page: current, total: pageCount })}</span>
          <button
            type="button"
            disabled={current === pageCount}
            onClick={() => setPage(current + 1)}
            className="min-h-11 rounded-full border border-border px-4 font-semibold text-muted disabled:opacity-40"
          >
            {t("next")}
          </button>
        </div>
      )}

      <Modal
        open={!!target}
        onClose={() => !deleting && setTarget(null)}
        title={target ? deleteTitle(target) : undefined}
      >
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted">{deleteBody}</p>
          <div className="mt-1 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setTarget(null)}
              disabled={deleting}
              className="min-h-11 rounded-full border border-border px-4 text-sm font-semibold text-muted disabled:opacity-60"
            >
              {t("cancel")}
            </button>
            <button
              type="button"
              onClick={confirmDelete}
              disabled={deleting}
              className="min-h-11 rounded-full px-4 text-sm font-bold text-white disabled:opacity-60"
              style={{ background: "#c42b2b" }}
            >
              {deleting ? "…" : t("confirmDelete")}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
