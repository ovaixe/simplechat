// The real-time core of the app.
//
// Responsibilities:
//   * Load history over REST, keep it live over a websocket.
//   * Auto-reconnect with exponential backoff; backfill history on reconnect.
//   * Dedup messages by id (guards double-delivery / reconnect overlap).
//   * Optimistic send: show the message immediately, reconcile on server echo.
//   * Track presence + typing, auto-expiring stale typing indicators.

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchMessages, PAGE_SIZE } from "../lib/api";
import type { ChatMessage, ConnectionStatus, ServerEvent } from "../lib/types";

const MAX_BACKOFF_MS = 10_000;
const TYPING_TTL_MS = 4_000; // auto-clear a typing indicator if no refresh

/** True for a confirmed (server-assigned) message id. */
function isConfirmed(id: number | string): id is number {
  return typeof id === "number";
}

/**
 * Merge incoming messages into the existing list:
 *   - skip confirmed messages we already have (dedup by id),
 *   - drop a matching optimistic temp when its server echo arrives,
 *   - keep confirmed messages sorted by id, optimistic temps last.
 */
function mergeMessages(
  existing: ChatMessage[],
  incoming: ChatMessage[]
): ChatMessage[] {
  const confirmed = new Map<number, ChatMessage>();
  let pending: ChatMessage[] = [];

  for (const msg of existing) {
    if (isConfirmed(msg.id)) confirmed.set(msg.id, msg);
    else pending.push(msg);
  }

  for (const msg of incoming) {
    if (!isConfirmed(msg.id)) {
      pending.push(msg);
      continue;
    }
    if (confirmed.has(msg.id)) continue; // already have it
    confirmed.set(msg.id, msg);
    // A confirmed message reconciles the first matching optimistic temp.
    const idx = pending.findIndex(
      (p) => p.username === msg.username && p.text === msg.text
    );
    if (idx !== -1) pending.splice(idx, 1);
  }

  const confirmedList = [...confirmed.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, msg]) => msg);
  pending = pending.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return [...confirmedList, ...pending];
}

export function useChatSocket(username: string) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [onlineUsers, setOnlineUsers] = useState<string[]>([]);
  const [typingUsers, setTypingUsers] = useState<string[]>([]);
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [hasMore, setHasMore] = useState(true);

  const wsRef = useRef<WebSocket | null>(null);
  const attemptRef = useRef(0); // reconnect attempt counter (for backoff)
  const reconnectTimer = useRef<number | null>(null);
  const tempIdRef = useRef(0); // monotonic counter for optimistic ids
  const closedByUs = useRef(false); // distinguish intentional teardown
  const typingTimers = useRef<Record<string, number>>({});
  const hasLoadedHistory = useRef(false);

  const addMessages = useCallback((incoming: ChatMessage[]) => {
    setMessages((prev) => mergeMessages(prev, incoming));
  }, []);

  // ---- typing indicator bookkeeping ----
  const clearTypingTimer = (user: string) => {
    const t = typingTimers.current[user];
    if (t) {
      window.clearTimeout(t);
      delete typingTimers.current[user];
    }
  };

  const setUserTyping = useCallback((user: string, isTyping: boolean) => {
    clearTypingTimer(user);
    if (isTyping) {
      setTypingUsers((prev) => (prev.includes(user) ? prev : [...prev, user]));
      // Safety net: clear if we never get an explicit "stopped" event.
      typingTimers.current[user] = window.setTimeout(() => {
        setTypingUsers((prev) => prev.filter((u) => u !== user));
        delete typingTimers.current[user];
      }, TYPING_TTL_MS);
    } else {
      setTypingUsers((prev) => prev.filter((u) => u !== user));
    }
  }, []);

  // ---- websocket connection (with reconnect) ----
  useEffect(() => {
    if (!username) return;
    closedByUs.current = false;
    hasLoadedHistory.current = false;

    const connect = async () => {
      // On first connect we load history; on reconnect we backfill to close
      // any gap that opened while we were offline. Both go through merge, so
      // duplicates are harmless.
      try {
        const history = await fetchMessages();
        addMessages(history);
        if (!hasLoadedHistory.current) {
          setHasMore(history.length === PAGE_SIZE);
          hasLoadedHistory.current = true;
        }
      } catch {
        // Non-fatal: the socket may still open; history retries on next cycle.
      }

      const proto = window.location.protocol === "https:" ? "wss" : "ws";
      const url = `${proto}://${window.location.host}/ws?username=${encodeURIComponent(
        username
      )}`;
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        attemptRef.current = 0;
        setStatus("open");
      };

      ws.onmessage = (event) => {
        let data: ServerEvent;
        try {
          data = JSON.parse(event.data);
        } catch {
          return;
        }
        if (data.type === "message") {
          addMessages([
            {
              id: data.id,
              username: data.username,
              text: data.text,
              createdAt: data.createdAt,
            },
          ]);
        } else if (data.type === "presence") {
          setOnlineUsers(data.users);
        } else if (data.type === "typing") {
          setUserTyping(data.username, data.isTyping);
        }
      };

      ws.onclose = () => {
        wsRef.current = null;
        if (closedByUs.current) {
          setStatus("closed");
          return;
        }
        // Exponential backoff, capped. Then reconnect (and backfill history).
        const delay = Math.min(
          MAX_BACKOFF_MS,
          1000 * 2 ** attemptRef.current
        );
        attemptRef.current += 1;
        setStatus("reconnecting");
        reconnectTimer.current = window.setTimeout(connect, delay);
      };

      ws.onerror = () => {
        // Let onclose drive the reconnect; closing here makes it deterministic.
        ws.close();
      };
    };

    connect();

    return () => {
      closedByUs.current = true;
      if (reconnectTimer.current) window.clearTimeout(reconnectTimer.current);
      Object.values(typingTimers.current).forEach((t) => window.clearTimeout(t));
      typingTimers.current = {};
      wsRef.current?.close();
    };
  }, [username, addMessages, setUserTyping]);

  // ---- actions ----
  const sendMessage = useCallback(
    (rawText: string) => {
      const text = rawText.trim();
      if (!text) return;

      // Optimistic: show immediately with a temp id; merge reconciles on echo.
      const tempId = `temp-${tempIdRef.current++}`;
      addMessages([
        {
          id: tempId,
          username,
          text,
          createdAt: new Date().toISOString(),
          pending: true,
        },
      ]);

      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "message", text }));
      }
      // If the socket is down, the optimistic message stays "pending" and the
      // user sees we're reconnecting; they can resend if needed.
    },
    [username, addMessages]
  );

  const sendTyping = useCallback((isTyping: boolean) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "typing", isTyping }));
    }
  }, []);

  const loadOlder = useCallback(async (): Promise<number> => {
    // Find the oldest confirmed id to page before.
    const oldest = messages.find((m) => isConfirmed(m.id));
    if (!oldest || !isConfirmed(oldest.id)) return 0;
    const older = await fetchMessages(oldest.id);
    if (older.length < PAGE_SIZE) setHasMore(false);
    if (older.length > 0) addMessages(older);
    return older.length;
  }, [messages, addMessages]);

  // Other users currently typing (the server already excludes us).
  const othersTyping = typingUsers.filter((u) => u !== username);

  return {
    messages,
    onlineUsers,
    typingUsers: othersTyping,
    status,
    hasMore,
    sendMessage,
    sendTyping,
    loadOlder,
  };
}
