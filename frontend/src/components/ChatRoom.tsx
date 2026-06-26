import { useChatSocket } from "../hooks/useChatSocket";
import type { ConnectionStatus } from "../lib/types";
import MessageInput from "./MessageInput";
import MessageList from "./MessageList";
import PresenceList from "./PresenceList";
import TypingIndicator from "./TypingIndicator";

interface Props {
  username: string;
  onChangeName: () => void;
}

const STATUS_META: Record<ConnectionStatus, { label: string; dot: string }> = {
  connecting: { label: "Connecting…", dot: "bg-amber-400" },
  open: { label: "Connected", dot: "bg-green-500" },
  reconnecting: { label: "Reconnecting…", dot: "bg-amber-400 animate-pulse" },
  closed: { label: "Disconnected", dot: "bg-red-500" },
};

export default function ChatRoom({ username, onChangeName }: Props) {
  const {
    messages,
    onlineUsers,
    typingUsers,
    status,
    hasMore,
    sendMessage,
    sendTyping,
    loadOlder,
  } = useChatSocket(username);

  const meta = STATUS_META[status];

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-gray-200 bg-white px-4 py-3">
        <div>
          <h1 className="text-base font-semibold text-gray-800">
            SimpleChat
            <span className="ml-2 text-sm font-normal text-gray-400">
              # general
            </span>
          </h1>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-gray-500">
            <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
            {meta.label} · {onlineUsers.length} online
          </div>
        </div>
        <button
          onClick={onChangeName}
          className="text-xs text-gray-500 underline-offset-2 hover:text-gray-700 hover:underline"
          title="Change your name"
        >
          {username}
        </button>
      </header>

      {/* Body: messages + presence sidebar */}
      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          <MessageList
            messages={messages}
            currentUser={username}
            hasMore={hasMore}
            loadOlder={loadOlder}
          />
          <TypingIndicator users={typingUsers} />
          <MessageInput
            onSend={sendMessage}
            onTyping={sendTyping}
            disabled={status === "closed"}
          />
        </div>
        <PresenceList users={onlineUsers} currentUser={username} />
      </div>
    </div>
  );
}
