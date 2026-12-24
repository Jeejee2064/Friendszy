"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ContentFilteredError } from "@/lib/moderation/text-filter";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { useFormatter, useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";
import { useChatPresence } from "@/lib/chat/use-chat-presence";
import {
  listEventMessages,
  sendEventMessage,
  listEventMessageReactions,
  setEventMessageReaction,
  removeEventMessageReaction,
  uploadEventChatPhoto,
  removeEventChatPhoto,
} from "@/lib/events/messages-queries";
import { removeEventMessage } from "@/lib/events/queries";
import type { EventMessageRow, EventMessageReactionRow } from "@/lib/events/types";
import { getProfilesByIds } from "@/lib/profile/queries";
import type { ProfileSummary } from "@/lib/profile/types";
import { PhotoPicker } from "@/components/media/photo-picker";
import { EventMessageBubble } from "@/components/events/event-message-bubble";
import { useChatModeration } from "@/components/chat/use-chat-moderation";
import { ReplyPreviewBar } from "@/components/chat/reply-preview-bar";
import { TypingIndicator } from "@/components/chat/typing-indicator";
import { typingLabel } from "@/lib/chat/typing-label";

function dayDividerLabel(
  date: Date,
  format: ReturnType<typeof useFormatter>,
  t: ReturnType<typeof useTranslations<"Events">>
): string {
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

  if (sameDay(date, now)) return t("today");
  if (sameDay(date, yesterday)) return t("yesterday");
  return format.dateTime(date, { day: "numeric", month: "long" });
}

export function EventChatPane({
  eventId,
  userId,
  isOrganizer,
  initialMessages,
  initialSenders,
  initialReactions,
}: {
  eventId: string;
  userId: string;
  isOrganizer: boolean;
  initialMessages: EventMessageRow[];
  initialSenders: ProfileSummary[];
  initialReactions: EventMessageReactionRow[];
}) {
  useChatPresence("event", eventId, userId);
  const t = useTranslations("Events");
  const tCommon = useTranslations("Common");
  const format = useFormatter();
  const [messages, setMessages] = useState<EventMessageRow[]>(initialMessages);
  const [senderById, setSenderById] = useState<Map<string, ProfileSummary>>(
    () => new Map(initialSenders.map((p) => [p.id, p]))
  );
  const [reactions, setReactions] = useState<EventMessageReactionRow[]>(initialReactions);
  const [replyingTo, setReplyingTo] = useState<EventMessageRow | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const [content, setContent] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [filterNotice, setFilterNotice] = useState(false);
  const [typingUserIds, setTypingUserIds] = useState<string[]>([]);
  // Garde-fou explicite, indépendant de tout ce qui se passe côté
  // présence : tant que je suis moi-même en train d'écrire, mon propre
  // écran ne doit jamais afficher les autres comme en train d'écrire —
  // quelle qu'en soit la cause côté Realtime.
  const [amTyping, setAmTyping] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const messageRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const messageInputRef = useRef<HTMLTextAreaElement>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const isTypingRef = useRef(false);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingStaleTimeoutsRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const messagesById = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages]);
  const { blockedIds, reportMessage, blockSender, modals } = useChatModeration(
    userId,
    "event_message"
  );
  // Les messages des personnes que j'ai bloquées sont masqués.
  const visibleMessages = useMemo(
    () => messages.filter((m) => !blockedIds.has(m.sender_id)),
    [messages, blockedIds]
  );
  const reactionsByMessageId = useMemo(() => {
    const map = new Map<string, EventMessageReactionRow[]>();
    for (const r of reactions) {
      const list = map.get(r.message_id);
      if (list) list.push(r);
      else map.set(r.message_id, [r]);
    }
    return map;
  }, [reactions]);

  function nameFor(profileId: string): string {
    const profile = senderById.get(profileId);
    return profile?.full_name
      ? [profile.full_name, profile.last_name].filter(Boolean).join(" ")
      : tCommon("deletedUser");
  }

  function jumpToMessage(messageId: string) {
    messageRefs.current.get(messageId)?.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlightedId(messageId);
    setTimeout(() => setHighlightedId((prev) => (prev === messageId ? null : prev)), 1500);
  }

  async function toggleReaction(messageId: string, emoji: string) {
    const mine = reactionsByMessageId.get(messageId)?.find((r) => r.user_id === userId);
    const supabase = createClient();
    try {
      if (mine?.emoji === emoji) {
        await removeEventMessageReaction(supabase, messageId, userId);
        setReactions((prev) =>
          prev.filter((r) => !(r.message_id === messageId && r.user_id === userId))
        );
      } else {
        const saved = await setEventMessageReaction(supabase, messageId, userId, emoji);
        setReactions((prev) => [
          ...prev.filter((r) => !(r.message_id === messageId && r.user_id === userId)),
          saved,
        ]);
      }
    } catch {
      // ignore — the realtime event (or next catchUp) reconciles the true state
    }
  }

  // Debounced typing broadcast via presence on the event channel (see
  // channelRef, set by the subscribe effect below) — presence untracks
  // automatically on disconnect, so a torn-down tab never leaves a stuck
  // "typing..." for everyone else.
  function stopTyping() {
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
    if (isTypingRef.current) {
      isTypingRef.current = false;
      setAmTyping(false);
      channelRef.current?.track({ typing: false, user_id: userId });
    }
  }

  function handleContentChange(value: string) {
    setContent(value);
    if (!channelRef.current) return;
    if (value.trim().length === 0) {
      stopTyping();
      return;
    }
    if (!isTypingRef.current) {
      isTypingRef.current = true;
      setAmTyping(true);
      channelRef.current.track({ typing: true, user_id: userId });
    }
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(stopTyping, 3000);
  }

  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let retryTimeout: ReturnType<typeof setTimeout> | null = null;

    // Re-pulls the full message list — used to catch up after (re)connecting,
    // since events missed while the channel was down (dropped socket,
    // backgrounded tab, ...) are otherwise lost for good.
    async function catchUp() {
      try {
        const [fresh, freshReactions] = await Promise.all([
          listEventMessages(supabase, eventId),
          listEventMessageReactions(supabase, eventId),
        ]);
        if (cancelled) return;
        setMessages(fresh);
        setReactions(freshReactions);
        const unseen = [...new Set(fresh.map((m) => m.sender_id))].filter(
          (id) => !senderById.has(id)
        );
        if (unseen.length > 0) {
          const profiles = await getProfilesByIds(supabase, unseen);
          if (!cancelled) {
            setSenderById((prev) => {
              const next = new Map(prev);
              for (const profile of profiles) next.set(profile.id, profile);
              return next;
            });
          }
        }
      } catch {
        // ignore transient errors, next reconnect/visibility change retries
      }
    }

    function subscribe() {
      channel = supabase
        .channel(`event-chat:${eventId}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "event_messages",
            filter: `event_id=eq.${eventId}`,
          },
          async (payload) => {
            const newMessage = payload.new as EventMessageRow;
            setMessages((prev) =>
              prev.some((m) => m.id === newMessage.id) ? prev : [...prev, newMessage]
            );
            if (!senderById.has(newMessage.sender_id)) {
              const profiles = await getProfilesByIds(supabase, [newMessage.sender_id]);
              if (!cancelled && profiles[0]) {
                setSenderById((prev) => new Map(prev).set(profiles[0].id, profiles[0]));
              }
            }
          }
        )
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "event_messages",
            filter: `event_id=eq.${eventId}`,
          },
          (payload) => {
            const updated = payload.new as EventMessageRow;
            setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
          }
        )
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "event_message_reactions",
            filter: `event_id=eq.${eventId}`,
          },
          (payload) => {
            const row = payload.new as EventMessageReactionRow;
            setReactions((prev) => (prev.some((r) => r.id === row.id) ? prev : [...prev, row]));
          }
        )
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "event_message_reactions",
            filter: `event_id=eq.${eventId}`,
          },
          (payload) => {
            const row = payload.new as EventMessageReactionRow;
            setReactions((prev) => prev.map((r) => (r.id === row.id ? row : r)));
          }
        )
        .on(
          "postgres_changes",
          {
            event: "DELETE",
            schema: "public",
            table: "event_message_reactions",
            filter: `event_id=eq.${eventId}`,
          },
          (payload) => {
            const oldRow = payload.old as { id: string };
            setReactions((prev) => prev.filter((r) => r.id !== oldRow.id));
          }
        )
        .subscribe((status) => {
          if (cancelled) return;

          if (status === "SUBSCRIBED") {
            catchUp();
            return;
          }

          // The socket dropped (network blip, background-tab throttling,
          // etc.) — without this, new/removed messages silently stop
          // arriving until the page is refreshed.
          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
            retryTimeout = setTimeout(() => {
              retryTimeout = null;
              if (!cancelled) teardownAndSubscribe();
            }, 2000);
          }
        });
    }

    // supabase.channel(topic) reuses an already-registered channel instance
    // for the same topic instead of creating a fresh one — and
    // removeChannel() only deregisters the topic *after* its internal
    // channel.unsubscribe() resolves (it's async). Calling subscribe()
    // again before that resolves therefore hands back the old, already-
    // `.subscribe()`'d channel object, and `.on()` on it throws "cannot add
    // postgres_changes callbacks ... after subscribe()". Always await the
    // removal first.
    async function teardownAndSubscribe() {
      if (channel) {
        const toRemove = channel;
        channel = null;
        await supabase.removeChannel(toRemove);
      }
      if (!cancelled) subscribe();
    }

    subscribe();

    // Filet de sécurité : un channel Realtime peut arrêter de livrer des
    // événements sans jamais lever CHANNEL_ERROR/TIMED_OUT/CLOSED (socket
    // à moitié mort — le client le croit toujours "joined"), ce qui a
    // laissé des messages invisibles jusqu'au rechargement de la page.
    // Un re-fetch complet toutes les 5s, indépendant du statut du channel,
    // garantit qu'un message manqué apparaît quand même sous peu — sans
    // avoir à diagnostiquer la cause exacte côté Realtime.
    const pollInterval = setInterval(catchUp, 5000);

    // Background tabs get their sockets throttled by the browser; make sure
    // we're still actually connected (and caught up) once it's foregrounded.
    function handleVisibilityChange() {
      if (document.visibilityState !== "visible" || cancelled) return;
      if (channel?.state === "joined") {
        catchUp();
        return;
      }
      teardownAndSubscribe();
    }
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      clearInterval(pollInterval);
      if (retryTimeout) clearTimeout(retryTimeout);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (channel) supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId, userId]);

  // Présence "en train d'écrire" — sur un channel SÉPARÉ de celui des
  // postgres_changes ci-dessus. Les deux étaient mélangés sur un seul
  // channel au départ ; en pratique ça a fini par bloquer la réception des
  // nouveaux messages sur ce channel (voir le même correctif sur la
  // messagerie privée) sans déclencher de CHANNEL_ERROR/CLOSED pour le
  // signaler — donc jamais de reconnexion automatique. Un channel dédié à
  // la présence, sans souscription DB dessus, retire ce risque.
  useEffect(() => {
    const supabase = createClient();
    let cancelled = false;
    let channel: RealtimeChannel | null = null;
    let retryTimeout: ReturnType<typeof setTimeout> | null = null;
    const staleTimeouts = typingStaleTimeoutsRef.current;

    // Reads who's currently tracked as typing from presence state — via le
    // user_id explicite du payload plutôt que la clé du channel
    // (`config.presence.key`) : si un channel réutilisé (même topic) garde
    // une clé d'une session précédente, indexer par clé peut renvoyer sa
    // PROPRE frappe sous le mauvais nom ; le contenu du payload, lui, ne
    // ment pas. Lazily fetches profiles for anyone not already known from
    // a prior message (someone can be typing without having sent a single
    // message yet). Also arms a per-user stale timer: if no fresher sync
    // confirms someone is still typing within 6s, they're dropped locally
    // — a lost "typing: false" event (or a channel that silently stops
    // delivering) can never leave them stuck forever.
    function syncTyping(current: RealtimeChannel) {
      const state = current.presenceState<{ typing?: boolean; user_id?: string }>();
      const ids = [
        ...new Set(
          Object.values(state)
            .flat()
            .filter((entry) => entry.typing && entry.user_id && entry.user_id !== userId)
            .map((entry) => entry.user_id!)
        ),
      ];
      setTypingUserIds(ids);

      for (const [id, timeout] of staleTimeouts) {
        if (!ids.includes(id)) {
          clearTimeout(timeout);
          staleTimeouts.delete(id);
        }
      }
      for (const id of ids) {
        const existing = staleTimeouts.get(id);
        if (existing) clearTimeout(existing);
        staleTimeouts.set(
          id,
          setTimeout(() => {
            staleTimeouts.delete(id);
            setTypingUserIds((prev) => prev.filter((x) => x !== id));
          }, 6000)
        );
      }

      const unseen = ids.filter((id) => !senderById.has(id));
      if (unseen.length > 0) {
        getProfilesByIds(supabase, unseen).then((profiles) => {
          if (cancelled) return;
          setSenderById((prev) => {
            const next = new Map(prev);
            for (const profile of profiles) next.set(profile.id, profile);
            return next;
          });
        });
      }
    }

    function subscribe() {
      channel = supabase
        .channel(`event-chat-typing:${eventId}`, { config: { presence: { key: userId } } })
        .on("presence", { event: "sync" }, () => {
          if (channel) syncTyping(channel);
        })
        .subscribe((status) => {
          if (cancelled) return;

          if (status === "SUBSCRIBED") {
            channelRef.current = channel;
            channel?.track({ typing: false, user_id: userId });
            return;
          }

          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
            if (channelRef.current === channel) channelRef.current = null;
            // Nuller channel AVANT removeChannel : removeChannel peut
            // ré-invoquer ce même callback de statut de façon synchrone
            // (avec CLOSED) avant même de retourner, et sans ce nullage
            // préalable l'appel ré-entrant rappellerait removeChannel sur
            // l'ancien channel indéfiniment -> RangeError (stack overflow).
            const closingChannel = channel;
            channel = null;
            if (closingChannel) {
              supabase.removeChannel(closingChannel);
            }
            retryTimeout = setTimeout(() => {
              retryTimeout = null;
              if (!cancelled) subscribe();
            }, 2000);
          }
        });
    }

    subscribe();

    return () => {
      cancelled = true;
      if (retryTimeout) clearTimeout(retryTimeout);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      for (const timeout of staleTimeouts.values()) clearTimeout(timeout);
      staleTimeouts.clear();
      channelRef.current = null;
      setTypingUserIds([]);
      if (channel) supabase.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId, userId]);

  // Premier affichage : saut direct en bas (pas d'animation). Ensuite,
  // défilement doux seulement pour les nouveaux messages.
  const hasScrolledInitiallyRef = useRef(false);
  useEffect(() => {
    const first = !hasScrolledInitiallyRef.current;
    if (first && messages.length === 0) return;
    hasScrolledInitiallyRef.current = true;
    bottomRef.current?.scrollIntoView({ behavior: first ? "instant" : "smooth" });
  }, [messages.length]);

  // Focus direct sur le champ de saisie quand on choisit de répondre à un
  // message — évite d'avoir à cliquer une seconde fois juste pour pouvoir
  // écrire.
  useEffect(() => {
    if (replyingTo) messageInputRef.current?.focus();
  }, [replyingTo]);

  // Agrandit la zone de saisie selon le texte, jusqu'à la hauteur max (ensuite elle défile).
  useEffect(() => {
    const el = messageInputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [content]);

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    const text = content.trim();
    if ((!text && photos.length === 0) || sending) return;

    const sentPhotos = photos;
    setSending(true);
    setContent("");
    setPhotos([]);
    setFilterNotice(false);
    stopTyping();
    const replyToId = replyingTo?.id ?? null;
    setReplyingTo(null);
    try {
      const supabase = createClient();
      const sent = await sendEventMessage(
        supabase,
        eventId,
        userId,
        text,
        replyToId,
        sentPhotos
      );
      setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
    } catch (err) {
      setContent(text);
      setPhotos(sentPhotos);
      if (err instanceof ContentFilteredError) setFilterNotice(true);
    } finally {
      setSending(false);
    }
  }

  async function handleRemove(messageId: string) {
    const supabase = createClient();
    try {
      await removeEventMessage(supabase, messageId, userId);
    } catch {
      // ignore — the realtime UPDATE (or next catchUp) will reflect the true state
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
        {visibleMessages.length === 0 ? (
          <p className="text-center text-sm text-muted">{t("noMessagesYet")}</p>
        ) : (
          visibleMessages.map((message, i) => {
            const date = new Date(message.created_at);
            const prevMessage = i > 0 ? visibleMessages[i - 1] : null;
            const nextMessage = i < visibleMessages.length - 1 ? visibleMessages[i + 1] : null;
            const prevDate = prevMessage ? new Date(prevMessage.created_at) : null;
            const nextDate = nextMessage ? new Date(nextMessage.created_at) : null;
            const showDivider = !prevDate || date.toDateString() !== prevDate.toDateString();

            // Consecutive messages from the same person, same day, are
            // rendered as one visual group (WhatsApp-style): avatar/name
            // shown once, bubbles stuck together, timestamp only on the
            // last one of the run.
            const groupedWithPrev = !showDivider && prevMessage!.sender_id === message.sender_id;
            const groupedWithNext =
              !!nextMessage &&
              !!nextDate &&
              date.toDateString() === nextDate.toDateString() &&
              nextMessage.sender_id === message.sender_id;

            const repliedTo = message.reply_to_id
              ? messagesById.get(message.reply_to_id)
              : null;

            return (
              <div
                key={message.id}
                ref={(el) => {
                  if (el) messageRefs.current.set(message.id, el);
                  else messageRefs.current.delete(message.id);
                }}
                className={`flex flex-col rounded-xl transition-colors ${
                  i === 0 ? "" : groupedWithPrev ? "mt-0.5" : "mt-3"
                } ${highlightedId === message.id ? "bg-teal2/10" : ""}`}
              >
                {showDivider && (
                  <p className="mb-3 text-center text-xs text-muted">
                    {dayDividerLabel(date, format, t)}
                  </p>
                )}
                <EventMessageBubble
                  message={message}
                  isMine={message.sender_id === userId}
                  sender={senderById.get(message.sender_id)}
                  time={format.dateTime(date, { hour: "2-digit", minute: "2-digit" })}
                  showHeader={!groupedWithPrev}
                  showTime={!groupedWithNext}
                  canRemove={isOrganizer}
                  onRemove={handleRemove}
                  removedLabel={t("messageRemovedPlaceholder")}
                  removeLabel={t("removeMessage")}
                  deletedUserLabel={tCommon("deletedUser")}
                  repliedMessage={
                    message.reply_to_id
                      ? {
                          isMine: repliedTo?.sender_id === userId,
                          senderName: repliedTo ? nameFor(repliedTo.sender_id) : tCommon("deletedUser"),
                          content:
                            repliedTo && !repliedTo.removed_at && !blockedIds.has(repliedTo.sender_id)
                              ? repliedTo.content
                              : null,
                        }
                      : null
                  }
                  reactions={reactionsByMessageId.get(message.id) ?? []}
                  myUserId={userId}
                  onReply={() => setReplyingTo(message)}
                  onToggleReaction={(emoji) => toggleReaction(message.id, emoji)}
                  onJumpToMessage={jumpToMessage}
                  onDelete={() => handleRemove(message.id)}
                  onReport={() => reportMessage(message.id)}
                  onBlock={() => blockSender(message.sender_id, nameFor(message.sender_id))}
                  replyLabel={t("reply")}
                  deleteLabel={t("deleteMessage")}
                  youLabel={tCommon("you")}
                  viewEventLabel={tCommon("viewEvent")}
                  viewPartnerLabel={tCommon("viewPartner")}
                  openPhotoLabel={t("chatPhotoOpen")}
                  closePhotoLabel={t("chatPhotoClose")}
                  prevPhotoLabel={t("chatPhotoPrev")}
                  nextPhotoLabel={t("chatPhotoNext")}
                />
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>
      {modals}

      <TypingIndicator
        label={typingLabel(
          amTyping ? [] : typingUserIds.map((id) => nameFor(id)),
          {
            one: (name) => t("typingOne", { name }),
            two: (a, b) => t("typingTwo", { a, b }),
            many: (count) => t("typingMany", { count }),
          }
        )}
      />

      {replyingTo && (
        <ReplyPreviewBar
          senderLabel={t("replyingTo", {
            name: replyingTo.sender_id === userId ? tCommon("you") : nameFor(replyingTo.sender_id),
          })}
          content={replyingTo.content ?? t("messageRemovedPlaceholder")}
          onCancel={() => setReplyingTo(null)}
          cancelLabel={t("cancelReply")}
        />
      )}

      {filterNotice && (
        <p role="alert" className="px-4 pt-2 text-sm text-[#e55]">
          {tCommon("contentFiltered")}
        </p>
      )}
      <form onSubmit={handleSend} className="chat-composer flex flex-col gap-2 border-t border-border px-4 pt-4">
        <PhotoPicker
          upload={(blob) => uploadEventChatPhoto(createClient(), userId, blob)}
          remove={(url) => removeEventChatPhoto(createClient(), url)}
          value={photos}
          onChange={setPhotos}
          addLabel={t("chatPhotoAdd")}
          errorLabel={t("chatPhotoError")}
          removeLabel={t("chatPhotoRemove")}
          maxPhotos={4}
        />
        <div className="flex items-end gap-2">
        <textarea
          ref={messageInputRef}
          rows={1}
          value={content}
          onChange={(e) => handleContentChange(e.target.value)}
          onKeyDown={(e) => {
            // Entrée envoie, Maj+Entrée insère un retour à la ligne (sauf pendant une composition IME).
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              e.currentTarget.form?.requestSubmit();
            }
          }}
          placeholder={t("messagePlaceholder")}
          className="max-h-32 min-w-0 flex-1 resize-none rounded-2xl border border-border px-4 py-2.5 text-sm outline-none focus:border-teal2"
        />
        <button
          type="submit"
          disabled={sending || (!content.trim() && photos.length === 0)}
          className="rounded-full px-6 py-2.5 font-bold text-white disabled:opacity-60"
          style={{ backgroundImage: "var(--grad)" }}
        >
          {t("send")}
        </button>
        </div>
      </form>
    </div>
  );
}
