# SmartNotes

A notes web app in the style of Apple Notes, built with **Node.js, Express, MongoDB and React**.

This branch (`final`) is a fresh start. It currently contains the note editor and the notes REST API. The note list sidebar, user accounts and AI mode come next (see [Roadmap](#roadmap)).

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
| Client | React 19, Vite |
| Editor | TipTap 3 (ProseMirror) |

## Project structure

```
SmartNotes/
├── package.json            # npm workspaces + scripts that run both apps
├── server/                 # REST API
│   ├── .env.example
│   └── src/
│       ├── server.js       # starts the app: DB connection, listen, graceful shutdown
│       ├── app.js          # Express app: middleware, routes, error handling
│       ├── config/         # env validation, MongoDB connection
│       ├── models/         # Mongoose schemas (Note)
│       ├── validators/     # Zod schemas for params, query and body
│       ├── controllers/    # request handlers
│       ├── routes/         # URL → middleware → controller
│       ├── middleware/     # validate, rate limiter, 404, central error handler
│       └── utils/          # logger, ApiError, rich-text helpers
└── client/                 # React app
    └── src/
        ├── App.jsx         # loads the note, new/delete, error banner
        ├── api/            # fetch wrapper for the REST API
        ├── hooks/          # useAutosave
        ├── editor/         # TipTap extensions and formatting commands
        ├── components/     # toolbar, format menu, table/link panels, dialogs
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
| `DELETE` | `/api/notes/:id` | Delete a note | `204` |

`content` is the editor document as JSON (`{ "type": "doc", "content": [...] }`). On every save the server derives `title` (the first line, like Apple Notes) and `plainText` (used for search and previews).

**Errors:** `400` invalid input · `404` note or route not found · `413` body too large · `429` too many requests · `500` unexpected error (details are logged, never sent to the client in production).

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
- [ ] AI mode: describe what you want and the AI writes it into the note in real time
- [ ] Image attachments
- [ ] Docker and cloud deployment
- [ ] Automated API tests and a Postman collection
