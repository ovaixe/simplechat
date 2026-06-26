import { useState } from "react";

interface Props {
  onSubmit: (username: string) => void;
}

// Entry screen. We don't do accounts — a display name is enough to answer
// "who sent which message", and keeps the app password-free and frictionless.
export default function UsernameGate({ onSubmit }: Props) {
  const [name, setName] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (trimmed) onSubmit(trimmed.slice(0, 32));
  };

  return (
    <div className="flex h-full items-center justify-center bg-gray-100 p-4">
      <form
        onSubmit={submit}
        className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-sm ring-1 ring-gray-200"
      >
        <h1 className="text-xl font-semibold text-gray-800">SimpleChat</h1>
        <p className="mt-1 text-sm text-gray-500">
          Pick a name to join the conversation.
        </p>
        <input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={32}
          placeholder="Your name"
          className="mt-5 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
        <button
          type="submit"
          disabled={name.trim().length === 0}
          className="mt-4 w-full rounded-lg bg-blue-600 py-2 text-sm font-medium text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Join chat
        </button>
      </form>
    </div>
  );
}
