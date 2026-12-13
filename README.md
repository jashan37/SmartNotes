<div align="center">

<img src="client/public/icon-192.png" width="88" alt="SmartNotes logo">

# SmartNotes

**A notes app with an AI that writes, researches and draws alongside you.**

Built with Node.js, Express, MongoDB and React.

[**Live app**](https://smartnotes-5ooq.onrender.com) · [Features](#features) · [Architecture](#architecture) · [Getting started](#getting-started) · [API](#rest-api)

![Node.js](https://img.shields.io/badge/Node.js-22-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248?logo=mongodb&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Gemini](https://img.shields.io/badge/AI-Google%20Gemini-4285F4?logo=google&logoColor=white)

</div>

---

## Overview

SmartNotes is a full-stack notes app in the style of Apple Notes. Each user has their own private notes with a rich-text editor, photos, checklists, tables and diagrams. An AI panel next to the note can write, edit and research for you, and you watch the changes happen live. It works on desktop and phones, and it can be installed to a phone's home screen.

> The live app runs on a free plan. If nobody has visited for a while, the first visit can take up to a minute.

## Features

| Area | What you can do |
| --- | --- |
| **Notes** | Sign up and keep private notes · search · tags & tag filtering · pin · duplicate · date sections (Today, Yesterday, Previous 7 Days…) · autosave while typing · resizable panels · phone layout |
| **Editor** | Title, heading and body styles · bulleted, dashed, numbered lists and checklists · tables · links · Mermaid diagrams · colours, highlights and fonts · photos by choosing, pasting or dragging · find in note (`Cmd/Ctrl+F`) · live word count, reading time & note info |
| **Input** | **Scan Handwriting** turns a photo of handwritten notes into editable text · **Dictation** types what you say |
| **AI assistant** | Writes, rewrites, summarises and formats the note, changing only what you ask · works on selected text · researches Wikipedia and web pages with sources · adds tables, checklists, diagrams and photos · voice input and spoken replies · every request can be undone |
| **Sharing** | **Share a Copy** creates a read-only link to a snapshot of the note, which others can save to their own notes |
| **Export** | Download a note as **PDF**, **Markdown** or **plain text** from the toolbar |
| **Fair use** | Per user: 20 AI requests a day, 200 a month and 50 MB of photos (all configurable), shown in the account menu |

## Architecture

```mermaid
flowchart LR
    subgraph Client["Browser · React 19 + Vite"]
        UI["Screens and components<br/>notes list · toolbar · AI panel"]
        Editor["TipTap editor<br/>(ProseMirror JSON)"]
    end

    subgraph Server["Node.js · Express 5"]
        MW["Middleware<br/>helmet · cors · rate limit<br/>auth (JWT) · Zod validation"]
        Routes["Routes and controllers<br/>auth · notes · shares<br/>uploads · export · AI"]
        Services["Services<br/>usage limits · file storage<br/>PDF and Markdown export"]
        Agent["AI agent loop<br/>tools · prompts"]
    end

    subgraph Data["MongoDB · Atlas"]
        Collections[("users · notes<br/>shares · aiconversations")]
        GridFS[("GridFS<br/>photos")]
    end

    Gemini["Google Gemini API"]
    Wiki["Wikipedia and<br/>web pages"]

    UI --> Editor
    Client -- "REST /api · JSON<br/>httpOnly cookie" --> MW
    Server -- "Server-Sent Events<br/>(live AI edits)" --> Client
    MW --> Routes --> Services
    Routes --> Agent
    Services --> Collections
    Services --> GridFS
    Agent --> Gemini
    Agent --> Wiki
```

In production one Express server serves both the REST API and the built React app, so everything runs as a single service on Render with MongoDB Atlas as the database.

### Request pipeline

Every API request goes through the same chain. Any error, from any step, is caught by one central handler that returns a safe JSON message.

```mermaid
flowchart LR
    A["morgan<br/>log"] --> B["helmet<br/>headers"] --> C["cors"] --> D["json and<br/>cookies"] --> E["rate<br/>limiter"] --> F["requireAuth<br/>JWT"] --> G["validate<br/>Zod"] --> H["controller"] --> I[("MongoDB")]
```

## Tech stack

| Layer | Technology |
| --- | --- |
| Runtime | Node.js 22, ES modules |
| API | Express 5 |
| Database | MongoDB with Mongoose · GridFS for photos |
| Auth | JWT in an httpOnly cookie · bcrypt password hashing |
| Validation and security | Zod · Helmet (CSP) · CORS · express-rate-limit · SSRF protection |
| AI | Google Gemini API (`@google/genai`) |
| Export | pdfkit |
| Logging | Winston and Morgan |
| Client | React 19 · Vite · TipTap 3 (ProseMirror) · Mermaid |
| Deployment | Render and MongoDB Atlas (free plans) · Dockerfile and docker-compose |

## Getting started

**Requirements:** Node.js 20.12 or newer, and MongoDB running locally (or a MongoDB Atlas connection string).

```bash
git clone https://github.com/jashan37/SmartNotes.git
cd SmartNotes
npm install
cp server/.env.example server/.env    # then add GEMINI_API_KEY
npm run dev
```

Open http://localhost:5173 and create an account. The API runs on port 4000 and Vite forwards `/api` to it. Without a Gemini key the app still works; only the AI features are turned off.

**With Docker** (app and MongoDB): put `GEMINI_API_KEY=…` in a `.env` file at the project root, run `docker compose up --build`, and open http://localhost:4000.

<details>
<summary><b>Environment variables</b> (<code>server/.env</code>)</summary>

<br>

| Variable | Default | Description |
| --- | --- | --- |
| `NODE_ENV` | `development` | `development`, `production` or `test` |
| `PORT` | `4000` | Port for the server |
| `MONGODB_URI` | `mongodb://127.0.0.1:27017/smartnotes_final` | MongoDB connection string |
| `JWT_SECRET` | dev-only value | **Required in production** (32+ random characters). Signs sign-in sessions. |
| `SESSION_DAYS` | `14` | How long you stay signed in |
| `GEMINI_API_KEY` | (empty) | Key from aistudio.google.com/apikey. Without it the AI features are off. |
| `AI_MODEL` | `gemini-3.5-flash-lite` | Gemini model. `gemini-3.6-flash` / `gemini-3.8-flash` write better but are slower with smaller free limits. |
| `AI_THINKING` | `low` | `low`, `medium` or `high` |
| `AI_IMAGE_MODEL` | (empty) | Optional image model for AI-generated pictures (needs a paid Gemini plan) |
| `AI_DAILY_LIMIT` | `20` | AI requests per user per day (UTC) |
| `AI_MONTHLY_LIMIT` | `200` | AI requests per user per month |
| `STORAGE_LIMIT_MB` | `50` | Photo storage per user |
| `KEEP_AWAKE` | `false` | `true` on Render: the server visits its own address every 10 minutes so the free plan doesn't put it to sleep |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed browser origins (only needed if the client runs on another origin) |
| `LOG_LEVEL` | `http` | `error`, `warn`, `info`, `http` or `debug` |

</details>

<details>
<summary><b>Deploying for free</b> (Render and MongoDB Atlas)</summary>

<br>

1. **Database: MongoDB Atlas (free M0 cluster).** Create a cluster, add a database user, allow `0.0.0.0/0` under *Network Access* (Render's free plan has no fixed IP), and copy the connection string with a database name before the `?`, e.g. `…mongodb.net/smartnotes?retryWrites=true&w=majority`.
2. **App: Render.** Choose *New → Blueprint* and pick this repository. `render.yaml` sets everything up; paste `MONGODB_URI` and `GEMINI_API_KEY` when asked.
3. Open the `https://….onrender.com` address and create your account.

Render puts free apps to sleep after 15 minutes without visitors. `render.yaml` turns on `KEEP_AWAKE` so the app stays awake, which uses most of the 750 free instance hours a month, so it should be the workspace's only always-on free service. Atlas M0 has 512 MB in total, which is why each user gets 50 MB for photos.

</details>

## REST API

Base URL `/api`. Responses are JSON: `{ "success": true, "data": … }` or `{ "success": false, "error": { "message", "details?" } }`. Signed-in requests use the `sn_session` cookie (browsers) or `Authorization: Bearer <token>` (Postman).

**Auth**

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/auth/register` | `{ name, email, password }` → creates an account and signs in |
| `POST` | `/auth/login` | `{ email, password }` → signs in |
| `POST` | `/auth/logout` | Signs out |
| `GET` | `/auth/me` | The signed-in user, with AI and storage usage |

**Notes**

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/notes?q=&page=&limit=` | Your notes (pinned first, then newest), with search |
| `POST` | `/notes` | Create a note |
| `GET` | `/notes/:id` | One note with its content |
| `PATCH` | `/notes/:id` | `{ content }` and/or `{ pinned }` |
| `DELETE` | `/notes/:id` | Delete a note, with its AI chat, shared link and unused photos |
| `GET` | `/notes/:id/export?format=pdf\|md\|txt` | Download the note as a PDF, Markdown or text file |

**Sharing**

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` / `POST` / `DELETE` | `/notes/:id/share` | Get, create or update, or stop the note's shared copy |
| `GET` | `/shares/:token` | Read a shared copy (public) |
| `POST` | `/shares/:token/copy` | Save a shared copy, with its photos, to your notes |

**Photos and AI**

| Method | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/uploads` | Upload a photo (multipart `image`, max 10 MB) |
| `GET` | `/uploads/:id` | A photo (for its owner, or through a shared copy) |
| `GET` / `DELETE` | `/notes/:id/ai` | The note's AI chat / start a new chat |
| `POST` | `/notes/:id/ai/messages` | `{ prompt, noteHtml }` → runs the AI, streaming progress as Server-Sent Events |
| `POST` | `/ai/ocr` | Read handwriting in a photo (multipart `image`) → `{ html }` |
| `POST` | `/ai/transcribe` | Speech to text (multipart `audio`) → `{ text }` |
| `GET` | `/health` | Server, database and AI status |

Common errors: `400` invalid input · `401` not signed in · `404` not found (also for other users' notes) · `409` conflict · `413` too large or storage full · `422` no text found · `429` too many requests or AI limit reached · `503` AI not configured.

## How it works

**Authentication.** Passwords are hashed with bcrypt (12 rounds). Signing in sets a JWT in an **httpOnly, SameSite=Lax, Secure** cookie, so page scripts can't read it (XSS) and other sites can't use it (CSRF). Unknown emails take as long to check as wrong passwords, so nobody can find out which accounts exist, and sign-in has its own rate limit.

**Privacy.** Every note query includes `owner: req.user._id`, so other users' notes behave as if they don't exist (404). Photos are served only to their owner, or through a shared copy that shows them.

**Usage limits.** AI requests are counted per user per UTC day and month. The check and the count happen in **one atomic MongoDB update**, so parallel requests can't slip past the limit, and a request is given back if the AI fails on our side.

**AI agent.** For each message the server runs an agent loop with Gemini. The note is sent as numbered blocks (`[b1]` title, `[b2]` paragraph, …), and the model edits it through tools that target single blocks (`replace_block`, `insert_blocks`, `delete_blocks`, …) or researches with `web_search`, `read_webpage` and `find_image`. Progress streams to the browser as Server-Sent Events, which applies each change to just the blocks that changed, so the whole request is one undo step. `read_webpage` refuses private and local network addresses (SSRF protection).

**Export.** Files are built on the server from the note's saved JSON, not from the page. `utils/noteExport.js` walks the document tree and writes Markdown or plain text (headings, formatting, links, nested lists, checklists, tables, code and diagrams). `utils/notePdf.js` draws the same blocks with pdfkit, adds the owner's PNG and JPEG photos from GridFS, and streams the PDF into the response. The PDF uses pdfkit's built-in fonts, which only cover Western European characters; Markdown and text keep every character.

For a question-by-question walkthrough of the code, see [`study.md`](study.md).

## Project structure

<details>
<summary>Show the folder layout</summary>

<br>

```
SmartNotes/
├── package.json              # npm workspaces and scripts that run both apps
├── render.yaml               # one-click deployment on Render
├── Dockerfile, docker-compose.yml
├── server/                   # REST API
│   └── src/
│       ├── server.js         # starts the app: DB connection, listen, graceful shutdown
│       ├── app.js            # Express app: middleware, routes, static client, errors
│       ├── config/           # env validation, MongoDB connection
│       ├── models/           # User, Note, Share, AiConversation
│       ├── routes/           # URL → middleware → controller
│       ├── controllers/      # auth, notes, shares, uploads, export, AI, OCR and speech
│       ├── middleware/       # auth, validation, uploads, rate limits, errors
│       ├── services/         # usage limits, GridFS file storage, note files
│       ├── ai/               # Gemini agent loop, tools, prompts, web research
│       └── utils/            # note text, Markdown and PDF export, logging
└── client/                   # React app
    └── src/
        ├── App.jsx, router.js  # pages: landing, sign in, notes, shared copy
        ├── api/                # small fetch clients for the REST API
        ├── auth/               # signed-in user and usage
        ├── screens/            # Landing, Auth, NotesApp, SharedNote
        ├── components/         # sidebar, note view, toolbar, menus, AI panel, dialogs
        ├── editor/             # TipTap extensions and formatting
        ├── hooks/              # autosave, AI chat, speech, media queries
        └── styles/
```

</details>

## Keyboard shortcuts

<details>
<summary>Show the shortcuts</summary>

<br>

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

</details>
