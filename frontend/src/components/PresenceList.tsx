import { colorForUser } from "../lib/colors";

interface Props {
  users: string[];
  currentUser: string;
}

export default function PresenceList({ users, currentUser }: Props) {
  return (
    <aside className="hidden w-56 shrink-0 flex-col border-l border-gray-200 bg-gray-50 sm:flex">
      <h2 className="px-4 py-3 text-xs font-semibold uppercase tracking-wide text-gray-500">
        Online — {users.length}
      </h2>
      <ul className="flex-1 overflow-y-auto px-2 pb-2">
        {users.map((user) => (
          <li
            key={user}
            className="flex items-center gap-2 rounded px-2 py-1.5 text-sm text-gray-700"
          >
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: colorForUser(user) }}
            />
            <span className="truncate">
              {user}
              {user === currentUser && (
                <span className="ml-1 text-xs text-gray-400">(you)</span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </aside>
  );
}
