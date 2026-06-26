// REST client for message history. Relative URLs go through the Vite dev proxy
// to the FastAPI backend (see vite.config.ts).

import type { ChatMessage } from "./types";

const PAGE_SIZE = 50;

/**
 * Fetch a page of history, oldest-first.
 * @param before  Return messages with id < before (for scroll-up pagination).
 */
export async function fetchMessages(before?: number): Promise<ChatMessage[]> {
  const params = new URLSearchParams({ limit: String(PAGE_SIZE) });
  if (before !== undefined) params.set("before", String(before));

  const res = await fetch(`/api/messages?${params.toString()}`);
  if (!res.ok) {
    throw new Error(`Failed to load messages: ${res.status}`);
  }
  return (await res.json()) as ChatMessage[];
}

export { PAGE_SIZE };
