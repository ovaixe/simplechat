import { useState } from "react";
import ChatRoom from "./components/ChatRoom";
import UsernameGate from "./components/UsernameGate";

const STORAGE_KEY = "simplechat.username";

export default function App() {
  // Remember the chosen name across refreshes so returning users skip the gate.
  const [username, setUsername] = useState<string>(
    () => localStorage.getItem(STORAGE_KEY) ?? ""
  );

  const handleJoin = (name: string) => {
    localStorage.setItem(STORAGE_KEY, name);
    setUsername(name);
  };

  const handleChangeName = () => {
    localStorage.removeItem(STORAGE_KEY);
    setUsername("");
  };

  if (!username) {
    return <UsernameGate onSubmit={handleJoin} />;
  }

  // `key` remounts the room (and its socket) cleanly when the identity changes.
  return (
    <ChatRoom key={username} username={username} onChangeName={handleChangeName} />
  );
}
