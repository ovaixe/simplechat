// Deterministic per-username color so the same name always looks the same,
// across users and sessions, without storing anything. We hash the name to a
// hue and use fixed saturation/lightness for legible, consistent pastels.

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i++) {
    hash = (hash << 5) - hash + value.charCodeAt(i);
    hash |= 0; // force 32-bit
  }
  return Math.abs(hash);
}

export function colorForUser(username: string): string {
  const hue = hashString(username) % 360;
  return `hsl(${hue}, 65%, 45%)`;
}
