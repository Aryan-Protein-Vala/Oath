import type { Message } from "./types";

// Realtime inserts, send acknowledgements and history reads can overlap.
// Treat each as a partial snapshot and retain resolved sender information.
export function mergeMessages(current: Message[], incoming: Message[]): Message[] {
  const rows = new Map(current.map(m => [m.id, m]));
  for (const message of incoming) {
    const previous = rows.get(message.id);
    rows.set(message.id, { ...message, sender: message.sender ?? previous?.sender });
  }
  return Array.from(rows.values()).sort((a,b) => {
    if (a.message_seq != null && b.message_seq != null) return a.message_seq - b.message_seq;
    // Browser-only demo messages have no database sequence. Stable sort
    // retains their insertion order for equal timestamps.
    return Date.parse(a.created_at) - Date.parse(b.created_at);
  });
}
