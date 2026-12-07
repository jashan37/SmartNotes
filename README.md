<p align="center"><img src="client/public/icon-192.png" width="96" alt="SmartNotes logo"></p>

# SmartNotes

**Notes with an AI that writes, researches and draws alongside you.** An Apple Notes-style web app built with **Node.js, Express, MongoDB and React**. It works on computers and phones, and you can add it to a phone's home screen.

**Live app: [smartnotes-5ooq.onrender.com](https://smartnotes-5ooq.onrender.com)** (free hosting: after 15 minutes without visitors, the first visit takes about a minute to wake the server)

## Features

**Notes, the Apple Notes way**
- A landing page for new visitors, then sign up and sign in; each person sees only their own notes
- Notes list with search, pinned notes and Apple-style date sections (Today, Yesterday, Previous 7 Days…)
- Panels you can resize by dragging (notes list and AI panel); the app remembers the widths
- On phones: list → note → AI, one screen at a time, with a back button
- Autosave while you type; empty notes disappear when you leave them

**Editor**
- Title, Heading, Subheading, Body and Monostyled styles; bulleted, dashed and numbered lists; block quotes
- Checklists with round checkboxes, tables, links, Mermaid diagrams
- Bold, italic, underline, strikethrough, five highlight colours, six text colours, four fonts, alignment and indentation
- Photos: choose, paste or drag them in
- **Scan Handwriting:** turns a photo of handwritten notes into editable text, keeping headings, lists and checkboxes
- **Dictation:** speak and the words are typed in (live in Chrome, Edge and Safari; other browsers record and transcribe with Gemini)

**AI assistant** (side panel, Google Gemini)
- Writes, rewrites, summarises, fixes and formats the note; it changes only the parts you ask about, you watch it write, and every request can be undone
- Select some text first and say "fix this" or "make this shorter": it works on just that
- Researches (Wikipedia search and reading web pages) and adds sources
- Adds tables, checklists, diagrams and Wikipedia photos, with a light touch of colour
- Voice: speak your request; the reply is read aloud

**Sharing**
- **Share a Copy:** creates a link to a read-only snapshot of a note. Anyone with the link can read it and, once signed in, save their own copy (photos included). Update the copy or stop sharing at any time.
- **Export:** download a note as a **PDF**, **Markdown** (`.md`) or **plain text** (`.txt`) file from the download button in the toolbar. The file is named after the note's title.

**Fair use limits** (per user, configurable)
- AI requests: **20 per day** and **200 per month** (each AI message, handwriting scan or Gemini transcription counts as one)
- Photo storage: **50 MB**
- Usage is shown in the account menu; the AI panel shows how many requests are left today

## Tech stack

| Layer | Technology |
| --- | --- |
| Runtime | Node.js 22 (ES modules) |
| API | Express 5 |
| Database | MongoDB with Mongoose; photos in GridFS |
| Auth | JWT in an httpOnly cookie, bcrypt password hashing |
| Validation | Zod |
| Security | Helmet (CSP), CORS, express-rate-limit, SSRF protection for web reading |
| Logging | Winston + Morgan |
| AI | Google Gemini API (`@google/genai`, Interactions API) |
| Client | React 19, Vite, TipTap 3 (ProseMirror), Mermaid |
| Deployment | Render (free web service) + MongoDB Atlas (free cluster); Dockerfile and docker-compose included |

## Project structure

```
SmartNotes/
├── package.json             # npm workspaces + scripts that run both apps
├── render.yaml              # one-click deployment on Render
├── Dockerfile, docker-compose.yml
├── server/                  # REST API
│   └── src/
│       ├── server.js        # starts the app: DB connection, listen, graceful shutdown
│       ├── app.js           # Express app: middleware, routes, static client, errors
│       ├── config/          # env validation, MongoDB connection
│       ├── models/          # User, Note, Share, AiConversation
│       ├── controllers/     # auth, notes, shares, uploads, AI chat, OCR/speech
│       ├── routes/          # URL → middleware → controller
│       ├── middleware/      # auth, validate, upload, rate limiters, errors
│       ├── services/        # usage limits, file storage (GridFS), note files
│       ├── ai/              # Gemini agent loop, tools, prompts, web research
│       └── utils/
└── client/                  # React app
    └── src/
        ├── App.jsx, router.js       # pages: landing, sign in, notes, shared copy
        ├── auth/                    # who is signed in + usage
        ├── screens/                 # LandingScreen, AuthScreen, NotesApp, SharedNoteScreen
        ├── components/              # sidebar, note view, toolbar, AI panel, dialogs
        ├── editor/                  # TipTap extensions and formatting
        ├── hooks/                   # autosave, AI chat, speech, media queries
        └── styles/
```

## Run it locally

**Requirements:** Node.js 20.12+ and MongoDB running locally (or a MongoDB Atlas connection string).

```bash
npm install
cp server/.env.example server/.env    # then add GEMINI_API_KEY
npm run dev
```

Open http://localhost:5173 and create an account. The API runs on port 4000; Vite forwards `/api` to it. The dev server restarts by itself when `server/.env` changes.

**With Docker** (app + MongoDB): put `GEMINI_API_KEY=…` in a `.env` file at the project root, then run `docker compose up --build` and open http://localhost:4000.

### Environment variables (`server/.env`)

| Variable | Default | Description |
| --- | --- | --- |
| `NODE_ENV` | `development` | `development`, `production` or `test` |
| `PORT` | `4000` | Port for the server |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/smartnotes_final` | MongoDB connection string |
| `JWT_SECRET` | dev-only value | **Required in production** (32+ random characters). Signs sign-in sessions. |
| `SESSION_DAYS` | `14` | How long you stay signed in |
| `GEMINI_API_KEY` | (empty) | Gemini key from aistudio.google.com/apikey. Without it the AI features are off. |
| `AI_MODEL` | `gemini-3.5-flash-lite` | Gemini model. `gemini-3.6-flash` / `gemini-3.8-flash` write better but are slower with smaller free limits. |
| `AI_THINKING` | `low` | `low`, `medium` or `high` |
| `AI_IMAGE_MODEL` | (empty) | Optional image model for AI-generated pictures (needs a paid Gemini plan) |
| `AI_DAILY_LIMIT` | `20` | AI requests per user per day (UTC) |
| `AI_MONTHLY_LIMIT` | `200` | AI requests per user per month |
| `STORAGE_LIMIT_MB` | `50` | Photo storage per user |
| `KEEP_AWAKE` | `false` | `true` on Render: the server visits its own address (`RENDER_EXTERNAL_URL`, set by Render) every 10 minutes so the free plan never puts it to sleep |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed browser origins (only needed if the client runs on another origin) |
| `LOG_LEVEL` | `http` | `error`, `warn`, `info`, `http` or `debug` |

## Deploy for free (Render + MongoDB Atlas)

1. **Database: MongoDB Atlas (free M0 cluster).** Create a free cluster, then:
   - add a database user (username and password);
   - under *Network Access*, allow `0.0.0.0/0`, because Render's free plan has no fixed IP;
   - copy the connection string (*Connect → Drivers*), put your password in it, and add a database name before the `?`, e.g. `…mongodb.net/smartnotes?retryWrites=true&w=majority`.
2. **App: Render.** Sign in with GitHub, choose *New → Blueprint*, and pick this repository. `render.yaml` sets up everything; paste `MONGODB_URI` and `GEMINI_API_KEY` when asked. Render builds the client, starts the server, and gives you an `https://….onrender.com` address.
3. Open the address, create your account, and share it.

Free plan notes: Render puts a free app to sleep after 15 minutes without visitors, and the next visit takes about a minute. `render.yaml` turns on `KEEP_AWAKE`, so the app visits itself every 10 minutes and never sleeps. That uses 720–744 of the 750 free instance hours each workspace gets a month, so it should be the workspace's only always-on free web service. Atlas M0 has 512 MB in total, which is why each user has a 50 MB photo limit.

## REST API

Base URL `/api`. JSON responses: `{ "success": true, "data": … }` or `{ "success": false, "error": { "message", "details?" } }`.
Signed-in requests use the `sn_session` cookie (browsers) or `Authorization: Bearer <token>` (Postman).

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Server, database and AI status |
| `POST` | `/api/auth/register` | `{ name, email, password }` → creates an account and signs in |
| `POST` | `/api/auth/login` | `{ email, password }` → signs in |
| `POST` | `/api/auth/logout` | Signs out |
| `GET` | `/api/auth/me` | The signed-in user, AI usage and storage usage |
| `GET` | `/api/notes?q=&page=&limit=` | Your notes (pinned first, then newest), with search |
| `POST` | `/api/notes` | Create a note |
| `GET` | `/api/notes/:id` | One note with its content |
| `PATCH` | `/api/notes/:id` | `{ content }` and/or `{ pinned }` |
| `DELETE` | `/api/notes/:id` | Delete a note (with its AI chat, shared link and unused photos) |
| `GET` / `POST` / `DELETE` | `/api/notes/:id/share` | Get, create/update, or stop the note's shared copy |
| `GET` | `/api/notes/:id/export?format=pdf\|md\|txt` | Download the note as a PDF, Markdown or text file |
| `GET` | `/api/shares/:token` | Read a shared copy (public) |
| `POST` | `/api/shares/:token/copy` | Save a shared copy (with its photos) to your notes |
| `POST` | `/api/uploads` | Upload a photo (multipart `image`, max 10 MB, counts against storage) |
| `GET` | `/api/uploads/:id` | A photo (visible to its owner, or through a shared copy) |
| `GET` / `DELETE` | `/api/notes/:id/ai` | The note's AI chat / start a new chat |
| `POST` | `/api/notes/:id/ai/messages` | `{ prompt, noteHtml }` → runs the AI; progress as Server-Sent Events |
| `POST` | `/api/ai/ocr` | Read handwriting in a photo (multipart `image`) → `{ html }` |
| `POST` | `/api/ai/transcribe` | Speech to text (multipart `audio`) → `{ text }` |

Common errors: `400` invalid input · `401` not signed in · `404` not found (also for other users' notes) · `409` conflict · `413` too large / storage full · `422` no text found · `429` too many requests or AI limit (`details.code = "AI_LIMIT"`) · `503` AI not configured.

## How it works

**Request flow.** `morgan` (log) → `helmet` (security headers) → `cors` → `express.json` → `cookieParser` → rate limiter → router → `requireAuth` → `validate` (Zod) → controller → Mongoose → MongoDB. Any error goes to one central error handler that returns a safe JSON message.

**Sign-in.** Passwords are hashed with bcrypt (12 rounds). Signing in sets a JWT in an **httpOnly, SameSite=Lax, Secure** cookie: page scripts can't read it (XSS can't steal it) and other sites can't use it (CSRF). Unknown emails take as long to check as wrong passwords, so attackers can't find out which accounts exist. Sign-in has its own rate limit.

**Privacy.** Every note query includes `owner: req.user._id`, so other users' notes behave as if they don't exist (404). Photos are only served to their owner or through a shared copy that shows them.

**Export.** The server builds the file from the note's saved JSON (the TipTap document), not from the page. `utils/noteExport.js` walks the document tree and writes Markdown or plain text: headings, bold/italic/strikethrough, links, bulleted, numbered and nested lists, checklists (`- [x]`), quotes, tables, code and diagrams (as `mermaid` code blocks). `utils/notePdf.js` draws the same blocks with **pdfkit** and streams the PDF straight into the response. PNG and JPEG photos are read from GridFS (only the note owner's own files); other images become a short label. The `Content-Disposition` header names the download after the note's title. Before downloading, the browser saves any unsaved edits so the file matches the screen. pdfkit's built-in fonts only cover Western European characters, so other scripts and emoji don't show in the PDF (Markdown and text keep them).

**Limits.** AI use is counted per user per UTC day and month. Checking and counting happen in **one atomic MongoDB update** (an update pipeline with a condition), so parallel requests can't slip past the limit. If the AI fails on our side, the request is given back. Storage is the total size of a user's files in GridFS. Deleting a note deletes photos nothing else uses.

**AI agent.** For each message the server runs an agent loop with Gemini. The note is sent to the model as numbered blocks (`[b1]` title, `[b2]` paragraph, …), together with any text the user selected. The model edits with tools that target blocks: `replace_block`, `insert_blocks`, `delete_blocks`, `edit_note` (find-and-replace inside a block), `append_to_note` and `write_note`, which may only replace a note that already has content when the user asked for a full rewrite. It also has research tools (`web_search`, `read_webpage`, `find_image`). The server runs the tools on its copy of the note and streams progress with Server-Sent Events. The browser applies each change to the changed blocks only, so photos and diagrams elsewhere are left alone, and the whole request becomes one undo step. When an edit finishes the request, its `reply` argument ends the turn right away; the follow-up call to Gemini happens in the background. `read_webpage` refuses private and local network addresses (SSRF protection), and all tool input is validated with Zod.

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
