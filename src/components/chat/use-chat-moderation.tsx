"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";
import { listBlockedProfiles } from "@/lib/blocks/queries";
import type { ReportTargetType } from "@/lib/reports/queries";
import { ReportModal } from "@/components/social/report-button";
import { BlockModal } from "@/components/social/block-button";

/**
 * Modération côté utilisateur des chats de groupe et d'événement :
 * - `blockedIds` : auteurs que j'ai bloqués → leurs messages sont masqués ;
 * - `reportMessage` / `blockSender` : ouvrent les fenêtres de signalement et
 *   de blocage depuis le menu d'un message ;
 * - `modals` : à rendre une fois dans le composant du chat.
 */
export function useChatModeration(
  userId: string,
  messageTargetType: Extract<ReportTargetType, "group_message" | "event_message">
): {
  blockedIds: Set<string>;
  reportMessage: (messageId: string) => void;
  blockSender: (senderId: string, senderName: string) => void;
  modals: ReactNode;
} {
  const [blockedIds, setBlockedIds] = useState<Set<string>>(() => new Set());
  const [reporting, setReporting] = useState<string | null>(null);
  const [blocking, setBlocking] = useState<{ id: string; name: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    listBlockedProfiles(createClient())
      .then((rows) => {
        if (!cancelled) setBlockedIds(new Set(rows.map((r) => r.id)));
      })
      .catch(() => {
        // Liste indisponible : les messages restent visibles, le blocage
        // reste possible (la base refuse déjà les interactions bloquées).
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const reportMessage = useCallback((messageId: string) => setReporting(messageId), []);
  const blockSender = useCallback(
    (senderId: string, senderName: string) => setBlocking({ id: senderId, name: senderName }),
    []
  );

  const modals = (
    <>
      {reporting && (
        <ReportModal
          reporterId={userId}
          targetType={messageTargetType}
          targetId={reporting}
          onClose={() => setReporting(null)}
        />
      )}
      {blocking && (
        <BlockModal
          blockerId={userId}
          blockedId={blocking.id}
          blockedName={blocking.name}
          onClose={() => setBlocking(null)}
          onBlocked={() => {
            setBlockedIds((prev) => new Set(prev).add(blocking.id));
            setBlocking(null);
          }}
        />
      )}
    </>
  );

  return { blockedIds, reportMessage, blockSender, modals };
}
