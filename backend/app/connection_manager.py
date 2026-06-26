"""Tracks live websocket connections and broadcasts events to them.

Presence is counted per-username rather than per-socket: opening the app in two
tabs shouldn't show you twice, and closing one tab shouldn't mark you offline.
We therefore keep a username -> open-socket-count map and only consider a user
gone when their last socket closes.
"""

import asyncio
from collections import defaultdict

from fastapi import WebSocket


class ConnectionManager:
    def __init__(self) -> None:
        # Every live socket, used for broadcasting.
        self._connections: list[WebSocket] = []
        # username -> number of currently open sockets for that name.
        self._user_counts: dict[str, int] = defaultdict(int)
        self._lock = asyncio.Lock()

    async def connect(self, websocket: WebSocket, username: str) -> None:
        await websocket.accept()
        async with self._lock:
            self._connections.append(websocket)
            self._user_counts[username] += 1

    async def disconnect(self, websocket: WebSocket, username: str) -> None:
        async with self._lock:
            if websocket in self._connections:
                self._connections.remove(websocket)
            if self._user_counts.get(username):
                self._user_counts[username] -= 1
                if self._user_counts[username] <= 0:
                    del self._user_counts[username]

    def online_users(self) -> list[str]:
        return sorted(self._user_counts.keys())

    async def broadcast(self, payload: dict, exclude: WebSocket | None = None) -> None:
        """Send ``payload`` as JSON to every connection (optionally skipping one).

        Sends are wrapped so a single dead socket can't break the fan-out; any
        socket that errors is dropped from the pool.
        """
        # Snapshot under the lock; send outside it to avoid holding during I/O.
        async with self._lock:
            targets = [c for c in self._connections if c is not exclude]

        dead: list[WebSocket] = []
        for connection in targets:
            try:
                await connection.send_json(payload)
            except Exception:
                dead.append(connection)

        if dead:
            async with self._lock:
                for connection in dead:
                    if connection in self._connections:
                        self._connections.remove(connection)


manager = ConnectionManager()
