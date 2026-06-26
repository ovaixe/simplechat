import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import MessageBubble from "./MessageBubble";
import type { ChatMessage } from "../lib/types";

interface Props {
  messages: ChatMessage[];
  currentUser: string;
  hasMore: boolean;
  loadOlder: () => Promise<number>;
}

// How close to the bottom (px) still counts as "following the conversation".
const NEAR_BOTTOM_PX = 80;
// Trigger history load when scrolled within this many px of the top.
const TOP_TRIGGER_PX = 60;

export default function MessageList({
  messages,
  currentUser,
  hasMore,
  loadOlder,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [showPill, setShowPill] = useState(false);

  // Live "are we near the bottom" flag, kept current by the scroll handler so
  // it reflects the state *before* a new message is appended.
  const nearBottomRef = useRef(true);
  const didInitialScroll = useRef(false);
  const prevLastId = useRef<ChatMessage["id"] | null>(null);

  // Pagination bookkeeping: remember scroll metrics so we can restore the
  // viewport after older messages are prepended.
  const loadingOlder = useRef(false);
  const prependAnchor = useRef<{ height: number; top: number } | null>(null);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = "auto") => {
    const el = containerRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior });
    setShowPill(false);
  }, []);

  const handleScroll = () => {
    const el = containerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    nearBottomRef.current = distanceFromBottom <= NEAR_BOTTOM_PX;
    if (nearBottomRef.current) setShowPill(false);

    // Near the top -> pull older history.
    if (el.scrollTop <= TOP_TRIGGER_PX && hasMore && !loadingOlder.current) {
      loadingOlder.current = true;
      prependAnchor.current = { height: el.scrollHeight, top: el.scrollTop };
      loadOlder().finally(() => {
        loadingOlder.current = false;
      });
    }
  };

  // After messages change, decide how to move the viewport.
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el || messages.length === 0) return;

    // First time we have content: jump to the bottom without animation.
    if (!didInitialScroll.current) {
      el.scrollTop = el.scrollHeight;
      didInitialScroll.current = true;
      prevLastId.current = messages[messages.length - 1].id;
      return;
    }

    // A prepend (older history) just happened: keep the user where they were.
    if (prependAnchor.current) {
      const { height, top } = prependAnchor.current;
      el.scrollTop = top + (el.scrollHeight - height);
      prependAnchor.current = null;
      return;
    }

    // Otherwise, if the last message changed, something arrived at the bottom.
    const lastId = messages[messages.length - 1].id;
    if (lastId !== prevLastId.current) {
      prevLastId.current = lastId;
      const lastMsg = messages[messages.length - 1];
      // Always follow our own messages; follow others only if we were at the
      // bottom. Otherwise surface the "new messages" pill.
      if (lastMsg.username === currentUser || nearBottomRef.current) {
        scrollToBottom();
      } else {
        setShowPill(true);
      }
    }
  }, [messages, currentUser, scrollToBottom]);

  // Keep pinned to the bottom across window resizes when already following.
  useEffect(() => {
    const onResize = () => {
      if (nearBottomRef.current) scrollToBottom();
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [scrollToBottom]);

  return (
    <div className="relative flex-1 overflow-hidden">
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className="flex h-full flex-col gap-1 overflow-y-auto bg-gray-100 px-4 py-3"
      >
        {!hasMore && messages.length > 0 && (
          <p className="py-2 text-center text-xs text-gray-400">
            — beginning of the conversation —
          </p>
        )}
        {messages.map((msg, i) => {
          const prev = messages[i - 1];
          const showAuthor = !prev || prev.username !== msg.username;
          return (
            <MessageBubble
              key={msg.id}
              message={msg}
              isOwn={msg.username === currentUser}
              showAuthor={showAuthor}
            />
          );
        })}
        {messages.length === 0 && (
          <div className="flex h-full items-center justify-center text-sm text-gray-400">
            No messages yet — say hello 👋
          </div>
        )}
      </div>

      {showPill && (
        <button
          onClick={() => scrollToBottom("smooth")}
          className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-blue-600 px-4 py-1.5 text-xs font-medium text-white shadow-lg transition hover:bg-blue-700"
        >
          ↓ New messages
        </button>
      )}
    </div>
  );
}
