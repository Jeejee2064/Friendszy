"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

// Presence model — one rule, applied everywhere (<OnlineDot>, chat header…):
//   "online" = currently connected to the realtime presence channel AND the
//   app is in the foreground.
// Realtime presence is ephemeral: the server drops a key when its socket dies,
// so a killed PWA / crashed phone cannot stay "online" forever.
// Fallback (channel not synced yet, or down): profiles.last_seen_at, a
// heartbeat timestamp that EXPIRES by itself (FRESH_MS). We deliberately do
// NOT read profiles.is_online anymore: it is a sticky flag that is only reset
// on a clean pagehide/sign-out, which mobile almost never delivers.
const HEARTBEAT_MS = 30000;
const SEEN_WRITE_MS = 60000;
const POLL_MS = 60000;
const FRESH_MS = 150000; // > SEEN_WRITE_MS + POLL_MS slack
const HIDDEN_GRACE_MS = 20000; // tab switch ≠ offline; backgrounded for real = offline
const CHANNEL_NAME = "online-users";

const PresenceContext = createContext<Set<string>>(new Set());
const GoOfflineContext = createContext<() => Promise<void>>(async () => {});

export function usePresence() {
  return useContext(PresenceContext);
}

// Lets the sign-out flow untrack presence (so other clients see it live)
// before the auth session is torn down — see SignOutButton.
export function useGoOffline() {
  return useContext(GoOfflineContext);
}

export function PresenceProvider({ children }: { children: ReactNode }) {
  // null = realtime channel not synced → fall back to recentIds.
  const [presenceIds, setPresenceIds] = useState<Set<string> | null>(null);
  const [recentIds, setRecentIds] = useState<Set<string>>(new Set());
  const onlineIds = useMemo(() => presenceIds ?? recentIds, [presenceIds, recentIds]);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const userIdRef = useRef<string | null>(null);
  const startedRef = useRef(false);
  const heartbeatRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const retryTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hiddenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seenTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const supabaseRef = useRef(createClient());

  const goOffline = useCallback(async () => {
    const supabase = supabaseRef.current;
    const userId = userIdRef.current;
    const channel = channelRef.current;
    // Sign-out triggers this twice: once explicitly (SignOutButton, while
    // the session is still valid) and again via the SIGNED_OUT auth event
    // fired after signOutUser() completes. By then userIdRef is already
    // cleared below, so this is a no-op instead of retrying a profiles
    // update with a torn-down session.
    if (!channel && !userId) return;
    userIdRef.current = null;
    startedRef.current = false;
    // Cancel any pending auto-reconnect from the CHANNEL_ERROR/TIMED_OUT/CLOSED
    // handler below — otherwise it can fire after we've intentionally gone
    // offline and silently bring the channel back.
    if (retryTimeoutRef.current) {
      clearTimeout(retryTimeoutRef.current);
      retryTimeoutRef.current = null;
    }
    // Null the ref before removing the channel: removeChannel() can
    // synchronously re-invoke this channel's own subscribe callback with
    // "CLOSED", and that callback only acts on channels it still recognizes
    // as current — this stops it from treating our own intentional
    // disconnect as a dropped connection and reconnecting behind our back.
    channelRef.current = null;
    if (heartbeatRef.current) {
      clearInterval(heartbeatRef.current);
      heartbeatRef.current = null;
    }
    if (seenTimerRef.current) {
      clearInterval(seenTimerRef.current);
      seenTimerRef.current = null;
    }
    if (hiddenTimerRef.current) {
      clearTimeout(hiddenTimerRef.current);
      hiddenTimerRef.current = null;
    }
    setPresenceIds(null);
    if (channel) {
      await channel.untrack();
      supabase.removeChannel(channel);
    }
    if (userId) {
      // Last heartbeat, so the fallback expires FRESH_MS from now at most.
      await supabase
        .from("profiles")
        .update({ last_seen_at: new Date().toISOString() })
        .eq("id", userId);
    }
  }, []);

  useEffect(() => {
    const supabase = supabaseRef.current;
    let cancelled = false;
    let pollTimer: ReturnType<typeof setInterval> | null = null;

    // Fallback source only (used while the realtime channel isn't synced):
    // anyone whose heartbeat is fresh. Stale rows age out on their own.
    async function pollRecentIds() {
      // Skip while signed out — PresenceProvider stays mounted across
      // navigation to /login, so this interval would otherwise keep firing
      // with a dead session.
      if (!userIdRef.current) return;
      const since = new Date(Date.now() - FRESH_MS).toISOString();
      const { data, error } = await supabase
        .from("profiles")
        .select("id")
        .gte("last_seen_at", since);
      if (cancelled || error) return;
      setRecentIds(new Set((data ?? []).map((row) => row.id)));
    }

    async function touchLastSeen() {
      const userId = userIdRef.current;
      if (!userId || document.visibilityState !== "visible") return;
      await supabase
        .from("profiles")
        .update({ last_seen_at: new Date().toISOString() })
        .eq("id", userId);
    }

    async function goOnline(userId: string) {
      if (startedRef.current) return;
      startedRef.current = true;
      userIdRef.current = userId;

      const channel = supabase.channel(CHANNEL_NAME, {
        config: { presence: { key: userId } },
      });
      channelRef.current = channel;

      channel.on("presence", { event: "sync" }, () => {
        // Ignore events from a channel we've already abandoned (superseded
        // by a newer one, or intentionally closed via goOffline).
        if (channelRef.current !== channel) return;
        setPresenceIds(new Set(Object.keys(channel.presenceState())));
      });

      channel.subscribe(async (status) => {
        if (cancelled || channelRef.current !== channel) return;

        if (status === "SUBSCRIBED") {
          await channel.track({ online_at: new Date().toISOString() });
          touchLastSeen();
          pollRecentIds();
          return;
        }

        // The socket dropped (network blip, background-tab throttling, etc.)
        // and realtime-js gave up on this channel — without this, other
        // clients' presence updates stop arriving until a hard refresh.
        // (Intentional closes, e.g. via goOffline, already nulled
        // channelRef.current, so they never reach this branch.)
        if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          channelRef.current = null;
          startedRef.current = false;
          setPresenceIds(null);
          if (heartbeatRef.current) {
            clearInterval(heartbeatRef.current);
            heartbeatRef.current = null;
          }
          if (seenTimerRef.current) {
            clearInterval(seenTimerRef.current);
            seenTimerRef.current = null;
          }
          retryTimeoutRef.current = setTimeout(() => {
            retryTimeoutRef.current = null;
            if (!cancelled) goOnline(userId);
          }, 2000);
        }
      });

      heartbeatRef.current = setInterval(() => {
        if (document.visibilityState !== "visible") return;
        channel.track({ online_at: new Date().toISOString() });
      }, HEARTBEAT_MS);
      seenTimerRef.current = setInterval(touchLastSeen, SEEN_WRITE_MS);
    }

    supabase.auth.getUser().then(({ data }) => {
      if (!cancelled && data.user) goOnline(data.user.id);
    });

    pollRecentIds();
    pollTimer = setInterval(pollRecentIds, POLL_MS);

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session?.user) {
        goOnline(session.user.id);
      }
      if (event === "SIGNED_OUT") {
        goOffline();
      }
    });

    function handlePageHide() {
      goOffline();
    }
    window.addEventListener("pagehide", handlePageHide);

    // Foreground = online. Backgrounded for more than HIDDEN_GRACE_MS (phone
    // locked, PWA switched away, tab left) = untrack, so the dot goes grey
    // instead of waiting for the OS to eventually kill the socket.
    // Back in the foreground: re-track, or rejoin if the channel died.
    function handleVisibilityChange() {
      const userId = userIdRef.current;
      if (!userId) return;
      if (document.visibilityState !== "visible") {
        if (hiddenTimerRef.current) clearTimeout(hiddenTimerRef.current);
        hiddenTimerRef.current = setTimeout(() => {
          hiddenTimerRef.current = null;
          channelRef.current?.untrack();
        }, HIDDEN_GRACE_MS);
        return;
      }
      if (hiddenTimerRef.current) {
        clearTimeout(hiddenTimerRef.current);
        hiddenTimerRef.current = null;
      }
      pollRecentIds();
      touchLastSeen();
      if (channelRef.current?.state === "joined") {
        channelRef.current.track({ online_at: new Date().toISOString() });
        return;
      }
      if (!startedRef.current) goOnline(userId);
    }
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      if (pollTimer) clearInterval(pollTimer);
      if (retryTimeoutRef.current) {
        clearTimeout(retryTimeoutRef.current);
        retryTimeoutRef.current = null;
      }
      window.removeEventListener("pagehide", handlePageHide);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      listener.subscription.unsubscribe();
      goOffline();
    };
  }, [goOffline]);

  return (
    <GoOfflineContext.Provider value={goOffline}>
      <PresenceContext.Provider value={onlineIds}>{children}</PresenceContext.Provider>
    </GoOfflineContext.Provider>
  );
}
