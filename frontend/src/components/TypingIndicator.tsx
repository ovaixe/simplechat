interface Props {
  users: string[];
}

function describe(users: string[]): string {
  if (users.length === 1) return `${users[0]} is typing…`;
  if (users.length === 2) return `${users[0]} and ${users[1]} are typing…`;
  return `${users[0]} and ${users.length - 1} others are typing…`;
}

export default function TypingIndicator({ users }: Props) {
  // Reserve the row height even when idle so the message list doesn't jump.
  return (
    <div className="h-5 px-4 text-xs italic text-gray-400">
      {users.length > 0 ? describe(users) : ""}
    </div>
  );
}
