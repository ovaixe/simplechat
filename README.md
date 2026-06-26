# SimpleChat

A lightweight, real-time chat experience. Open the page, pick a name, and chat
with everyone else in a shared room — messages appear instantly, no refresh.

Built as a take-home: the goal was a small, clean, intentional product, not a
Slack clone. The notes below explain *why* each decision was made, since that
matters more than feature count.

---

## Quick start (Docker)

The fastest way to run everything:

```bash
docker compose up --build
```

Then open **http://localhost:8080** (open a second window with a different name
to see it live). nginx serves the built frontend and proxies `/api` + `/ws` to
the backend container; message history persists in a named volume across
restarts. Stop with `docker compose down` (add `-v` to also wipe history).

## Quick start (local dev)

You need **two terminals** (backend + frontend).

### 1. Backend (FastAPI)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload      # serves on http://localhost:8000
```

Sanity check: `curl http://localhost:8000/api/messages` → `[]`.

### 2. Frontend (React + Vite)

```bash
cd frontend
npm install
npm run dev                        # serves on http://localhost:5173
```

Open **http://localhost:5173**. To see it live, open a second window
(or an incognito window) and join with a different name.

> The Vite dev server proxies `/api` and `/ws` to the backend on port 8000,
> so the frontend uses same-origin relative URLs and there's no CORS to wire up
> in app code.

---

## What it does

- **Send messages** and **see others' messages appear live** over a WebSocket.
- **Clear identity** — pick a display name on entry; each name gets a stable,
  deterministic color so you can tell at a glance who said what.
- **Persistent history** — messages are stored in SQLite and reload on refresh.
- **Typing indicators** — see "Alice is typing…" as others type.
- **Online presence** — a live list of who's currently connected.
- **Smart scrolling** — auto-follows new messages when you're at the bottom,
  shows a "↓ New messages" pill when you've scrolled up, and lazy-loads older
  history when you scroll to the top.
- **Resilient connection** — auto-reconnects with backoff and backfills any
  messages missed while offline; optimistic send shows your message instantly.

---

## Key decisions & trade-offs

**One shared room, not multiple channels.**
The assignment's core is the real-time loop. Rooms would add routing,
membership, and per-room socket management without making that loop any better.
Single room keeps the surface small and the experience obvious — *Simplicity*.

**Display name, not accounts.**
A name (kept in `localStorage`) is enough to answer "who sent which message"
without dragging in passwords, sessions, and the security surface that comes
with auth. It's the right amount of identity for this product.

**Messages persist (SQLite + SQLAlchemy).**
A chat that forgets everything on refresh doesn't feel real. SQLite is
right-sized for a demo and needs no external service. SQLAlchemy abstracts the
backend, so moving to Postgres is a one-line `DATABASE_URL` change — no code
edits. No migration tool on purpose: tables are created on startup.

**REST for history, WebSocket for live.**
History comes from a paginated REST endpoint (the database is the source of
truth); the socket carries only *live* events (new message / typing / presence).
This separation keeps each path simple, makes reconnects cheap (just re-fetch
the latest page to backfill), and gives natural cursor pagination for scroll-up.

**Reliability got real attention.**
"Does it work smoothly?" is an explicit grading axis, and the moments a chat
app feels broken are dropped connections and laggy sends. So: auto-reconnect
with exponential backoff, history backfill + dedup-by-id on reconnect (no
duplicates), and optimistic send (your message shows immediately, then
reconciles with the server echo).

---

## Architecture

```
Browser (React)
  │  GET /api/messages?before=&limit=   ── history (initial load + scroll-up)
  │
  └─ WebSocket /ws?username=Alice       ── live events
                                            { type: "message"  | "typing" | "presence" }
        FastAPI ── ConnectionManager (broadcast + per-user presence)
                └─ SQLAlchemy ── SQLite (messages table)
```

### Backend (`backend/app/`)
| File | Responsibility |
|------|----------------|
| `main.py` | FastAPI app, CORS, `GET /api/messages`, the `/ws` endpoint |
| `connection_manager.py` | Tracks sockets; presence counted per-username (multi-tab safe); resilient broadcast |
| `models.py` | `Message(id, username, text, created_at)` — `id` doubles as the pagination cursor |
| `database.py` | SQLAlchemy engine/session + `get_db` dependency |
| `schemas.py` | REST response model + websocket payload builders (one source of truth for the wire format) |
| `config.py` | Settings (`DATABASE_URL`, CORS origins, limits) |

### Frontend (`frontend/src/`)
| File | Responsibility |
|------|----------------|
| `hooks/useChatSocket.ts` | The core: connect, reconnect/backoff, backfill, dedup, optimistic send, typing/presence state |
| `components/ChatRoom.tsx` | Layout: header (status + online count) · messages · typing · input · presence |
| `components/MessageList.tsx` | Auto-scroll, "new messages" pill, scroll-up pagination with position preservation |
| `components/MessageInput.tsx` | Enter-to-send, debounced typing events |
| `components/{MessageBubble,PresenceList,TypingIndicator,UsernameGate}.tsx` | Presentational pieces |
| `lib/{api,colors,types}.ts` | REST client · deterministic name→color · shared types |

---

## Configuration

Copy `backend/.env.example` to `backend/.env` to override defaults:

- `DATABASE_URL` — defaults to `sqlite:///./chat.db`. Point at Postgres to switch.
- `CORS_ORIGINS` — JSON list of allowed frontend origins.

---

## Deliberately out of scope

Auth/passwords, multiple rooms, message edit/delete/reactions, file uploads,
read receipts, end-to-end encryption, and production deployment config. Each was
a conscious deferral to keep the build focused on a clean, reliable core. The
architecture leaves room for them (e.g. adding a `room_id` column and a `/ws`
room param), but none were needed to demonstrate the experience.
