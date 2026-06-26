import { colorForUser } from "../lib/colors";
import type { ChatMessage } from "../lib/types";

interface Props {
  message: ChatMessage;
  isOwn: boolean;
  /** Hide the name/color header when the previous bubble was the same author. */
  showAuthor: boolean;
}

// Timestamps are stored/transmitted as UTC; we render them in IST so every
// viewer sees the same wall-clock time regardless of their machine's timezone.
function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Kolkata",
  });
}

export default function MessageBubble({ message, isOwn, showAuthor }: Props) {
  return (
    <div className={`flex flex-col ${isOwn ? "items-end" : "items-start"}`}>
      {showAuthor && !isOwn && (
        <span
          className="mb-0.5 px-1 text-xs font-semibold"
          style={{ color: colorForUser(message.username) }}
        >
          {message.username}
        </span>
      )}
      <div
        className={`max-w-[75%] whitespace-pre-wrap break-words rounded-2xl px-3 py-2 text-sm shadow-sm ${
          isOwn
            ? "rounded-br-sm bg-blue-600 text-white"
            : "rounded-bl-sm bg-white text-gray-800 ring-1 ring-gray-200"
        } ${message.pending ? "opacity-60" : ""}`}
      >
        {message.text}
      </div>
      <span className="mt-0.5 px-1 text-[10px] text-gray-400">
        {message.pending ? "sending…" : formatTime(message.createdAt)}
      </span>
    </div>
  );
}
