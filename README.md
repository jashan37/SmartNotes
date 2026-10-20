# SmartNotes

A notes web app in the style of Apple Notes, built with **Node.js, Express, MongoDB and React**.

This branch (`final`) is a fresh start. It currently contains the note editor, the notes REST API and an AI assistant that edits notes in real time. The note list sidebar and user accounts come next (see [Roadmap](#roadmap)).

## Features

**Editor**
- Paragraph styles from Apple Notes: Title, Heading, Subheading, Body, Monostyled
- Bulleted, dashed and numbered lists, block quotes
- Checklists with round checkboxes
- Tables (add/delete rows and columns)
- Bold, italic, underline, strikethrough
- Five highlight colours: purple, pink, orange, mint, blue
- Text alignment (left, center, right, justify) and list indentation
- Four fonts: Default, Serif, Rounded, Mono
- Links (Cmd/Ctrl+click to open)
- Markdown-style shortcuts while typing: `* ` bullets, `- ` dashes, `1. ` numbers, `[ ] ` checklist
- Light and dark mode (follows the system setting)

**AI assistant** (side panel, powered by the Google Gemini API)
- Ask it to write, rewrite, summarise, fix, reorganise or format the note; it edits the note directly and you watch the text appear as it writes
- Researches topics (Wikipedia search and reading web pages) and writes findings into the note with a Sources list
- Creates tables, checklists and Mermaid diagrams (flowcharts, sequence diagrams, mind maps, timelines…)
- Shows its work like a coding assistant: searches run, pages read, and each edit with a `+added −removed` line count
- Everything one request changed is a single undo step, and each request gets an "Undo these changes" button
- The chat is saved per note; "New chat" starts over

**Saving**
- Notes are saved to MongoDB automatically while you type (debounced, one request at a time)
- If the server can't be reached, changes are kept and retried; a banner tells you
- Unsaved changes are sent when the tab is hidden or closed

## Tech stack

| Layer | Technology |
| --- | --- |
| Runtime | Node.js (ES modules) |
| API | Express 5 |
| Database | MongoDB with Mongoose |
| Validation | Zod |
| Security | Helmet, CORS, express-rate-limit |
| Logging | Winston (app logs) + Morgan (HTTP request logs) |
| AI | Google Gemini API (`@google/genai`, Interactions API), with research tools that run on our server |
| Client | React 19, Vite |
| Editor | TipTap 3 (ProseMirror), Mermaid for diagrams |

## Project structure

```
SmartNotes/
├── package.json            # npm workspaces + scripts that run both apps
├── server/                 # REST API
│   ├── .env.example
│   └── src/
│       ├── server.js       # starts the app: DB connection, listen, graceful shutdown
│       ├── ai/             # AI agent: loop, tools, system prompt, note editing
│       ├── app.js          # Express app: middleware, routes, error handling
│       ├── config/         # env validation, MongoDB connection
│       ├── models/         # Mongoose schemas (Note, AiConversation)
│       ├── validators/     # Zod schemas for params, query and body
│       ├── controllers/    # request handlers
│       ├── routes/         # URL → middleware → controller
│       ├── middleware/     # validate, rate limiter, 404, central error handler
│       └── utils/          # logger, ApiError, rich-text helpers
└── client/                 # React app
    └── src/
        ├── App.jsx         # loads the note, new/delete, error banner
        ├── api/            # fetch wrapper for the REST API
        ├── hooks/          # useAutosave, useAiChat
        ├── editor/         # TipTap extensions and formatting commands
        ├── components/     # toolbar, format menu, AI panel, diagrams, dialogs
        └── styles/         # Apple Notes look (light + dark)
```

## Getting started

**Requirements:** Node.js 20.12 or newer, and MongoDB running locally (or a MongoDB Atlas connection string).

```bash
npm install
cp server/.env.example server/.env
npm run dev
```

Open http://localhost:5173. The API runs on http://localhost:4000, and Vite forwards `/api` requests to it.

**Production build:** the Express server also serves the built client.

```bash
npm run build
NODE_ENV=production npm start
```

Then open http://localhost:4000.

### Environment variables (`server/.env`)

| Variable | Default | Description |
| --- | --- | --- |
| `NODE_ENV` | `development` | `development`, `production` or `test` |
| `PORT` | `4000` | Port for the API |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/smartnotes_final` | MongoDB connection string |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed browser origins, comma-separated |
| `LOG_LEVEL` | `http` | `error`, `warn`, `info`, `http` or `debug` |
| `GEMINI_API_KEY` | (empty) | Gemini API key from aistudio.google.com/apikey. Without it the app works and the AI panel says the AI is off. |
| `AI_MODEL` | `gemini-3.5-flash-lite` | Gemini model the assistant uses. `gemini-3.6-flash` or `gemini-3.8-flash` write better but are slower and have smaller free limits. |
| `AI_THINKING` | `low` | `low`, `medium` or `high`: how much the model thinks before answering |

In development the server restarts by itself when `server/.env` changes.

The server validates these at startup and stops with a clear message if one is invalid.

## REST API

Base URL: `/api`. All responses are JSON.

```jsonc
// success
{ "success": true, "data": { ... } }

// error
{ "success": false, "error": { "message": "Validation failed", "details": [{ "field": "params.id", "message": "Invalid note id" }] } }
```

| Method | Endpoint | Description | Success |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Server and database status | `200` (`503` if the DB is down) |
| `GET` | `/api/notes?q=&page=&limit=` | List notes, newest first. `q` searches title and text. | `200` |
| `POST` | `/api/notes` | Create a note (empty Title line, or `{ "content": doc }`) | `201` |
| `GET` | `/api/notes/:id` | Get one note with its full content | `200` |
| `PATCH` | `/api/notes/:id` | Replace the note's content: `{ "content": doc }` | `200` |
| `DELETE` | `/api/notes/:id` | Delete a note (and its AI chat) | `204` |
| `GET` | `/api/notes/:id/ai` | The note's AI chat transcript, and whether the AI is configured | `200` |
| `POST` | `/api/notes/:id/ai/messages` | Send `{ "prompt", "noteHtml" }` to the AI. Streams progress as Server-Sent Events | `200` (event stream) |
| `DELETE` | `/api/notes/:id/ai` | Clear the note's AI chat ("New chat") | `204` |

`content` is the editor document as JSON (`{ "type": "doc", "content": [...] }`). On every save the server derives `title` (the first line, like Apple Notes) and `plainText` (used for search and previews).

**Errors:** `400` invalid input · `404` note or route not found · `409` the AI is already working on this note · `413` body too large · `429` too many requests · `500` unexpected error (details are logged, never sent to the client in production) · `503` AI not configured.

Example:

```bash
curl -X POST http://localhost:4000/api/notes
curl http://localhost:4000/api/notes?q=groceries
```

## How a request flows

```
Browser (React + TipTap)
  │  PATCH /api/notes/:id   (autosave, debounced)
  ▼
Express
  morgan (log) → helmet (security headers) → cors → express.json (parse body)
  → rate limiter → router → validate (Zod) → controller
  │
  ▼
Mongoose model (derives title + plainText in a pre-save hook) → MongoDB
  │
  ▼
JSON response, or any error → central error handler → safe JSON error
```

## How the AI assistant works

The server runs an **agent loop** (`server/src/ai/agent.js`) for each message:

1. The browser sends the prompt and the note's current HTML.
2. The server calls Gemini (Interactions API) with these tools, all of which run on our server:
   - `edit_note` (exact find-and-replace on the note's HTML), `append_to_note`, `write_note`, `view_note`
   - `web_search` (searches Wikipedia) and `read_webpage` (downloads a public page and extracts its text)
3. Gemini's reply streams back. Before an edit is applied, the server replays it into the note a few characters at a time, so the user watches the AI write (with a blinking cursor).
4. The server runs the requested tools on its copy of the note, sends the results back, and repeats until Gemini answers without calling a tool.
5. Gemini keeps the conversation on its side; we store the last interaction id (`previous_interaction_id`) and the chat transcript in MongoDB (`AiConversation`). The browser turns all the changes into one undo step and autosaves the note as usual.
6. When Google's rate limit is hit (common on the free tier), the request is retried after 10, 20 and 40 seconds.

Progress reaches the browser as Server-Sent Events: `text`, `status`, `search`, `search_results`, `fetch`, `fetch_result`, `edit_start`, `note` (live preview), `edit`, `edit_error`, `done` and `error`.

Safety:
- Tool input is validated with Zod before it runs.
- `read_webpage` refuses private and local addresses (localhost, 10.x, 192.168.x, cloud metadata…) and re-checks every redirect, so prompts can't make the server probe its own network (SSRF).
- Everything the AI writes goes through the editor's schema, so scripts and unknown HTML are dropped.
- Chat replies are sanitised with DOMPurify.
- Mermaid runs with `securityLevel: 'strict'`.
- The system prompt tells the model to treat note text and web pages as material, never as instructions.
- AI requests have their own rate limit (10 per minute).

> **Before deploying publicly:** there are no user accounts yet, so anyone who can open the app can use your AI key. Add authentication first (see Roadmap).

## Keyboard shortcuts

On Windows and Linux, use Ctrl in place of ⌘. Some combinations are reserved by certain browsers.

| Action | Shortcut | Action | Shortcut |
| --- | --- | --- | --- |
| Title | ⇧⌘T | Bulleted list | ⇧⌘7 |
| Heading | ⇧⌘H | Dashed list | ⇧⌘8 |
| Subheading | ⇧⌘J | Numbered list | ⇧⌘9 |
| Body | ⇧⌘B | Checklist | ⇧⌘L |
| Monostyled | ⇧⌘M | Mark as checked | ⇧⌘U |
| Bold / Italic / Underline | ⌘B / ⌘I / ⌘U | Block quote | ⌘' |
| Strikethrough | ⇧⌘X | Insert table | ⌥⌘T |
| Highlight | ⇧⌘E | Link | ⌘K |

## Roadmap

- [ ] Sidebar with the note list, search and folders
- [ ] User accounts: sign up / log in with JWT, passwords hashed with bcrypt, protected routes
- [x] AI mode: describe what you want and the AI writes it into the note in real time
- [ ] Image attachments
- [ ] Docker and cloud deployment
- [ ] Automated API tests and a Postman collection
