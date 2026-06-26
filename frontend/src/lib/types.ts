// Shared types for messages and the websocket protocol.

export interface ChatMessage {
  /** Server-assigned id. Optimistic (not-yet-acked) messages use a temp id. */
  id: number | string;
  username: string;
  text: string;
  createdAt: string; // ISO-8601
  /** True while an optimistic message is awaiting its server echo. */
  pending?: boolean;
}

/** Connection lifecycle, surfaced in the header. */
export type ConnectionStatus = "connecting" | "open" | "reconnecting" | "closed";

// ---- Server -> client websocket events ----

export interface MessageEvent {
  type: "message";
  id: number;
  username: string;
  text: string;
  createdAt: string;
}

export interface TypingEvent {
  type: "typing";
  username: string;
  isTyping: boolean;
}

export interface PresenceEvent {
  type: "presence";
  users: string[];
}

export type ServerEvent = MessageEvent | TypingEvent | PresenceEvent;
