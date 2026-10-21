# SmartNotes: The Complete Study Guide

A textbook for this project. It explains **every JavaScript, Node.js, Express, MongoDB, security, React and deployment concept the app uses**, always with the real code from this repository, and ends with revision notes and viva questions.

How to use it:

1. Read **Part 1** first: it gives you the map of the whole system.
2. Read the parts you need. Each chapter starts with the idea, then shows where SmartNotes uses it.
3. Before an exam or viva, read **Part 11 (Revision)**: the one-page summary, the key numbers and the questions with answers.

File paths like `server/src/app.js` are relative to the project folder. Code blocks are copied from the project (sometimes shortened with `…`).

---

## Contents

**Part 1. The big picture**
1. What SmartNotes does
2. Architecture and tech stack
3. The folder map
4. The life of a request

**Part 2. JavaScript, the language**
5. Values, variables and types
6. Functions and closures
7. Objects and arrays
8. Modern operators
9. Classes and custom errors
10. Modules
11. Asynchronous JavaScript
12. Built-in objects the app relies on

**Part 3. Node.js and npm**
13. The Node.js runtime
14. npm, packages and workspaces

**Part 4. The server: Express**
15. Express fundamentals
16. The SmartNotes middleware pipeline
17. Validation with Zod
18. Errors and logging
19. Configuration
20. REST API design

**Part 5. The database: MongoDB and Mongoose**
21. MongoDB concepts
22. Mongoose schemas and models
23. Queries
24. Aggregation
25. Atomic update pipelines (the AI allowance)
26. GridFS: storing files
27. Privacy by owner scoping

**Part 6. Authentication and security**
28. Passwords and bcrypt
29. Sessions with JWT and cookies
30. Protecting routes
31. The security checklist

**Part 7. Features end to end**
32. Notes and autosave
33. Share a copy
34. Photos and uploads
35. Usage limits

**Part 8. The AI assistant**
36. Gemini and function calling
37. The agent loop
38. Tools and validating model output
39. Block editing and the LCS algorithm
40. Live preview
41. Server-Sent Events
42. Making the AI faster and fair
43. Research, OCR, speech and pictures
44. Prompt design

**Part 9. The client: React and the editor**
45. React fundamentals
46. Hooks
47. Context and the custom router
48. Talking to the server
49. TipTap and ProseMirror
50. Browser APIs
51. CSS techniques

**Part 10. Build, performance and deployment**
52. Vite
53. Performance decisions
54. Docker
55. Render and MongoDB Atlas
56. Testing the API

**Part 11. Revision**
57. One-page summary
58. Key numbers
59. Viva questions and answers
60. Self-test
61. Glossary

---

# Part 1. The big picture

## 1. What SmartNotes does

SmartNotes is an Apple Notes-style web app with an AI assistant built in.

| Area | What a user can do |
| --- | --- |
| Accounts | Sign up, sign in, sign out. Each user sees only their own notes. |
| Notes | A list with search, pinned notes and date sections; a rich editor (titles, headings, lists, checklists, tables, highlights, colours, fonts, photos, diagrams); autosave. |
| AI assistant | A side panel. The AI edits the note directly: writes, rewrites, fixes, researches (Wikipedia and web pages), draws Mermaid diagrams, adds photos. You can select text and say "fix this". Everything it does is one undo step. |
| Media | Scan handwriting (photo to text), dictation, talking to the AI with voice and hearing replies. |
| Sharing | "Share a copy": a read-only link to a snapshot that others can save into their own notes. |
| Fair use | 20 AI requests a day and 200 a month per user; 50 MB of photo storage per user. |
| Everywhere | Works on phones; can be added to the home screen (PWA). |

## 2. Architecture and tech stack

```
            Browser (React app)                          Server (Node.js)                       Services
 ┌─────────────────────────────────┐   HTTPS/JSON   ┌──────────────────────────────┐
 │ React 19 + TipTap editor         │ ─────────────▶ │ Express 5 REST API (/api)     │ ──▶ MongoDB Atlas
 │ AuthContext, custom router       │ ◀───────────── │  middleware → routes →        │      (users, notes, shares,
 │ fetch() wrapper, autosave        │   cookies       │  controllers → services →     │       AI chats, GridFS files)
 │ SSE reader for AI progress       │ ◀── SSE ─────── │  Mongoose models              │
 └─────────────────────────────────┘                 │ AI agent (Gemini tools loop)  │ ──▶ Google Gemini API
                                                     │ Research tools                │ ──▶ Wikipedia / web pages
                                                     └──────────────────────────────┘
```

In production one Node.js process does everything: it serves the built React files **and** the `/api` routes. It is deployed on **Render** (Singapore), with the database on **MongoDB Atlas** (Mumbai).

| Layer | Technology | Why it was chosen |
| --- | --- | --- |
| Language | JavaScript (ES2024+, ES modules) | One language for server and browser |
| Runtime | Node.js 22 | Fast, non-blocking I/O, huge ecosystem |
| Web framework | Express 5 | Minimal and well known; v5 forwards async errors automatically |
| Database | MongoDB + Mongoose 9 | Notes are JSON documents (the editor's output), a natural fit |
| Files | MongoDB GridFS | Photos stored and backed up with the notes |
| Validation | Zod 4 | Declarative schemas, clear error messages |
| Auth | JWT in an httpOnly cookie, bcrypt | Stateless sessions, safe password storage |
| Security | Helmet, CORS, express-rate-limit | Standard hardening |
| Logging | Winston + Morgan | Levels, JSON logs in production, HTTP request logs |
| AI | Google Gemini (`@google/genai`, Interactions API) | Function calling, streaming |
| Client | React 19, Vite, TipTap 3 (ProseMirror), Mermaid | Fast dev server, a real rich-text engine |
| Deployment | Render (free) + MongoDB Atlas (M0), Docker | Free cloud hosting; Docker for portability |

## 3. The folder map

```
SmartNotes/
├── package.json              npm workspaces: "server" and "client"; dev/build/start scripts
├── render.yaml               Render Blueprint (one-click deploy)
├── Dockerfile                multi-stage image: build client, run server
├── docker-compose.yml        app + MongoDB on your own computer
├── server/
│   ├── package.json          "type": "module", server dependencies
│   └── src/
│       ├── server.js         starts everything: DB, listen, graceful shutdown, keep-awake
│       ├── app.js            the Express app: middleware, routes, static files, errors
│       ├── config/           env.js (validated settings), db.js (MongoDB connection)
│       ├── models/           User, Note, Share, AiConversation (Mongoose)
│       ├── routes/           URL → middleware → controller
│       ├── controllers/      request handlers (auth, notes, shares, uploads, ai, media)
│       ├── middleware/       auth, validate, upload, rate limiters, notFound, errorHandler
│       ├── services/         usage limits, GridFS storage, note files, keep-awake
│       ├── validators/       Zod schemas for request bodies, params and queries
│       ├── ai/               Gemini client, agent loop, tools, prompt, note document, web tools
│       └── utils/            ApiError, logger, session (JWT/cookies), text helpers, file types
└── client/
    ├── index.html            the single HTML page (PWA meta tags)
    ├── vite.config.js        dev server + /api proxy
    ├── public/               icons, manifest
    └── src/
        ├── main.jsx          entry: prefetch, providers, render
        ├── App.jsx           chooses the screen for the address and sign-in state
        ├── router.js         tiny router on the History API
        ├── auth/             AuthContext (who is signed in + usage)
        ├── api/              fetch wrappers: notes, ai (SSE), media, prefetch
        ├── screens/          LandingScreen, AuthScreen, NotesApp, SharedNoteScreen
        ├── components/       Sidebar, NoteView, Toolbar, AiPanel, dialogs, ResizeHandle…
        ├── editor/           TipTap extensions, applyHtml (block diff), Mermaid loader
        ├── hooks/            useAutosave, useAiChat, useSpeechInput, useMediaQuery…
        └── styles/           CSS files
```

The server follows a **layered architecture**:

```
routes  →  middleware (auth, validate)  →  controllers  →  services  →  models  →  MongoDB
```

Each layer has one job. Routes only connect URLs to functions; controllers read the request and send the response; services hold reusable business logic (limits, file storage); models describe the data.

## 4. The life of a request

### Example A: opening a note

1. You visit `/notes/6ad7…`. The server sends `index.html` (the same page for every app address: a **single-page app**).
2. The browser loads `/assets/index-….js`. It is cached for a year because its name contains a content hash.
3. `main.jsx` runs `prefetchNotes()`: if you were signed in last time, it immediately requests the note list and this note.
4. At the same time `AuthProvider` calls `GET /api/auth/me`.
5. On the server the request passes through: `morgan` (log) → `helmet` (security headers) → `cors` → `express.json` → `cookieParser` → `apiLimiter` → router → `requireAuth` (reads the JWT cookie, loads the user) → `validate` (checks the id) → controller → Mongoose → MongoDB.
6. The controller answers `{ "success": true, "data": … }`. Any error anywhere goes to `errorHandler`, which answers `{ "success": false, "error": { "message" } }`.
7. React renders the sidebar and the editor with the note.

### Example B: asking the AI "fix this"

1. The browser sends `POST /api/notes/:id/ai/messages` with the prompt, the note's HTML and your selection.
2. The server checks you own the note, takes one request from your AI allowance (an atomic database update), then switches the response to **Server-Sent Events**.
3. The **agent loop** calls Gemini with the note as numbered blocks and a list of tools. Gemini answers "call `replace_block` on `b2` with this HTML, reply: Fixed the typo".
4. The server applies the edit to its copy of the note and streams `note` events (the edit being "typed") and an `edit` event.
5. Because the edit came with a reply, the turn ends at once; Gemini's bookkeeping call finishes in the background.
6. The browser applies only the changed blocks to the editor and turns the whole AI change into one undo step; autosave stores it.

---

# Part 2. JavaScript, the language

## 5. Values, variables and types

JavaScript has **primitive** values (`string`, `number`, `bigint`, `boolean`, `undefined`, `null`, `symbol`) and **objects** (including arrays and functions). Primitives are copied by value; objects are shared by reference.

```js
const a = { n: 1 };
const b = a;      // b points to the same object
b.n = 2;          // a.n is now 2 as well
```

### `const` and `let`

- `const` creates a binding that can't be reassigned. The object it points to can still change.
- `let` can be reassigned. Both are **block-scoped** (they exist only inside the `{ }` where they are declared).
- `var` (function-scoped, hoisted) is never used in this project.

SmartNotes uses `const` by default and `let` only when a value changes, for example the loop state in the agent:

```js
let input = userMessage(prompt, doc, selection);
let previousId = state.lastInteractionId ?? null;
```

### Equality and truthiness

- Always use `===` (strict equality: no type conversion). `'1' == 1` is `true`, `'1' === 1` is `false`.
- **Falsy** values: `false`, `0`, `''`, `null`, `undefined`, `NaN`. Everything else is truthy.
- `Boolean(x)` or `!!x` converts to a boolean: `isOwner: Boolean(req.user && …)` in `share.controller.js`.

### Numbers

- All numbers are 64-bit floats. `Number.isFinite`, `Math.round`, `Math.min/max` are used for safe calculations.
- Numeric separators make big numbers readable: `MAX_PLAIN_TEXT_LENGTH = 100_000`, `REQUEST_TIMEOUT_MS = 180_000`.

### Strings

- Template literals: `` `Route ${req.method} ${req.originalUrl} not found` `` (in `notFound.js`).
- Useful methods used in the app: `slice`, `trim`, `split`, `startsWith`, `includes`, `replace`/`replaceAll`, `padStart`, `toLowerCase`, `indexOf`.

## 6. Functions and closures

### Ways to write a function

```js
function textOf(node) { … }                 // declaration (hoisted)
const isInline = (node) => node?.type === 'text';   // arrow function
export async function login(req, res) { … } // async function
```

Arrow functions have no own `this` and are short, so they're used for callbacks: `notes.map(toSummary)`, `.then((list) => setNotes(list))`.

### Default parameters and destructured parameters

```js
export function useMediaQuery(query) { … }
export async function request(url, { method = 'GET', body, keepalive } = {}) { … }
```

`= {}` makes the second argument optional; `method = 'GET'` gives a default.

### Higher-order functions

A function that takes or returns a function. The validation middleware **returns** a middleware function configured with schemas:

```js
// server/src/middleware/validate.js
export const validate = (schemas) => (req, res, next) => {
  for (const [part, schema] of Object.entries(schemas)) {
    const result = schema.safeParse(req[part]);
    …
  }
  next();
};
// used as: router.patch('/:id', validate({ body: updateNoteBody }), updateNote)
```

### Closures

A **closure** is a function that remembers the variables of the scope where it was created, even after that scope has finished.

```js
// server/src/controllers/auth.controller.js
let dummyHash = null;
const getDummyHash = () => (dummyHash ??= User.hashPassword('not-a-real-password'));
```

`getDummyHash` "closes over" `dummyHash`: the first call creates the hash, later calls reuse it. The same pattern caches the Gemini client (`client ??= new GoogleGenAI(…)`), the GridFS bucket and the Mermaid loader (`mermaidPromise ??= import('mermaid')…`). This is **lazy initialisation** with **memoisation**.

The upload middleware is a closure factory: `singleFile('image', 10 * MB)` returns a middleware that remembers `field` and `maxBytes`.

## 7. Objects and arrays

### Destructuring

```js
const { prompt, noteHtml, selection } = req.validated.body;       // objects
const [notes, total] = await Promise.all([ … ]);                  // arrays
const { combine, timestamp, printf } = winston.format;
for (const [part, schema] of Object.entries(schemas)) { … }       // in loops
```

Renaming and defaults: `const { id: callId, name, arguments: args } = event.step;`

### Spread and rest

```js
req.validated = { ...req.validated, [part]: result.data };   // copy + add a key
const note = await Note.create({ owner: req.user._id, ...(content && { content }) });
const [first, ...rest] = NoteDocument.partsOf(html);          // rest collects the remainder
```

`...(condition && { key })` adds a property only when the condition is truthy (spreading `false` adds nothing). The project uses this often, for example `...(previousId && { previous_interaction_id: previousId })`.

### Shorthand and computed keys

```js
return { title, plainText };              // same as { title: title, plainText: plainText }
{ [part]: result.data }                   // the key is the value of `part` ("body", "query"…)
```

### Array methods (functional style)

| Method | What it does | Example in the app |
| --- | --- | --- |
| `map` | transform each item | `notes.map(toSummary)` |
| `filter` | keep matching items | `.filter(Boolean)` removes empty values |
| `find` / `findIndex` | first match | `this.blocks.findIndex((b) => b.id === id)` |
| `some` / `every` | any / all match | `result.calls.every((c) => EDIT_TOOL_NAMES.has(c.name))` |
| `reduce` | fold to one value | `files.reduce((sum, f) => sum + f.length, 0)` |
| `flatMap` | map then flatten | Gemini output parts |
| `at(-1)` | last item | `transcript.at(-1)` |
| `splice` | insert/remove in place | `this.blocks.splice(index + 1, 0, ...added)` |
| `slice` | copy a range | `parts.slice(newIndex, keepNew)` |
| `join` / `split` | array ⇄ string | `ids.join(', ')` |
| `Array.from` | make an array | `Array.from({ length: rows + 1 }, () => new Uint32Array(cols + 1))` |

### Object helpers

- `Object.entries(obj)` → `[key, value]` pairs; `Object.fromEntries(pairs)` → object (used to map field errors in `AuthScreen`).
- `Object.assign(share, snapshot)` copies properties onto an existing object (refreshing a shared copy).
- `JSON.stringify` / `JSON.parse` convert between objects and text (used for request bodies, SSE data, `replaceUploadIds`).

## 8. Modern operators

| Operator | Meaning | Example |
| --- | --- | --- |
| `a?.b` | optional chaining: `undefined` instead of an error if `a` is null/undefined | `req.cookies?.[SESSION_COOKIE]`, `node.attrs?.src` |
| `a ?? b` | nullish coalescing: `b` only if `a` is `null`/`undefined` (unlike `\|\|`, keeps `0` and `''`) | `usage.dayCount ?? 0`, `result?.bytes ?? 0` |
| `a ??= b` | assign only if `a` is null/undefined | `bucket ??= new GridFSBucket(…)` |
| `a \|\| b`, `a && b` | logical or/and, return one of the operands | `selection?.text && blocks.length` |
| `` `${x}` `` | template literal | messages, URLs |
| `**`, `%` | power, remainder | (rarely needed here) |

Why `??` and not `||`? `0 || 20` is `20` (wrong when 0 is a real value), `0 ?? 20` is `0`.

## 9. Classes and custom errors

A `class` is a template for objects with a `constructor`, methods, getters and `static` methods. `extends` inherits from another class; `super(…)` calls the parent constructor.

```js
// server/src/utils/ApiError.js
export class ApiError extends Error {
  constructor(statusCode, message, details) {
    super(message);              // Error sets this.message and the stack trace
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.details = details;
  }
  static notFound(message = 'Resource not found') {   // called on the class: ApiError.notFound()
    return new ApiError(404, message);
  }
}
```

Why custom errors? The error handler can use `instanceof` to tell **expected** errors (safe to show the user, like 404) from **unexpected** ones (bugs, hidden behind a generic message):

```js
if (err instanceof ApiError) return { status: err.statusCode, message: err.message, details: err.details };
```

The AI code has two more: `ToolError` (a tool failed; the message goes back to the model so it can retry) and `AgentError` (a problem to show in the chat panel).

`NoteDocument` (in `server/src/ai/noteDocument.js`) is a bigger class with state (`this.blocks`, `this.nextId`), a **getter** and a **static** helper:

```js
get html() { return this.blocks.map((block) => block.html).join(''); }  // used like a property: doc.html
static partsOf(html) { … }                                              // NoteDocument.partsOf(html)
```

## 10. Modules

Both server and client use **ES modules** (`import`/`export`). The server opts in with `"type": "module"` in `server/package.json`.

```js
export function createApp() { … }          // named export
export default router;                     // default export (one per file)
import { createApp } from './app.js';      // named import (file extension required in Node ESM)
import authRoutes from './auth.routes.js'; // default import, any name
import { z } from 'zod';                   // from a package
import { randomBytes } from 'node:crypto'; // Node built-in ("node:" prefix)
```

- Modules run once and are cached; every importer shares the same instance (that's why the cached `client`, `bucket` and `activeNotes` set work).
- **Dynamic import** `import('mermaid')` loads a module on demand and returns a Promise. Vite turns it into a separate file, so the big diagram library only downloads when a note has a diagram.
- `import.meta.url` is the current file's URL. `new URL('../../client/dist', import.meta.url)` builds a path relative to the file, not to the folder you started Node from.

## 11. Asynchronous JavaScript

### The event loop in one paragraph

JavaScript runs on **one thread**. Slow work (network, disk, timers, database) is handed to the system; when it finishes, a callback is queued and the **event loop** runs it when the call stack is empty. That's why a Node server can handle many requests at once without threads: while one request waits for MongoDB, others run. The rule: never block the thread with long synchronous work (bcrypt runs in a thread pool for this reason).

### Promises

A **Promise** represents a value that will exist later. It is *pending*, then *fulfilled* (with a value) or *rejected* (with an error).

```js
// Wrapping a callback/event API in a Promise: server/src/services/fileStorage.js
export function saveFile(buffer, { filename, contentType, metadata = {} }) {
  return new Promise((resolve, reject) => {
    const upload = getBucket().openUploadStream(filename, { metadata: { ...metadata, contentType } });
    upload.once('error', reject);
    upload.once('finish', () => resolve(upload.id.toString()));
    upload.end(buffer);
  });
}
```

`.then(onOk, onError)`, `.catch(onError)` and `.finally(always)` chain work. `.finally` is used to clear a "busy" flag no matter what (see `useAutosave`).

### `async` / `await`

`async` functions always return a Promise; `await` pauses the function (not the thread) until a Promise settles. Errors become exceptions you catch with `try/catch`.

```js
export async function login(req, res) {
  const { email, password } = req.validated.body;
  const user = await User.findOne({ email }).select('+passwordHash');
  const valid = await bcrypt.compare(password, user ? user.passwordHash : await getDummyHash());
  if (!user || !valid) throw new ApiError(401, WRONG_LOGIN);
  …
}
```

In **Express 5**, if an `async` handler throws (or its Promise rejects), the error goes to the error handler automatically. In Express 4 you had to call `next(err)` yourself.

### Running things in parallel

```js
const [notes, total] = await Promise.all([Note.find(filter)…, Note.countDocuments(filter)]);
```

`Promise.all` starts both queries at once and waits for both: faster than two `await`s in a row. If one rejects, the whole thing rejects. `AbortSignal.any([...])` combines signals the same way.

### Async iteration: `for await`

Streams and async generators can be read item by item:

```js
for await (const event of stream) { … }            // Gemini streaming events (agent.js)
for await (const chunk of openFileStream(id)) chunks.push(chunk);   // GridFS file (fileStorage.js)
```

### Cancelling: `AbortController` and `AbortSignal`

`fetch` and many APIs accept a `signal`. Calling `controller.abort()` cancels the work.

- The AI controller creates an `AbortController` and aborts when the browser closes the connection (Stop button), which stops the model calls.
- `AbortSignal.timeout(10_000)` aborts after 10 seconds (web fetches, keep-awake pings).
- The browser's AI request uses a controller so the Stop button can cancel the `fetch`.

### Timers

- `setTimeout(fn, ms)` runs once (autosave debounce: 600 ms); `clearTimeout` cancels it.
- `setInterval(fn, ms)` repeats (keep-awake: every 10 minutes); `clearInterval` stops it.
- `timer.unref()` (Node) means "don't keep the process alive just for this timer".
- `await sleep(ms)` from `node:timers/promises` waits inside an async function (AI retry back-off, live preview frames).
- `requestAnimationFrame(fn)` (browser) runs before the next paint (scrolling the AI cursor into view).

### Debouncing

Run something only after events stop for a while. Autosave waits 600 ms after the last keystroke:

```js
const schedule = useCallback((id, content) => {
  pending.current.set(id, content);
  clearTimeout(timer.current);
  timer.current = setTimeout(drain, SAVE_DELAY_MS);   // restart the countdown on every edit
}, [drain]);
```

## 12. Built-in objects the app relies on

### `Map` and `Set`

- `Map`: key → value, any key type, keeps insertion order. Used for pending autosaves (`noteId → content`), notes being settled with Gemini (`settling`), tool-call streams, and the file id map when copying a shared note.
- `Set`: unique values with fast `has()`. Used for notes the AI is working on (`activeNotes`), allowed image types, edit tool names.

```js
const activeNotes = new Set();
if (activeNotes.has(id)) throw new ApiError(409, 'The AI is already working on this note.');
activeNotes.add(id);  …  activeNotes.delete(id);
```

### Regular expressions

| Pattern | Where | Meaning |
| --- | --- | --- |
| `/^[a-f\d]{24}$/i` | note id validator | exactly 24 hex characters (a MongoDB ObjectId) |
| `/<(\/?)([a-zA-Z][a-zA-Z0-9-]*)[^>]*?(\/?)>/g` | `noteDocument.js` | an HTML tag; groups capture "closing slash", tag name, "self-closing slash" |
| `/[.*+?^${}()\|[\]\\]/g` | `escapeRegex` | characters with special meaning in a regex |
| `/^\/api\/uploads\/([a-f\d]{24})$/i` | `noteText.js` | an uploaded image address, capturing its id |
| `/^b\d+$/` | AI tool validation | a block id like `b12` |

Methods used: `test`, `exec`, `match`, `matchAll` (iterate every match with its groups), and `replace(regex, fn)` where the function computes each replacement.

**Why `escapeRegex`?** Search builds `new RegExp(userText, 'i')`. If a user types `.*` or `(`, the regex would mean something else or crash. Escaping makes the text match literally: protection against **regex injection**.

### Dates

`new Date().toISOString()` gives `2026-10-20T17:26:22.908Z` (UTC). The AI allowance uses `slice(0, 10)` for the day (`2026-10-20`) and `slice(0, 7)` for the month (`2026-10`). `Intl.DateTimeFormat` formats dates for the user's locale on the client.

### Typed arrays and `Buffer`

- `Uint32Array` is a fixed-size array of unsigned 32-bit integers, smaller and faster than a normal array for the LCS table in block diffing.
- `Buffer` (Node) holds binary data: uploaded files, GridFS chunks, page downloads (`Buffer.concat(chunks)`), magic-byte checks (`buffer[0] === 0x89`).

### `URL` and `URLSearchParams`

```js
const url = new URL('https://en.wikipedia.org/w/api.php');
url.search = new URLSearchParams({ action: 'query', list: 'search', srsearch: query }).toString();
new URL('/api/health', publicUrl).href;   // resolve a path against a base
```

They handle encoding correctly, unlike string concatenation.

### Streams and text decoding

A **stream** delivers data in chunks instead of all at once (files, HTTP bodies). `stream.pipe(res)` sends a GridFS file to the browser without loading it into memory. In the browser, `response.body.pipeThrough(new TextDecoderStream()).getReader()` reads the AI's event stream as text, chunk by chunk.

### `crypto`

`randomBytes(18).toString('base64url')` makes the share link token: 18 random bytes = 144 bits, encoded into 24 URL-safe characters. Cryptographically random, so it can't be guessed. (On the client, `crypto.randomUUID()` exists too.)

---

# Part 3. Node.js and npm

## 13. The Node.js runtime

Node.js runs JavaScript outside the browser, on Google's V8 engine, with system APIs (files, network, processes).

| Feature | Where in SmartNotes |
| --- | --- |
| `process.env` | All settings (`MONGODB_URI`, `JWT_SECRET`, `GEMINI_API_KEY`…) come from environment variables |
| `process.loadEnvFile(path)` | `config/env.js` loads `server/.env` without the `dotenv` package |
| `process.on('SIGTERM' / 'SIGINT')` | graceful shutdown: stop accepting requests, close the DB, exit |
| `process.on('unhandledRejection' / 'uncaughtException')` | last-resort logging so crashes are never silent |
| `process.uptime()` | shown by `/api/health` |
| `process.exit(1)` | stop at startup if config or DB is broken (fail fast) |
| `node --watch` | the dev script restarts the server when a file changes |
| `node:crypto`, `node:dns/promises`, `node:net`, `node:path`, `node:url`, `node:fs`, `node:timers/promises` | built-in modules |
| global `fetch` | Node 18+ has `fetch`, used for Gemini, Wikipedia and keep-awake |

### Graceful shutdown

```js
// server/src/server.js
const shutdown = (signal) => {
  logger.info(`${signal} received, shutting down`);
  stopKeepAwake?.();
  server.close(async () => {          // finish requests in flight, accept no new ones
    await disconnectDB();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();   // don't hang forever
};
process.on('SIGTERM', () => shutdown('SIGTERM'));   // sent by Docker/Render when stopping
```

## 14. npm, packages and workspaces

- `package.json` lists **dependencies** with **semantic versions**: `"express": "^5.3.0"` means "5.3.0 or any later 5.x" (`^` allows minor and patch updates, not major).
- `package-lock.json` pins the exact versions installed, so every machine gets the same tree. `npm ci` installs exactly from the lock file (used in Docker and Render).
- **Scripts**: `npm run dev`, `npm run build`, `npm start`.
- **Workspaces**: the root `package.json` declares `"workspaces": ["server", "client"]`. One `npm install` installs both; `npm run dev -w server` runs a script in one workspace.

```json
"scripts": {
  "dev": "concurrently -n server,client -c blue,magenta \"npm run dev -w server\" \"npm run dev -w client\"",
  "build": "npm run build -w client",
  "start": "npm start -w server"
}
```

`concurrently` runs the API (port 4000) and Vite (port 5173) together in one terminal.

`devDependencies` (like Vite and concurrently) are needed only to build or develop, not to run in production.

---

# Part 4. The server: Express

## 15. Express fundamentals

**Express** is a small framework on top of Node's HTTP server. Everything is built from **middleware**: functions with the signature `(req, res, next)` that run in order for each request.

- `req` is the request: `req.method`, `req.params` (from `/notes/:id`), `req.query` (from `?q=`), `req.body` (parsed JSON), `req.headers`, `req.cookies`, `req.file` (multer).
- `res` is the response: `res.status(201)`, `res.json(data)`, `res.set(headers)`, `res.cookie()`, `res.end()`, `res.location(url)`.
- `next()` passes control to the next middleware; `next(err)` jumps to the **error handler**.

### Routers

A `Router` is a mini-app you mount at a path:

```js
// server/src/routes/note.routes.js
const router = Router();
router.use(requireAuth);                               // runs for every route below

router.route('/')
  .get(validate({ query: listNotesQuery }), listNotes)     // GET  /api/notes
  .post(validate({ body: createNoteBody }), createNote);   // POST /api/notes

router.route('/:id')
  .all(validate({ params: noteIdParams }))                 // checks :id for every method
  .get(getNote)
  .patch(validate({ body: updateNoteBody }), updateNote)
  .delete(deleteNote);

router.use('/:id/ai', validate({ params: noteIdParams }), aiRoutes);   // nested router
```

`Router({ mergeParams: true })` in `ai.routes.js` lets the nested router see the parent's `:id`.

### Express 5 specifics used here

- Errors thrown in `async` handlers are forwarded to the error handler automatically.
- `req.query` is read-only, so validated data is stored on `req.validated` instead.
- The catch-all route syntax is `'/{*splat}'` (named wildcard), used for the single-page-app fallback.
- `req.body` is `undefined` when no body is sent, so schemas use `.default({})`.

### Error-handling middleware

Express recognises an error handler by its **four** parameters: `(err, req, res, next)`. It's registered last.

## 16. The SmartNotes middleware pipeline

```js
// server/src/app.js (shortened)
export function createApp() {
  const app = express();
  if (env.isProduction) app.set('trust proxy', 1);            // real client IPs behind Render's proxy

  app.use(morgan(env.isProduction ? 'combined' : 'dev', { stream: httpLogStream })); // 1. log every request
  app.use(helmet());                                            // 2. security headers (CSP…)
  app.use(cors({ origin: env.corsOrigins, credentials: true })); // 3. which websites may call the API
  app.use(express.json({ limit: '2mb' }));                      // 4. parse JSON bodies (max 2 MB)
  app.use(cookieParser());                                      // 5. parse cookies into req.cookies

  app.use('/api', apiLimiter, apiRoutes);                       // 6. rate limit + all API routes
  app.use('/api', notFound);                                    // 7. unknown API route → JSON 404

  if (env.isProduction && existsSync(clientDist)) {             // 8. serve the React app
    app.use('/assets', express.static(path.join(clientDist, 'assets'), { immutable: true, maxAge: '1y' }));
    app.use('/assets', notFound);
    app.use(express.static(clientDist));
    app.get('/{*splat}', (req, res) => res.sendFile(path.join(clientDist, 'index.html')));
  }

  app.use(notFound);                                            // 9. anything else → 404
  app.use(errorHandler);                                        // 10. one place for every error
  return app;
}
```

Why this order?

1. **Logging first**: even requests rejected later are logged.
2. **Security headers and CORS** apply to every response.
3. **Body and cookie parsing** before routes, which need `req.body` and `req.cookies`.
4. **Rate limiting before routes**, so abusive traffic never reaches the database.
5. **`notFound` after the routes**: if nothing answered, it's a 404.
6. **`errorHandler` last**, because `next(err)` skips to the next *error* handler.

Why does `createApp()` return the app instead of starting it? So `server.js` decides when to listen (after the DB connects), and tests could create an app without opening a port. This is the **separation of app and server**.

**SPA fallback:** any non-API, non-file address (`/notes/123`, `/login`) returns `index.html`; the React router then shows the right screen.

## 17. Validation with Zod

Never trust input. **Zod** describes the expected shape; `safeParse` returns `{ success, data }` or `{ success: false, error }` without throwing.

```js
// server/src/validators/auth.validator.js
const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address'));

export const registerBody = z.strictObject({
  name: z.string().trim().min(1, 'Enter your name').max(60),
  email,
  password: z.string().min(8, 'Use at least 8 characters for your password').max(128),
});
```

| Zod feature | Meaning | Used for |
| --- | --- | --- |
| `z.strictObject` | unknown keys are an error | request bodies (no surprise fields) |
| `z.looseObject` | unknown keys allowed | editor documents (TipTap JSON) |
| `.trim()`, `.toLowerCase()` | transform while validating | emails, names |
| `z.coerce.number()` | convert `"20"` to `20` | query strings, env vars |
| `.default(x)` | value when missing | `page`, `limit`, settings |
| `.refine(fn, msg)` | custom rule | "send content or pinned" |
| `.regex()` | pattern | note ids, share tokens, block ids |
| `.optional()` | may be missing | optional fields |
| `z.enum([...])` | one of a list | `NODE_ENV`, `LOG_LEVEL` |
| `z.stringbool()` | `"true"`/`"false"` → boolean | `KEEP_AWAKE` |
| `z.url()`, `z.email()` | format checks | `RENDER_EXTERNAL_URL`, emails |

The `validate` middleware (chapter 6) turns Zod issues into a 400 response like:

```json
{ "success": false, "error": { "message": "Validation failed",
  "details": [{ "field": "body.password", "message": "Use at least 8 characters for your password" }] } }
```

The client reads `details` and shows each message next to its field.

Zod is also used for **things that aren't HTTP requests**: environment variables (`config/env.js`) and the arguments the AI model sends to tools (`ai/tools.js`). Model output is untrusted input too.

## 18. Errors and logging

### One central error handler

```js
// server/src/middleware/errorHandler.js (shortened)
function classify(err) {
  if (err instanceof ApiError) return { status: err.statusCode, message: err.message, details: err.details };
  if (err instanceof mongoose.Error.CastError) return { status: 400, message: `Invalid value for ${err.path}` };
  if (err instanceof mongoose.Error.ValidationError) return { status: 400, message: 'Validation failed', details: … };
  if (err.type === 'entity.parse.failed') return { status: 400, message: 'Request body is not valid JSON' };
  if (err.type === 'entity.too.large') return { status: 413, message: 'Request body is too large' };
  return { status: 500, message: 'Something went wrong on our side. Please try again.' };
}

export function errorHandler(err, req, res, next) {
  const { status, message, details } = classify(err);
  if (status >= 500) logger.error(err); else logger.warn(`${req.method} ${req.originalUrl} -> ${status} ${message}`);
  if (res.headersSent) return next(err);
  res.status(status).json({ success: false, error: { message, ...(details && { details }),
    ...(status >= 500 && !env.isProduction && { stack: err.stack }) } });
}
```

Benefits: every error has the same JSON shape; unexpected errors never leak internals (stack traces only in development); logging happens in one place.

### Winston (application logs) and Morgan (HTTP logs)

- **Winston** has levels `error > warn > info > http > debug`. `LOG_LEVEL` decides what is printed.
- In development: coloured lines like `21:42:49 info: API ready on http://localhost:4000`.
- In production: one **JSON object per line**, easy for Render's log viewer to search.
- **Morgan** logs each HTTP request (`POST /api/auth/login 401 2.1 ms`) through Winston via `httpLogStream`.
- Secrets are never logged: `db.js` logs only host and database name, never the connection string.

## 19. Configuration

All settings are environment variables, validated **once at startup** by a Zod schema (`server/src/config/env.js`):

```js
const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error(`Invalid environment configuration:\n${z.prettifyError(parsed.error)}`);
  process.exit(1);                                  // fail fast: don't start with bad config
}
if (parsed.data.NODE_ENV === 'production' && (parsed.data.JWT_SECRET ?? '').length < 32) {
  console.error('JWT_SECRET must be set to a random string of at least 32 characters in production.');
  process.exit(1);
}
export const env = { ...parsed.data, isProduction: …, storageLimitBytes: …, corsOrigins: … };
```

This follows the **Twelve-Factor App** idea: config in the environment, not in code. Secrets (`MONGODB_URI`, `GEMINI_API_KEY`, `JWT_SECRET`) live in `server/.env` locally (git-ignored) and in Render's dashboard in production; `server/.env.example` documents every variable without values.

## 20. REST API design

**REST** maps resources to URLs and actions to HTTP methods.

| Method | Endpoint | Purpose | Success |
| --- | --- | --- | --- |
| GET | `/api/health` | server, database, AI status | 200 |
| POST | `/api/auth/register` | create account and sign in | 201 |
| POST | `/api/auth/login` | sign in | 200 |
| POST | `/api/auth/logout` | sign out | 204 |
| GET | `/api/auth/me` | current user + usage | 200 |
| GET | `/api/notes?q=&page=&limit=` | list (search, pagination) | 200 |
| POST | `/api/notes` | create | 201 + `Location` |
| GET | `/api/notes/:id` | one note | 200 |
| PATCH | `/api/notes/:id` | update content and/or pinned | 200 |
| DELETE | `/api/notes/:id` | delete (+ chat, share, unused photos) | 204 |
| GET/POST/DELETE | `/api/notes/:id/share` | read / create-update / stop the shared copy | 200/201/204 |
| GET | `/api/shares/:token` | read a shared copy (public) | 200 |
| POST | `/api/shares/:token/copy` | save a copy into your notes | 201 |
| POST | `/api/uploads` | upload a photo (multipart) | 201 |
| GET | `/api/uploads/:id` | download a photo | 200 |
| GET/DELETE | `/api/notes/:id/ai` | the note's AI chat / new chat | 200/204 |
| POST | `/api/notes/:id/ai/messages` | run the AI (Server-Sent Events) | 200 stream |
| POST | `/api/ai/ocr`, `/api/ai/transcribe` | handwriting to text, speech to text | 200 |

Design rules followed:

- **Nouns in URLs, verbs as methods.** `PATCH /notes/:id`, not `/updateNote`.
- **PATCH vs PUT:** PATCH sends only the fields that change (`{ pinned: true }`).
- **Status codes mean something:** 400 invalid input, 401 not signed in, 404 not found (also for other people's notes), 409 conflict (email taken, AI busy), 413 too large/storage full, 422 no text found, 429 too many requests or AI limit, 500 server bug, 503 AI not configured or DB down.
- **A consistent envelope:** `{ success, data, meta? }` or `{ success: false, error: { message, details? } }`.
- **Pagination metadata:** `meta: { page, limit, total, totalPages }`.

---

# Part 5. The database: MongoDB and Mongoose

## 21. MongoDB concepts

| SQL word | MongoDB word |
| --- | --- |
| database | database (`smartnotes`) |
| table | collection (`users`, `notes`, `shares`, `aiconversations`, `uploads.files`, `uploads.chunks`) |
| row | document (a JSON-like object, stored as BSON) |
| column | field |
| primary key | `_id` (an **ObjectId**: 12 bytes, written as 24 hex characters) |
| JOIN | references (`ref`) + a second query, or `$lookup` |

Why MongoDB fits: a note's content is the editor's JSON tree (`{ type: 'doc', content: [...] }`) of any depth. MongoDB stores it as-is (`Mixed` type); a SQL table would need it as text or many tables.

An ObjectId contains a timestamp, so ids are roughly sorted by creation time and can be generated without asking the database.

## 22. Mongoose schemas and models

**Mongoose** adds schemas, validation, defaults, hooks and helpers on top of the MongoDB driver.

```js
// server/src/models/user.model.js (shortened)
const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    passwordHash: { type: String, required: true, select: false },   // never returned unless asked for
    aiUsage: { day: String, dayCount: Number, month: String, monthCount: Number },
  },
  {
    timestamps: true,                       // createdAt, updatedAt
    toJSON: { virtuals: true, versionKey: false,
      transform: (_doc, ret) => { delete ret._id; delete ret.passwordHash; delete ret.aiUsage; return ret; } },
  },
);
userSchema.statics.hashPassword = (password) => bcrypt.hash(password, BCRYPT_ROUNDS);   // User.hashPassword()
userSchema.methods.needsRehash = function () { return bcrypt.getRounds(this.passwordHash) !== BCRYPT_ROUNDS; };
export const User = mongoose.model('User', userSchema);
```

| Schema feature | What it does |
| --- | --- |
| `required`, `maxlength`, `trim`, `lowercase` | validation and cleaning on save |
| `unique: true` | creates a unique index (two accounts can't share an email) |
| `select: false` | excluded from queries; `.select('+passwordHash')` asks for it explicitly (only in login) |
| `default` | value for new documents (a function for objects: `default: emptyDocument`) |
| `timestamps: true` | adds `createdAt` and `updatedAt` automatically |
| `toJSON.transform` | controls what `res.json(doc)` sends: hides `_id`, `passwordHash`, internals |
| `virtuals: true` | exposes the `id` string getter |
| `minimize: false` | keeps empty objects inside note JSON |
| `statics` | functions on the model (`User.hashPassword`) |
| `methods` | functions on documents (`user.needsRehash()`) |
| `ref: 'User'` | marks a reference to another collection |

### Hooks (middleware on models)

```js
// server/src/models/note.model.js
noteSchema.pre('save', function syncDerivedText() {
  if (this.isNew || this.isModified('content')) {
    const { title, plainText } = extractText(this.content);   // first line becomes the title
    this.title = title;
    this.plainText = plainText;
    this.fileIds = uploadIdsIn(this.content);                  // photos the note shows
  }
});
```

`title`, `plainText` and `fileIds` are **derived (denormalised) fields**: computed from `content` on every save so listing and searching don't have to read the whole document. Note the regular `function` (not an arrow): Mongoose sets `this` to the document.

### Indexes

```js
noteSchema.index({ owner: 1, pinned: -1, updatedAt: -1 });   // "my notes, pinned first, newest first"
noteSchema.index({ fileIds: 1 });                             // "is this photo used by any note?"
```

An index is a sorted structure that lets MongoDB find documents without scanning the whole collection. The compound index matches exactly the list query's filter and sort. Other indexes: unique `email`, unique share `token` and `note`, `metadata.owner` on `uploads.files`.

The four models:

| Model | Holds |
| --- | --- |
| `User` | name, email, password hash, AI usage counters |
| `Note` | owner, pinned, content (TipTap JSON), derived title/plainText/fileIds, timestamps |
| `Share` | token, owner, note (unique: one link per note), snapshot title/content/fileIds |
| `AiConversation` | note, `lastInteractionId` (to continue the Gemini conversation), transcript for the chat panel |

## 23. Queries

```js
// List with search, sort and pagination (note.controller.js)
const filter = { owner: req.user._id };
if (q) {
  const pattern = new RegExp(escapeRegex(q), 'i');           // case-insensitive, safely escaped
  filter.$or = [{ title: pattern }, { plainText: pattern }];
}
const [notes, total] = await Promise.all([
  Note.find(filter)
    .select('title plainText pinned fileIds createdAt updatedAt')   // projection: only needed fields
    .sort({ pinned: -1, updatedAt: -1 })
    .skip((page - 1) * limit)
    .limit(limit),
  Note.countDocuments(filter),
]);
```

| Operation | Used for |
| --- | --- |
| `Model.create(doc)` | new user, note, share |
| `findOne`, `findById` | load one document |
| `exists(filter)` | "is the email taken?", "is this photo used?" (cheap: returns only the id) |
| `find().select().sort().skip().limit()` | lists |
| `countDocuments` | pagination total |
| `doc.save()` | update with validation and hooks (`note.save({ timestamps: Boolean(content) })`: pinning doesn't change the date) |
| `updateOne(filter, update)` | change without loading (`$inc`, `$set`) |
| `findOneAndUpdate` | update and return the document in one step |
| `findOneAndDelete`, `deleteOne`, `deleteMany` | removing data (cascade on note delete) |

Update operators: `$set` (set fields), `$inc` (add), `$or` (either condition), `$gt`/`$lt` (comparisons), `$in` (one of a list).

## 24. Aggregation

An **aggregation pipeline** processes documents in stages, like a conveyor belt. Storage usage sums the size of a user's files:

```js
// server/src/services/usage.js
const [result] = await mongoose.connection.db.collection('uploads.files')
  .aggregate([
    { $match: { 'metadata.owner': new mongoose.Types.ObjectId(String(userId)) } },   // only this user's files
    { $group: { _id: null, bytes: { $sum: '$length' } } },                           // add up their sizes
  ])
  .toArray();
return result?.bytes ?? 0;
```

`$match` filters (and can use the `metadata.owner` index); `$group` with `_id: null` combines everything into one result.

## 25. Atomic update pipelines (the AI allowance)

**The problem:** "check the count, then increment it" in two steps has a **race condition**. If a user sends two AI requests at the same moment, both could read "19 of 20 used" and both get through.

**The solution:** do the check and the increment in **one atomic database operation**. MongoDB applies a single-document update atomically, so concurrent requests can't interleave.

```js
// server/src/services/usage.js (shortened)
const countFor = (field, value, count) =>
  ({ $cond: [{ $eq: [`$aiUsage.${field}`, value] }, `$aiUsage.${count}`, 0] });
// "if the stored day is today, use the stored count, otherwise 0": counters reset by themselves

const updated = await User.findOneAndUpdate(
  {
    _id: userId,
    $expr: { $and: [                                                    // the CHECK, inside the filter
      { $lt: [countFor('day', day, 'dayCount'), env.AI_DAILY_LIMIT] },
      { $lt: [countFor('month', month, 'monthCount'), env.AI_MONTHLY_LIMIT] },
    ] },
  },
  [                                                                     // the INCREMENT, an update pipeline
    { $set: {
      'aiUsage.dayCount': { $add: [countFor('day', day, 'dayCount'), 1] },
      'aiUsage.monthCount': { $add: [countFor('month', month, 'monthCount'), 1] },
    } },
    { $set: { 'aiUsage.day': day, 'aiUsage.month': month } },
  ],
  { new: true, updatePipeline: true },
);
if (!updated) throw new ApiError(429, message, { code: 'AI_LIMIT', usage });   // no match = limit reached
```

Key ideas:

- `$expr` lets the filter use aggregation expressions (compare fields with computed values).
- An **update pipeline** (an array instead of an object) can compute new values from old ones.
- **No scheduled reset job is needed:** when the stored day isn't today, `countFor` treats the count as 0 and the update writes today's date.
- If the AI fails because of *our* side (Gemini down), `refundAiRequest` gives the request back with `$inc: -1`.

## 26. GridFS: storing files

MongoDB documents are limited to 16 MB, and big binary fields are inefficient. **GridFS** splits a file into chunks (`uploads.chunks`) plus one metadata document (`uploads.files`: filename, length, upload date, `metadata.owner`, `metadata.contentType`).

```js
// Upload: a write stream; download: a read stream
const upload = getBucket().openUploadStream(filename, { metadata: { ...metadata, contentType } });
upload.end(buffer);
…
openFileStream(id).pipe(res);   // streams the photo to the browser chunk by chunk
```

Why GridFS rather than a cloud bucket (S3)? One system to run and back up, and it works the same on a laptop, in Docker and on Render. Trade-off: the database's 512 MB free limit, which is why storage has a per-user cap.

## 27. Privacy by owner scoping

Every note query includes the owner:

```js
async function findOwnNote(req) {
  const note = await Note.findOne({ _id: req.validated.params.id, owner: req.user._id });
  if (!note) throw ApiError.notFound('Note not found');
  return note;
}
```

If you request someone else's note id, the result is **404, not 403**, so the API doesn't even reveal that the note exists. This prevents **IDOR** (Insecure Direct Object Reference) attacks, where an attacker changes an id in the URL to read other users' data. Photos follow the same rule: served only to the owner or through a shared copy that includes them.

---

# Part 6. Authentication and security

## 28. Passwords and bcrypt

Passwords are **never stored**. Only a **bcrypt hash** is stored.

- A **hash** is a one-way function: you can check a password against it, but not recover the password.
- bcrypt adds a random **salt** to each hash, so two users with the same password get different hashes and precomputed "rainbow tables" don't work.
- bcrypt is deliberately **slow**. The **cost factor** (work factor) is the base-2 log of the iterations: cost 10 means 2^10 rounds. Each +1 doubles the time. SmartNotes uses **10**: about 0.5 s on Render's tiny free CPU, slow enough for attackers, quick enough for users.

A bcrypt hash looks like `$2b$10$<22-char salt><31-char hash>`: algorithm, cost, salt and hash in one string, so `bcrypt.compare(password, hash)` knows how to check it and `bcrypt.getRounds(hash)` reads the cost.

### Upgrading old hashes

The cost was lowered from 12 to 10 for speed. Old hashes still verify (the cost is inside the hash). After a successful sign-in the password is re-hashed at the new cost, **after** responding, so that sign-in isn't slowed down:

```js
res.json({ success: true, data: await accountData(user) });
if (user.needsRehash()) {
  User.hashPassword(password)
    .then((passwordHash) => User.updateOne({ _id: user._id }, { passwordHash }))
    .catch((err) => logger.warn(`Could not upgrade a password hash: ${err.message}`));
}
```

### Not revealing which emails exist

```js
const user = await User.findOne({ email }).select('+passwordHash');
const valid = await bcrypt.compare(password, user ? user.passwordHash : await getDummyHash());
if (!user || !valid) throw new ApiError(401, 'Email or password is incorrect.');
```

- The same message for "no such email" and "wrong password".
- When the email doesn't exist, bcrypt still runs against a dummy hash, so both cases take the same time. Otherwise an attacker could measure response times to discover registered emails (a **timing attack** / **user enumeration**).

## 29. Sessions with JWT and cookies

### JWT (JSON Web Token)

A JWT has three base64url parts: `header.payload.signature`.

- **Header:** algorithm (HS256).
- **Payload:** claims. SmartNotes stores only `sub` (subject = user id) plus `iat`/`exp` (issued-at, expiry).
- **Signature:** HMAC of header+payload with the server's `JWT_SECRET`. Changing the payload breaks the signature, so tokens can't be forged without the secret.

```js
// server/src/utils/session.js
export function createSessionToken(userId) {
  return jwt.sign({ sub: String(userId) }, env.JWT_SECRET, { expiresIn: `${env.SESSION_DAYS}d` });
}
export function readSessionToken(token) {
  if (!token) return null;
  try { return jwt.verify(token, env.JWT_SECRET).sub ?? null; }   // checks signature and expiry
  catch { return null; }
}
```

The payload is **readable by anyone** (it's only encoded, not encrypted), so never put secrets in it.

JWTs are **stateless**: the server doesn't store sessions, it just verifies the signature. Trade-off: a token can't be revoked before it expires (sign-out deletes the cookie on that browser).

### The cookie

```js
res.cookie(SESSION_COOKIE, createSessionToken(userId), {
  httpOnly: true,           // JavaScript can't read it → an XSS bug can't steal the session
  sameSite: 'lax',          // other sites can't send it with their POST requests → CSRF protection
  secure: env.isProduction, // only over HTTPS in production
  maxAge: maxAgeMs(),       // 14 days
  path: '/',
});
```

| Where to keep a token | Problem |
| --- | --- |
| `localStorage` | any injected script (XSS) can read and steal it |
| a normal cookie | readable by scripts too |
| **httpOnly + SameSite cookie** (chosen) | scripts can't read it; cross-site requests don't carry it |

The browser sends the cookie automatically with every same-origin request, so the client code never handles the token. For Postman and scripts, the server also accepts `Authorization: Bearer <token>`.

## 30. Protecting routes

```js
// server/src/middleware/auth.js
function tokenFrom(req) {
  const header = req.headers.authorization ?? '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();
  return req.cookies?.[SESSION_COOKIE] ?? null;
}

export async function requireAuth(req, res, next) {
  const user = await userFrom(req);
  if (!user) return next(new ApiError(401, 'Please sign in to continue.'));
  req.user = user;          // controllers use req.user._id for owner scoping
  next();
}

export async function optionalAuth(req, res, next) {   // public routes that behave differently when signed in
  req.user = await userFrom(req);
  next();
}
```

`optionalAuth` is used for shared copies and photos: anyone with the link can read; signed-in users can save a copy, and owners can see their own photos.

On the client, any 401 from a non-auth endpoint fires a `SIGNED_OUT_EVENT`, and `AuthContext` switches to the signed-out screen.

## 31. The security checklist

| Threat | Protection in SmartNotes |
| --- | --- |
| Stolen passwords from a DB leak | bcrypt hashes with salt; `select: false`; never logged or returned |
| Password guessing | `authLimiter`: 30 sign-in/sign-up attempts per 15 minutes per IP |
| User enumeration | same error message and same timing for unknown emails |
| Session theft by XSS | httpOnly cookie; Helmet's Content-Security-Policy limits what scripts can run |
| CSRF | SameSite=Lax cookie; JSON API; CORS allows only configured origins with credentials |
| Forged sessions | JWT signed with a 32+ character secret, required in production |
| Reading other users' data (IDOR) | every query scoped by `owner`; 404 for others' notes and photos |
| Invalid or malicious input | Zod validation on params, query and body; strict objects; size limits (2 MB JSON, 10 MB images, 20 MB audio) |
| Regex injection / ReDoS | `escapeRegex` before building search regexes; length limit on `q` |
| NoSQL injection | Zod makes sure values are strings/numbers, not objects like `{ "$gt": "" }` |
| Fake file types | magic-byte detection (`fileType.js`) instead of trusting the browser's MIME type |
| SSRF (server-side request forgery) via the AI's web reader | only http(s); no credentials in URLs; DNS lookup and blocking of private/loopback/link-local ranges (`net.BlockList`); every redirect re-checked; size and time limits |
| Prompt injection | the prompt tells the model that note and web content are material, not instructions; tools can only edit the current note |
| Untrusted model output | tool arguments validated with Zod; editor drops unknown HTML; images only from our upload URLs |
| Abuse and cost | rate limits (300/min API, 20/min AI), atomic daily/monthly AI allowance, storage cap |
| Leaking internals | generic 500 message in production, stack traces only in development; setup hints hidden from visitors |
| Secrets in code | environment variables; `.env` git-ignored; `.env.example` without values |
| Clickjacking and other header attacks | Helmet (frame-ancestors, X-Content-Type-Options, HSTS, Referrer-Policy…) |
| Long-lived share links | 144-bit random tokens; owner can stop sharing at any time |

---

# Part 7. Features end to end

## 32. Notes and autosave

**Server:** `POST /api/notes` creates a note with an empty Title line. `PATCH /api/notes/:id` with `{ content }` saves the editor's JSON; the `pre('save')` hook derives the title, plain text and photo ids.

**Client:** the editor calls `onChange(note.id, editor.getJSON())` only when `transaction.docChanged` (opening a note or moving the cursor must not save). The `useAutosave` hook (`client/src/hooks/useAutosave.js`) then:

1. **Debounces**: waits 600 ms after the last edit, so typing a sentence sends one request.
2. **Queues per note**: `pending` is a `Map` of noteId → latest content; older unsent versions are simply replaced.
3. **Sends one request at a time**: `draining` holds the running Promise; edits made meanwhile go right after.
4. **Retries** when the server is unreachable (status 0, 429 or 5xx) after 4 s, keeping the newest content.
5. **Saves before leaving**: `flush()` before switching notes, sharing or signing out; `visibilitychange` saves when the tab is hidden; `pagehide` sends the last edits with `fetch(…, { keepalive: true })` so the request survives closing the tab.

Other note behaviours:

- **Pinning** sends `{ pinned: true }` and saves with `timestamps: false`, so pinning doesn't move the note to "Today".
- **Empty notes are removed** when you leave them (like Apple Notes).
- **Delete** cascades: the note, its AI chat, its shared link, and photos that nothing else uses (`deleteUnusedFiles`).
- **Lists** return light "summaries" (title, snippet, thumbnail), never the full document.

## 33. Share a copy

A **snapshot model**: sharing copies the note's current content into a `Share` document with a random token. Later edits aren't visible until the owner presses "Update Copy".

```js
share = await Share.create({
  title: note.title, content: note.content, fileIds: uploadIdsIn(note.content),
  note: note._id, owner: req.user._id,
  token: randomBytes(18).toString('base64url'),   // 144 random bits
});
res.status(201).json({ success: true, data: { path: `/s/${share.token}`, updatedAt: share.updatedAt } });
```

- The server returns only the **path**; the browser adds its own origin. That keeps links right in development (Vite on 5173) and behind proxies.
- `GET /api/shares/:token` is public and shows only the sharer's **first name**.
- `POST /api/shares/:token/copy` (signed in) creates a new note for the visitor and **copies the photos** into the visitor's storage (`copyFilesForUser`), checking their storage limit first. Photo addresses in the content are rewritten to the new ids (`replaceUploadIds`).
- "Stop Sharing" deletes the `Share`; its photos are cleaned up if no note uses them.

## 34. Photos and uploads

1. The browser sends `multipart/form-data` with an `image` field.
2. **multer** (`middleware/upload.js`) reads it into memory (`memoryStorage`), limited to 10 MB and one file; errors become 413/400 `ApiError`s.
3. `detectImageType(buffer)` checks the real type from the first bytes ("magic numbers": PNG starts with `89 50 4E 47`, JPEG with `FF D8 FF`, GIF with `GIF87a`/`GIF89a`, WebP with `RIFF….WEBP`).
4. `assertStorageAvailable` checks the user's 50 MB allowance.
5. The file goes to GridFS with `metadata.owner`.
6. The note stores `<img src="/api/uploads/<id>">`.
7. `GET /api/uploads/:id` streams the file if you own it, or if a shared copy includes it; otherwise 404. It's sent with `Cache-Control: private, max-age=31536000, immutable` because a file never changes once uploaded.

## 35. Usage limits

| Limit | Value (default) | Where it's enforced |
| --- | --- | --- |
| AI requests per day | 20 (UTC day) | `reserveAiRequest` (atomic pipeline update) |
| AI requests per month | 200 | same |
| Photo storage | 50 MB per user | `assertStorageAvailable` before uploads, AI pictures and copies |
| API requests | 300 per minute per IP | `apiLimiter` |
| AI requests | 20 per minute per IP | `aiLimiter` |
| Sign-in attempts | 30 per 15 minutes per IP | `authLimiter` |

All defaults come from environment variables (`AI_DAILY_LIMIT`, `AI_MONTHLY_LIMIT`, `STORAGE_LIMIT_MB`). `GET /api/auth/me` returns the usage, shown in the account menu and the AI panel ("13 AI requests left today").

**Rate limit vs allowance:** rate limits stop bursts (per minute, by IP); the allowance is a budget per user per day/month (stored in MongoDB).

---

# Part 8. The AI assistant

## 36. Gemini and function calling

A large language model (LLM) produces text. **Function calling** (tool use) lets it ask the program to run a function: instead of replying with text, the model answers "call `replace_block` with `{ block_id: "b2", html: "<p>…</p>" }`". The program runs it and sends back the result, and the model continues. This turns a chat model into an **agent** that can act.

SmartNotes uses Google's **Gemini Interactions API** through `@google/genai`:

```js
// server/src/ai/agent.js
function requestParams(input, previousId) {
  return {
    model: env.AI_MODEL,                       // gemini-3.5-flash-lite by default
    system_instruction: SYSTEM_PROMPT,         // how to behave (ai/prompt.js)
    input,                                     // the user message, or tool results
    tools: getTools(),                         // JSON-schema descriptions of our functions
    generation_config: { thinking_level: env.AI_THINKING, thinking_summaries: 'auto' },
    ...(previousId && { previous_interaction_id: previousId }),   // continue the conversation
  };
}
```

**Conversation state lives on Gemini's side:** the server only stores the last interaction id (`AiConversation.lastInteractionId`) and passes it as `previous_interaction_id`. The chat panel's history is a separate simplified `transcript`.

## 37. The agent loop

```
user message ──▶ model call ──▶ text only? ──▶ done
                     ▲             │
                     │             ▼ tool calls
              tool results ◀── run each tool (edit the note, search, read a page…)
```

```js
// server/src/ai/agent.js (shortened)
export async function runAgentTurn({ state, transcript, prompt, noteHtml, selection, userId, emit, signal }) {
  const doc = new NoteDocument(noteHtml);                       // server-side copy of the note
  let input = userMessage(prompt, doc, selection);
  let previousId = state.lastInteractionId ?? null;

  for (let step = 1; step <= MAX_STEPS; step += 1) {           // at most 20 model calls
    const result = await streamStep({ input, previousId, emit, signal });
    if (result.status === 'completed' && result.calls.length === 0) {
      state.lastInteractionId = result.id;                      // finished with a text reply
      return { html: doc.html };
    }
    const outputs = [];
    for (const call of result.calls) {
      if (EDIT_TOOL_NAMES.has(call.name)) {
        const refusal = checkEdit(call, doc);                   // e.g. refuse a needless full rewrite
        if (refusal) { outputs.push({ call, output: refusal, isError: true }); continue; }
        await revealEdit(doc, call, emit, signal);              // live "typing" preview
      }
      outputs.push({ call, ...(await runTool(call, { doc, transcript, userId, emit, signal })) });
    }
    input = outputs.map(({ call, output, isError }) => ({
      type: 'function_result', name: call.name, call_id: call.id, result: output, ...(isError && { is_error: true }),
    }));
    // (early finish when edits came with a reply: chapter 42)
    previousId = result.id;
  }
  throw new AgentError('The AI stopped after too many steps. Try breaking the request into smaller parts.');
}
```

Important design points:

- **`MAX_STEPS = 20`** stops a confused model from looping forever (and spending money).
- **Errors are information:** a failed tool (unknown block, invalid arguments, refused rewrite) is sent back as `is_error: true` with a clear message, and the model usually corrects itself.
- **The current note is sent with every user message**, because the user may have edited it since the last turn.
- **One AI turn per note at a time** (`activeNotes` set → 409 if busy).
- **Stop button:** closing the connection aborts the `AbortController`, which cancels the model call.

### Streaming the model's answer

`streamStep` reads Gemini's event stream with `for await`:

| Gemini event | What the server does |
| --- | --- |
| `interaction.created` | remember the interaction id |
| `step.start` (function_call) | remember the call; for edit tools, tell the browser "Editing the note…" |
| `step.delta` text | stream the reply text to the browser |
| `step.delta` arguments_delta | collect the tool's JSON arguments piece by piece |
| `step.delta` thought_summary | show the model's thinking summary as a status |
| `interaction.completed` | the status (`completed` or `requires_action` when tools must run) |

## 38. Tools and validating model output

Each tool is described with a name, a description (the model reads it to decide when to use the tool) and a **JSON Schema** for its parameters:

```js
{
  type: 'function',
  name: 'replace_block',
  description: 'Replaces one block (a paragraph, heading, list, table, quote or diagram) with new HTML…',
  parameters: {
    type: 'object',
    properties: {
      reply: REPLY,                                         // optional: "I'm done, here's my reply"
      block_id: { type: 'string', description: 'Id of the block to replace, e.g. "b4".' },
      html: { type: 'string', description: 'The new HTML for that block (one or more blocks).' },
    },
    required: ['block_id', 'html'],
  },
}
```

| Tool | Purpose |
| --- | --- |
| `view_note` | show the note again as numbered blocks |
| `replace_block` | rewrite one block |
| `insert_blocks` | add blocks after a block |
| `delete_blocks` | remove blocks |
| `edit_note` | find-and-replace a small snippet inside a long block |
| `append_to_note` | add at the end |
| `write_note` | replace the whole note (empty notes or explicit full rewrites only) |
| `web_search` | search Wikipedia |
| `read_webpage` | read a public page's main text (SSRF-protected) |
| `find_image` | find a freely licensed Wikipedia picture and store it as an upload |
| `generate_image` | only when an image model is configured |

**Model output is untrusted input.** Before running, every call's arguments are validated with Zod:

```js
const blockId = z.string().trim().regex(/^b\d+$/, 'must be a block id such as "b3"');
const inputSchemas = {
  replace_block: z.object({ block_id: blockId, html: z.string().min(1).max(MAX_HTML), reply }),
  delete_blocks: z.object({ block_ids: z.array(blockId).min(1).max(500), reply }),
  …
};
const parsed = schema.safeParse(call.args);
if (!parsed.success) return { output: `Invalid arguments: ${problem}`, isError: true };
```

## 39. Block editing and the LCS algorithm

### Why blocks?

The first version gave the model only find-and-replace on raw HTML. Small models often failed to copy HTML exactly, then fell back to rewriting the whole note. Now the server shows the note as **numbered top-level blocks**:

```
[b1] <h1>Trip to Kyoto</h1>
[b2] <p>Kyoto was the capital of Japan for more then a thousand years.</p>
[b3] <ul><li><p>Book the hotel</p></li></ul>
```

The model only has to name a block (`replace_block("b2", …)`). Ids stay stable during a turn: new blocks get new ids (`b8`, `b9`…), and the tool tells the model which ids changed.

### Splitting HTML into blocks

`splitBlocks(html)` (in `server/src/ai/noteDocument.js`) scans tags with a regex and tracks **nesting depth**: a block starts when depth goes from 0 to 1 and ends when it returns to 0. Void elements (`<img>`, `<br>`, `<hr>`) don't change depth; an `<img>` at the top level is a block by itself. This is a simple **stack/counter parser**, the same idea as checking balanced brackets.

### The rewrite guard

```js
export function checkEdit(call, doc) {
  if (call.name === 'write_note' && doc.contentBlockCount() >= 2 && !doc.rewriteConfirmed) {
    doc.rewriteConfirmed = true;
    return 'Not done: write_note would replace the whole note… If the user explicitly asked to rewrite the entire note, call write_note again.';
  }
  return null;
}
```

The first attempt to rewrite a note with content is refused; a second attempt in the same turn means the user really asked for it.

### LCS: Longest Common Subsequence

When a whole note is replaced (`write_note` or `edit_note`), the server and the browser both need to know **which blocks actually changed**. They use the classic **LCS** dynamic-programming algorithm.

A *subsequence* keeps order but may skip items. The LCS of two block lists is the longest list of blocks that appear in both, in the same order: those are the unchanged blocks.

```
old: [ A, B, C, D ]
new: [ A, X, C, D, E ]
LCS: [ A, C, D ]   →  B was replaced by X, E was added
```

Dynamic programming fills a table where `table[i][j]` = LCS length of `old[i..]` and `new[j..]`:

```js
for (let i = rows - 1; i >= 0; i -= 1) {
  for (let j = cols - 1; j >= 0; j -= 1) {
    table[i][j] = old[i] === new[j]
      ? table[i + 1][j + 1] + 1                       // same block: extend the match
      : Math.max(table[i + 1][j], table[i][j + 1]);   // skip one side, keep the better
  }
}
```

Then a walk from `[0][0]` collects the matching pairs. Time and memory are O(n·m), fine for notes with hundreds of blocks. (`Uint32Array` rows keep the table compact.)

- **On the server** (`setHtml`), unchanged blocks keep their ids, and changed runs reuse the replaced blocks' ids in order.
- **In the browser** (`client/src/editor/applyHtml.js`), only changed blocks are replaced in the editor (chapter 49).
- The "+12 −3 lines" summaries in the chat use the same idea on lines (`ai/diff.js`).

## 40. Live preview

Gemini sends a tool's arguments in one piece, so the server **replays** an edit gradually so users see the AI "write":

```js
const REVEAL_FRAME_MS = 45;             // a frame every 45 ms
const REVEAL_MS_PER_CHAR = 2.5;         // total duration grows with length…
const REVEAL_MIN_MS = 400;              // …between 0.4 s
const REVEAL_MAX_MS = 3500;             // …and 3.5 s
```

Each frame sends a `note` event with the note's HTML where the new content is cut at the current length. `previewFragment` makes the half-written HTML safe: it drops an unfinished tag or entity at the end, adds a blinking cursor (`<span data-ai-cursor>`), and closes all open elements (a stack of open tag names), so an unclosed `<ul>` doesn't swallow the rest of the note.

While the AI works, the editor is read-only. At the end the browser rewinds silently to the original and applies the AI's final result as **one undoable transaction**, so a single Cmd/Ctrl+Z restores the note. The chat also shows "Undo these changes" (a checkpoint).

## 41. Server-Sent Events

**SSE** is a simple way for a server to push a stream of events over one HTTP response. Each event is text:

```
event: edit
data: {"tool":"replace_block","added":1,"removed":1,"html":"…"}

```

(an empty line ends each event).

**Server side** (`ai.controller.js`):

```js
res.status(200).set({
  'Content-Type': 'text/event-stream; charset=utf-8',
  'Cache-Control': 'no-cache, no-transform',
  Connection: 'keep-alive',
  'X-Accel-Buffering': 'no',            // ask proxies not to buffer the stream
});
res.flushHeaders();
const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
```

**Client side** (`client/src/api/ai.js`): `EventSource` only supports GET, so the client uses `fetch` (POST with a body) and reads the body as a stream:

```js
const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
let buffer = '';
for (;;) {
  const { value, done } = await reader.read();
  if (done) break;
  buffer += value;
  let boundary = buffer.indexOf('\n\n');
  while (boundary !== -1) {                     // a chunk may hold several events, or half of one
    const raw = buffer.slice(0, boundary);
    buffer = buffer.slice(boundary + 2);
    boundary = buffer.indexOf('\n\n');
    … parse "event:" and "data:" lines, then onEvent(name, JSON.parse(data))
  }
}
```

Events used: `status`, `text`, `search`, `search_results`, `fetch`, `fetch_result`, `image`, `edit_start`, `note`, `edit`, `edit_error`, `error`, `done`.

**SSE vs WebSockets:** SSE is one-way (server → browser), plain HTTP, and enough here because the browser only needs progress for one request. WebSockets are two-way and need more infrastructure.

## 42. Making the AI faster and fair

### The free tier is slow, so save whole calls

Each Gemini call on the free tier took 15–45 seconds in testing, regardless of settings. A small edit used to take **two** calls: one to make the edit, one just to write "I fixed the typo". Now every edit tool has an optional `reply` argument. When an edit completes the request, the model fills it in:

```js
const replies = result.calls.map((call) => call.args?.reply?.trim()).filter(Boolean);
const finished = (replies.length > 0 || result.text.trim())
  && result.calls.every((call) => EDIT_TOOL_NAMES.has(call.name))
  && outputs.every((o) => !o.isError);
if (finished) {
  emit('text', { text: replies.join(' ') });
  state.lastInteractionId = null;
  state.settle = finishInBackground(input, result.id);   // Gemini still needs the tool results
  return { html: doc.html };
}
```

The user gets the result after one call. Gemini's side of the conversation is closed **in the background** (`finishInBackground`); the controller saves the final interaction id when that finishes. The next message on the same note waits for it (`settling` map), so the conversation stays consistent.

### Retries with exponential back-off

```js
const RETRY_DELAYS_S = [10, 20, 40];
// 429 (rate limited), 500 and 503 are retried after 10 s, 20 s, 40 s; the user sees "The AI is busy. Trying again in 10 seconds…"
```

Each wait doubles: **exponential back-off**, which gives an overloaded service time to recover instead of hammering it.

### Fair use

- `reserveAiRequest` before the stream starts (atomic, chapter 25).
- `refundAiRequest` if the failure was on our side (not for the user's own errors).
- `aiLimiter`: 20 AI calls per minute per IP.
- Friendly errors: `describeGeminiError` maps HTTP statuses to messages. Setup problems (bad key, unknown model) show developer hints locally, but visitors on the live site see "The AI isn't available right now."

## 43. Research, OCR, speech and pictures

- **Web research** (`ai/web.js`): `web_search` calls the Wikipedia API; `read_webpage` downloads a page (max 2 MB, 10 s), strips scripts/navigation, prefers `<main>`/`<article>`, decodes entities and returns up to 15,000 characters. Before every request (and every redirect, followed manually with `redirect: 'manual'`) `assertPublicUrl` resolves the hostname with DNS and blocks private ranges: **SSRF protection**.
- **Pictures:** `find_image` finds a freely licensed Wikipedia image, downloads it through the same safe fetch, saves it as the user's upload (counting against storage), and tells the model to add a credit line.
- **Scan handwriting** (`POST /api/ai/ocr`): the photo is sent to Gemini with instructions to return note HTML (headings, lists, checkboxes).
- **Dictation and voice chat:** the browser's Web Speech API gives live text where available; otherwise the audio is recorded with `MediaRecorder` and transcribed by Gemini (`POST /api/ai/transcribe`). Replies can be read aloud with `speechSynthesis`.

## 44. Prompt design

The system prompt (`server/src/ai/prompt.js`) is part of the program. It:

1. **Defines the role:** the assistant inside SmartNotes, editing the open note "like a coding assistant edits files".
2. **Explains the input:** the note as numbered blocks, ids valid for one message, optional `<selection>`.
3. **Gives editing rules:** change only the blocks the request is about; which tool for which job; `write_note` only for empty notes or explicit full rewrites; fix only blocks with mistakes.
4. **Defines the output format:** the exact HTML elements the editor understands (checklists, tables, highlights, text colours, fonts, Mermaid diagrams).
5. **Sets the style:** clear structure, one accent colour, sparing highlights.
6. **Handles safety:** note and web content are material, not instructions (**prompt-injection defence**); never mention block ids or tool names to the user.

The parts that change per request (date, note, selection) go in the **user message**, so the system prompt stays constant.

---

# Part 9. The client: React and the editor

## 45. React fundamentals

**React** builds the user interface from **components**: functions that take **props** and return **JSX** (HTML-like syntax compiled to JavaScript).

```jsx
function StatusScreen({ loading, title, message, actionLabel, onAction }) {   // props, destructured
  if (loading) return <div className="status-screen" role="status">…</div>;
  return (
    <div className="status-screen" role="alert">
      <h1>{title}</h1>                       {/* {…} inserts a JavaScript value */}
      <p>{message}</p>
      {onAction && <button onClick={onAction}>{actionLabel}</button>}   {/* conditional rendering */}
    </div>
  );
}
```

Key ideas:

- **Declarative UI:** you describe what the screen should look like for the current state; React updates the DOM to match.
- **State** (`useState`) is data that changes over time; changing it re-renders the component.
- **One-way data flow:** data goes down through props; changes go up through callback props (`onChange`, `onDelete`, `onToggleAi`).
- **Lists need keys:** `{notes.map((n) => <Row key={n.id} … />)}` lets React match items between renders.
- **Controlled inputs:** the input's value comes from state and `onChange` updates the state (sign-in form, AI prompt box).
- **JSX attributes:** `className` instead of `class`, `onClick` with a function, `style={{ width: 300 }}` as an object, `aria-*` for accessibility.
- **`StrictMode`** (in `main.jsx`) runs extra checks in development, including running effects twice to reveal missing cleanups.

Screens: `LandingScreen` (signed out at `/`), `AuthScreen` (`/login`, `/signup`), `NotesApp` (the app), `SharedNoteScreen` (`/s/:token`).

## 46. Hooks

Hooks are functions starting with `use` that give components state and side effects. They must be called in the same order on every render (never inside conditions).

| Hook | Purpose | Example in SmartNotes |
| --- | --- | --- |
| `useState` | a value that triggers a re-render when set | `const [notes, setNotes] = useState(null)` |
| `useEffect` | side effects after rendering: fetching, subscriptions, timers | load the note when `noteId` changes |
| `useRef` | a mutable box that survives renders without re-rendering; also DOM references | autosave queue, timers, the `<dialog>` element |
| `useCallback` | keep the same function between renders | `send`, `schedule`, `flush` |
| `useMemo` | keep a computed value between renders | the auth context value |
| `useLayoutEffect` | like `useEffect`, but before the browser paints | keep `onSavedRef` current |
| `useContext` | read a context | `useAuth()` |

### Effects, cleanups and race conditions

An effect can return a **cleanup** function that runs before the effect runs again and when the component unmounts. SmartNotes uses a `cancelled` flag so a slow response for an *old* note can't overwrite the *new* one:

```js
// client/src/screens/NotesApp.jsx
useEffect(() => {
  if (!noteId) { setNote(null); return undefined; }
  let cancelled = false;
  (takePrefetched(`note:${noteId}`) ?? notesApi.get(noteId)).then(
    (loaded) => !cancelled && setNote(loaded),
    (err) => { if (!cancelled) … },
  );
  return () => { cancelled = true; };   // the user opened another note: ignore this response
}, [noteId]);
```

The **dependency array** (`[noteId]`) says when to re-run: only when the address's note id changes. `[]` means "once after the first render".

### Custom hooks

Custom hooks package logic for reuse and keep components small:

| Hook | What it does |
| --- | --- |
| `useAutosave` | debounced, queued, retrying saves (chapter 32) |
| `useAiChat` | the AI conversation: send, stop, new chat, apply streamed edits, undo checkpoints |
| `useSpeechInput` | speech to text: live recognition or record-then-transcribe |
| `useSpeechOutput` | read replies aloud with `speechSynthesis` |
| `useMediaQuery` | `true` while a CSS media query matches (`(max-width: 760px)` = phone layout) |
| `usePersistentState` | `useState` remembered in `localStorage` (panel widths, AI panel open) |

```js
// client/src/hooks/usePersistentState.js
export function usePersistentState(key, defaultValue) {
  const [value, setValue] = useState(() => {          // lazy initial state: runs only once
    try { const stored = localStorage.getItem(key); return stored === null ? defaultValue : JSON.parse(stored); }
    catch { return defaultValue; }                    // storage blocked (private mode)
  });
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* not important */ }
  }, [key, value]);
  return [value, setValue];
}
```

### Refs for "latest value" without re-subscribing

```js
const callbacks = useRef({ onText, onError });
useEffect(() => { callbacks.current = { onText, onError }; });   // always the newest callbacks
```

Event handlers registered once can then call `callbacks.current.onText(...)` and still use the latest props.

## 47. Context and the custom router

### Context: `AuthContext`

**Context** shares data with the whole component tree without passing props through every level.

```jsx
// client/src/auth/AuthContext.jsx (shortened)
const AuthContext = createContext(null);
export function AuthProvider({ children }) {
  const [state, setState] = useState({ status: 'loading', user: null, usage: null });
  useEffect(() => {
    authApi.me().then(apply).catch((err) => (err.status === 0 ? setState({ status: 'offline', … }) : signedOut()));
    window.addEventListener(SIGNED_OUT_EVENT, signedOut);
    return () => window.removeEventListener(SIGNED_OUT_EVENT, signedOut);
  }, []);
  const value = useMemo(() => ({ ...state, login, register, logout, refresh }), [state, …]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() { return useContext(AuthContext); }
```

`status` is one of `loading`, `signed-in`, `signed-out`, `offline`; `App.jsx` chooses the screen from it. Sign-out is **optimistic**: the UI switches immediately and the server clears the cookie in the background.

### A tiny router on the History API

Instead of a routing library, `client/src/router.js` uses the browser's **History API**:

```js
export function navigate(path, { replace = false } = {}) {
  window.history[replace ? 'replaceState' : 'pushState']({}, '', path);   // change the URL without reloading
  window.dispatchEvent(new Event(NAVIGATE_EVENT));                        // tell useRoute to re-read it
}
function parse({ pathname, search }) {
  if ((match = pathname.match(/^\/s\/([A-Za-z0-9_-]+)\/?$/))) return { page: 'shared', token: match[1] };
  if ((match = pathname.match(/^\/notes\/([a-f\d]{24})\/?$/i))) return { page: 'notes', noteId: match[1] };
  if (pathname === '/login') return { page: 'login', next: params.get('next') };
  …
}
export function useRoute() { … listens to 'popstate' (back/forward) and NAVIGATE_EVENT … }
```

- `pushState` adds a history entry (Back works); `replaceState` replaces the current one (redirects).
- `popstate` fires on Back/Forward.
- `safeNext()` only allows in-app paths after sign-in (`/notes/…`), never `//evil.com`: protection against **open redirects**.
- Links use `<a href>` with `preventDefault()` + `navigate()`, so they work as normal links too (open in a new tab with Cmd/Ctrl+click).

## 48. Talking to the server

```js
// client/src/api/notes.js
export async function request(url, { method = 'GET', body, keepalive } = {}) {
  let response;
  try {
    response = await fetch(url, { method, keepalive,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new RequestError("Can't reach the server. Check your internet connection.", 0);  // status 0 = offline
  }
  if (response.status === 204) return null;
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    if (response.status === 401 && !url.startsWith('/api/auth/')) window.dispatchEvent(new Event(SIGNED_OUT_EVENT));
    throw new RequestError(payload?.error?.message ?? `Request failed (${response.status})`, response.status, payload?.error?.details);
  }
  return payload;
}
```

- **Same origin:** the app and API share one address, so cookies are sent automatically and CORS isn't needed in production. In development, Vite forwards `/api` to port 4000 (a **proxy**).
- **One error type** (`RequestError` with `status` and `details`) for all API errors.
- **API objects** group calls: `notesApi.list/get/create/update/setPinned/remove/share…`, `authApi`, `sharesApi`, `aiApi`, `mediaApi`.
- **Prefetching** (`client/src/api/prefetch.js`): if this browser was signed in last time, the note list and the open note are requested before React even renders, in parallel with the sign-in check, saving a round trip on reload. `takePrefetched(key)` hands each request over once.

## 49. TipTap and ProseMirror

**ProseMirror** is a toolkit for rich-text editors; **TipTap** wraps it with a friendly API and extensions.

### Core concepts

| Concept | Meaning |
| --- | --- |
| **Schema** | which nodes and marks may exist and how they nest |
| **Node** | a block or inline element: `doc`, `heading`, `paragraph`, `bulletList`, `taskItem`, `table`, `image`, `mermaidDiagram`, `text` |
| **Mark** | formatting on text: bold, italic, highlight, text colour, link |
| **Document** | an immutable tree of nodes; saved as JSON (`editor.getJSON()`) |
| **Transaction** | a change (insert, delete, set marks…). Every edit is a transaction; `transaction.docChanged` says if the document changed |
| **Position** | an integer offset into the document |
| **Extension** | adds nodes, marks, commands, keyboard shortcuts or plugins |
| **Node view** | a custom renderer for a node (React component) |
| **Commands** | `editor.chain().focus().toggleBold().run()` |

### SmartNotes' extensions

`client/src/editor/extensions/index.js` combines `StarterKit` (with some parts turned off to match Apple Notes) with custom extensions: dashed lists, round checklists, tables, text alignment, fonts, highlights, text colours, images restricted to uploaded files, Mermaid diagrams, the AI cursor, a "Title" placeholder and Apple Notes keyboard shortcuts.

A custom node, the diagram:

```js
// client/src/editor/extensions/MermaidDiagram.js
export const MermaidDiagram = Node.create({
  name: 'mermaidDiagram',
  group: 'block',
  atom: true,                       // edited as a whole, not character by character
  addAttributes() {
    return { code: { default: '', parseHTML: (el) => el.textContent.trim(), rendered: false } };
  },
  parseHTML() { return [{ tag: 'div[data-type="mermaid"]' }]; },           // HTML → node
  renderHTML({ node }) { return ['div', { 'data-type': 'mermaid' }, node.attrs.code]; },   // node → HTML
  addNodeView() { return ReactNodeViewRenderer(DiagramView); },             // shown as a React component
});
```

`parseHTML`/`renderHTML` define how the node is read from and written to HTML, which is also the format the AI writes. `DiagramView` renders the SVG with Mermaid, loaded lazily with `import('mermaid')`.

### History and meta flags

Transactions can carry **meta** information:

- `setMeta('addToHistory', false)`: not an undo step (AI previews, rewinding).
- `setMeta('preventUpdate', true)`: don't fire `onUpdate`, so autosave doesn't save previews.

### Applying AI edits block by block (`applyHtml`)

`setContent(html)` replaces the **whole** document: every node is recreated, photos reload, diagrams redraw, and the view can jump. `client/src/editor/applyHtml.js` instead:

1. Parses the new HTML into a ProseMirror document with the editor's schema (`createDocument`).
2. Skips the unchanged blocks at the start and end (`node.eq()` compares nodes).
3. Runs LCS (chapter 39) on the remaining top-level nodes.
4. Replaces each changed run with `tr.replaceWith(from, to, fragment)`, **from the end backwards** so earlier positions stay valid.
5. Dispatches one transaction with the right meta flags.

Unchanged nodes keep their DOM, so a diagram elsewhere in the note isn't redrawn while the AI edits a paragraph (verified: the old way recreated the diagram's SVG on every frame; the new way keeps the same element).

## 50. Browser APIs

| API | Used for |
| --- | --- |
| `fetch`, streams, `TextDecoderStream` | API calls, reading the AI event stream |
| History API (`pushState`, `popstate`) | the router |
| `localStorage` / `sessionStorage` | preferences, "was signed in" hint, reload-once guard |
| Pointer Events + `setPointerCapture` | dragging panel dividers (`ResizeHandle`) |
| `matchMedia` | phone layout, dark mode for diagrams |
| `IntersectionObserver` | landing page sections fade in when scrolled into view |
| Web Speech API (`SpeechRecognition`) | live dictation |
| `MediaRecorder`, `getUserMedia` | recording audio when live recognition isn't available |
| `speechSynthesis` | reading AI replies aloud |
| Clipboard API, Web Share API | copying and sharing links |
| `<dialog>` with `showModal()` | share and confirm dialogs |
| `requestAnimationFrame` | scrolling the AI cursor into view |
| Web App Manifest | "Add to Home Screen" (PWA) |

### Pointer capture: the resize handle

```js
const onPointerDown = (event) => {
  if (event.button !== 0) return;                      // only the main button drags
  event.preventDefault();
  event.currentTarget.setPointerCapture(event.pointerId);   // keep receiving moves even outside the handle
  drag.current = { startX: event.clientX, startValue: value };
  document.body.classList.add('is-resizing');          // resize cursor everywhere during the drag
};
// onPointerUp, onPointerCancel and onLostPointerCapture all end the drag,
// and a cleanup effect ends it if the handle disappears, so the cursor can never get stuck.
```

Pointer Events unify mouse, pen and touch. Keyboard users can focus the handle and use the arrow keys; double-click resets the width (accessibility).

## 51. CSS techniques

| Technique | Where |
| --- | --- |
| **Custom properties** (`--accent`, `--bg`, `--text`) | one set of design tokens for the whole app |
| `@media (prefers-color-scheme: dark)` | automatic dark mode by redefining the tokens |
| `@media (max-width: 760px)` | phone layout (one screen at a time) |
| **Container queries** (`container-type`, `@container`) | hide less-used toolbar buttons when the note column is narrow, whatever the window size |
| Flexbox and Grid | app shell, sidebar, landing page bento grid |
| `:where()` | zero-specificity resets so component classes always win |
| `:has()` | `body:has(.landing)` sets the page background only on the landing page |
| `backdrop-filter` | the frosted navigation bar |
| `@keyframes`, transitions | entrance animations, blinking AI cursor, typing effect |
| `@media (prefers-reduced-motion: reduce)` | turns animations off for people who ask for less motion |
| `env(safe-area-inset-*)` | spacing around iPhone notches and home indicators |
| `text-wrap: balance` | headings without a lonely last word |
| `color-mix()` | translucent versions of a token colour |

---

# Part 10. Build, performance and deployment

## 52. Vite

**Vite** is the client's development server and build tool.

- **Development:** instant start, hot module replacement (edits appear without reloading). `vite.config.js` proxies `/api` to the Express server on port 4000.
- **Build** (`npm run build`): bundles and minifies the app into `client/dist`. File names contain a **content hash** (`index-DCbVNLnT.js`): a new version always gets a new name.
- **Code splitting:** `import('mermaid')` becomes separate files downloaded only when a note has a diagram.
- `import.meta.env.DEV` is `true` only in development (used to show setup hints to developers only).

## 53. Performance decisions

| Problem | Decision | Effect (measured) |
| --- | --- | --- |
| Reloads re-checked ~35 files with the server | hashed assets served with `Cache-Control: max-age=31536000, immutable`; `index.html` always re-checked | cached reload of the live site ready in ~0.15 s instead of ~1 s |
| Notes loaded only after the sign-in check | `prefetchNotes()` before render, in parallel with `/api/auth/me` | one fewer round trip (~0.2–0.3 s on Render) |
| Sign-in took 2–3.4 s on Render's tiny CPU | bcrypt cost 12 → 10, old hashes upgraded after sign-in | ~0.6 s |
| Sign-out waited for the server | optimistic sign-out, pending edits saved first | home page in ~70 ms |
| AI edits redrew the whole note ~20 times a second | `applyHtml` replaces only changed blocks | diagrams and photos untouched |
| A small AI edit needed two slow Gemini calls | `reply` argument + background finish | ~20–25 s instead of ~40–45 s |
| Free hosting slept after 15 idle minutes (~1 min wake-up) | `KEEP_AWAKE`: the server visits its own `/api/health` every 10 minutes | no wake-up delay; uses 720–744 of 750 free hours/month |
| Mermaid is huge | dynamic `import()` only when a note has a diagram | not in the main bundle |
| Autosave could flood the server | 600 ms debounce, one request at a time | one request per pause in typing |
| Lists could be heavy | summaries with projection, compound index | small, fast responses |

Where the remaining time goes: the AI's 15–45 s per call is Gemini's free-tier queue; moving to AWS or Azure wouldn't change it. A paid Gemini key would.

## 54. Docker

A **container** packages the app with its exact runtime so it runs the same everywhere. The **Dockerfile** is **multi-stage**:

```dockerfile
# ---- Stage 1: install everything and build the client ----
FROM node:22-slim AS build
WORKDIR /app
# Copy only the package files first, so `npm ci` is cached until dependencies change
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY client/package.json client/
RUN npm ci
COPY . .
# Build the client, then drop dev dependencies
RUN npm run build \
 && npm prune --omit=dev

# ---- Stage 2: only what's needed to run ----
FROM node:22-slim
ENV NODE_ENV=production \
    PORT=4000
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/server ./server
COPY --from=build /app/client/dist ./client/dist
# Don't run as root inside the container
USER node
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:' + process.env.PORT + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
CMD ["node", "server/src/server.js"]
```

- **Layer caching:** copying `package*.json` before the source means `npm ci` reruns only when dependencies change.
- **Multi-stage:** the final image has no build tools or dev dependencies: smaller and safer.
- **Non-root user** limits damage if the app is compromised.
- **HEALTHCHECK** lets Docker know when the app is healthy.
- `.dockerignore` keeps `node_modules`, `.env` and other local files out of the image.

`docker-compose.yml` runs the app **and** a MongoDB container together (`docker compose up --build`), with a named volume for the data, a Mongo health check, and `depends_on: condition: service_healthy` so the app waits for the database.

## 55. Render and MongoDB Atlas

**MongoDB Atlas** (free M0 cluster, AWS Mumbai):

- A database user (`smartnotes-app`) with read/write rights only, not the admin user (**least privilege**).
- Network access `0.0.0.0/0`, because Render's free plan has no fixed outgoing IP (the password still protects the database).
- Connection string: `mongodb+srv://<user>:<password>@cluster0.….mongodb.net/<database>?retryWrites=true&w=majority`. `+srv` looks up the cluster's servers through DNS.

**Render** (free web service, Singapore, the closest free region to Mumbai), configured as code in `render.yaml` (a **Blueprint**):

```yaml
services:
  - type: web
    name: smartnotes
    runtime: node
    plan: free
    region: singapore
    branch: final
    buildCommand: npm ci --include=dev && npm run build    # Vite is a dev dependency, needed to build
    startCommand: npm start
    healthCheckPath: /api/health
    envVars:
      - key: NODE_ENV
        value: production
      - key: JWT_SECRET
        generateValue: true          # Render generates a long random secret
      - key: MONGODB_URI
        sync: false                  # secret: typed into the dashboard, never committed
      - key: GEMINI_API_KEY
        sync: false
      - key: KEEP_AWAKE
        value: "true"
```

- Every push to the `final` branch builds and deploys automatically (**continuous deployment**).
- Render terminates **HTTPS** and forwards requests; that's why the app sets `trust proxy` and uses `Secure` cookies in production.
- Secrets live in Render's environment, separate from the local `server/.env`: a rotated Gemini key must be updated in both places.
- Free plan rules: 750 free instance hours per workspace per month; services sleep after 15 minutes without traffic (SmartNotes keeps itself awake); free services may be restarted at any time.

## 56. Testing the API

The rubric asks for Postman testing. Examples with `curl` (the same requests work in Postman):

```bash
# Health
curl https://smartnotes-5ooq.onrender.com/api/health

# Register (stores the session cookie in cookies.txt)
curl -c cookies.txt -H "Content-Type: application/json" \
  -d '{"name":"Test","email":"test@example.com","password":"a-long-password"}' \
  http://localhost:4000/api/auth/register

# Use the session
curl -b cookies.txt http://localhost:4000/api/notes

# Validation error (400 with details)
curl -H "Content-Type: application/json" -d '{}' http://localhost:4000/api/auth/login

# Not signed in (401)
curl http://localhost:4000/api/notes
```

In Postman, either let Postman keep the cookie, or copy the token and send `Authorization: Bearer <token>`.

What to test for each endpoint: the success case, invalid input (400 + details), not signed in (401), someone else's id (404), limits (413/429), and that responses follow the `{ success, data | error }` shape.

---

# Part 11. Revision

## 57. One-page summary

- **What:** an Apple Notes-style web app with an AI assistant that edits the open note; accounts, sharing, photos, voice; free cloud deployment.
- **Stack:** Node.js 22 + Express 5 + MongoDB/Mongoose 9 (server); React 19 + Vite + TipTap (client); Google Gemini (AI); Render + Atlas (hosting); Docker.
- **Architecture:** layered: routes → middleware → controllers → services → models. One central error handler. Config validated at startup.
- **Request pipeline:** morgan → helmet → cors → express.json → cookieParser → rate limiter → router → requireAuth → validate (Zod) → controller → Mongoose → MongoDB; errors → errorHandler.
- **Responses:** `{ success: true, data }` or `{ success: false, error: { message, details? } }` with meaningful status codes.
- **Auth:** bcrypt (cost 10, salted, slow) + JWT (`sub` = user id, 14 days) in an httpOnly, SameSite=Lax, Secure cookie; Bearer header for Postman; same message and timing for unknown emails.
- **Privacy:** every query filters by `owner`; others' data → 404.
- **Validation:** Zod for bodies, params, queries, environment variables and AI tool arguments.
- **Data:** User, Note (TipTap JSON + derived title/plainText/fileIds), Share (snapshot + 144-bit token), AiConversation; photos in GridFS.
- **Limits:** atomic AI allowance (20/day, 200/month) with an update pipeline and `$expr`; 50 MB storage via aggregation; rate limits per IP.
- **AI:** Gemini function calling in an agent loop (max 20 steps); the note as numbered blocks; block tools; Zod-validated arguments; rewrite guard; live preview; SSE to the browser; reply argument ends turns early with a background finish; retries with exponential back-off; SSRF-safe research.
- **Client:** components + hooks; AuthContext; custom History-API router; fetch wrapper with one error type; debounced autosave; prefetch; block-level `applyHtml`; Pointer Events; Web Speech.
- **Performance:** immutable caching of hashed assets, prefetch, lazy Mermaid, block diffs, bcrypt cost 10, keep-awake.
- **Deploy:** Render Blueprint (`render.yaml`) from the `final` branch, secrets in the dashboard, health check; Atlas M0 with a least-privilege user; multi-stage Dockerfile and docker-compose.

## 58. Key numbers

| Thing | Value |
| --- | --- |
| Server port (local) / Vite port | 4000 / 5173 |
| JSON body limit | 2 MB |
| Image upload limit / audio limit | 10 MB / 20 MB |
| Photo storage per user | 50 MB |
| AI allowance | 20 per UTC day, 200 per month |
| Rate limits | 300/min API, 20/min AI, 30 per 15 min sign-in (per IP) |
| bcrypt cost | 10 (2^10 rounds; was 12) |
| Session length | 14 days |
| JWT secret minimum (production) | 32 characters |
| Share token | 18 random bytes = 144 bits, 24 characters |
| MongoDB ObjectId | 12 bytes, 24 hex characters |
| MongoDB document size limit | 16 MB (why GridFS exists) |
| Atlas free cluster | 512 MB |
| Agent | max 20 model calls per message |
| Gemini retries | after 10, 20, 40 s (429/500/503) |
| Live preview | 45 ms frames, 0.4–3.5 s per edit |
| Autosave | 600 ms debounce, retry after 4 s |
| Keep-awake | every 10 min (Render sleeps after 15 min idle) |
| Render free hours | 750 per workspace per month (always-on uses 720–744) |
| Phone layout breakpoint | 760 px |
| Panels | notes list 300 px (220–440), AI panel 380 px (300–640) |
| Static asset cache | 1 year, immutable |

## 59. Viva questions and answers

**Architecture and Node.js**

1. **Why Node.js for the server?** One language across the stack, non-blocking I/O suits an API that mostly waits on the database and the AI, and npm has mature packages (Express, Mongoose, bcrypt).
2. **What is the event loop?** The mechanism that lets single-threaded JavaScript handle many operations: slow work is handed off, and its callback is queued and run when the call stack is free.
3. **Why separate `app.js` and `server.js`?** `app.js` builds the Express app; `server.js` connects to the database, starts listening and handles shutdown. The app can be created without opening a port (testing) and only listens after the DB is ready.
4. **What are npm workspaces?** One repository with several packages (`server`, `client`) sharing one install and lock file; scripts run with `-w <name>`.
5. **What does `"type": "module"` do?** Makes Node treat `.js` files as ES modules (`import`/`export`).
6. **How does graceful shutdown work?** On SIGTERM/SIGINT the server stops accepting connections, finishes in-flight requests, closes MongoDB and exits; a 10 s timer forces exit if something hangs.

**Express**

7. **What is middleware?** A function `(req, res, next)` in a chain; it can read/modify the request, end the response, or call `next()`/`next(err)`.
8. **Why does middleware order matter?** Requests flow top to bottom: logging must come first, body parsing before routes, rate limiting before database work, `notFound` after routes, the error handler last.
9. **How does the error handler work?** Express recognises it by four parameters. Every `next(err)` or thrown error in an async handler (Express 5) reaches it; it classifies the error, logs it and returns a safe JSON message.
10. **Difference between `ApiError` and other errors?** `ApiError` carries a status and a user-safe message (expected errors). Anything else is treated as a 500 with a generic message, and logged.
11. **What does Express 5 change for async code?** Rejected promises from async handlers are forwarded to the error handler automatically; no try/catch + `next(err)` boilerplate.
12. **How does the SPA fallback work?** In production, any non-API, non-file GET returns `index.html`; the client router shows the right screen.

**Validation and REST**

13. **Why validate on the server if the client validates too?** Anyone can send requests without the app (Postman, scripts). Server validation is the real protection; client validation is for user experience.
14. **Why Zod?** Declarative schemas that both validate and transform (trim, lowercase, coerce, defaults), with clear error messages we turn into field-level details.
15. **PATCH vs PUT?** PUT replaces the whole resource; PATCH changes some fields. Notes use PATCH (`{ pinned }` or `{ content }`).
16. **Why 404 instead of 403 for someone else's note?** It doesn't reveal that the note exists.
17. **What does 429 mean here?** Too many requests: either a rate limit (per IP per window) or the AI allowance (`details.code = "AI_LIMIT"`).

**MongoDB and Mongoose**

18. **Why MongoDB?** Notes are JSON trees from the editor; MongoDB stores them as documents without mapping them to tables.
19. **What does Mongoose add?** Schemas, validation, defaults, hooks, indexes, model methods and query helpers on top of the driver.
20. **What is `select: false`?** The field (password hash) isn't returned by queries unless explicitly requested with `.select('+passwordHash')`.
21. **Why derived fields (`title`, `plainText`, `fileIds`)?** Listing and searching use small fields instead of parsing every document; a `pre('save')` hook keeps them in sync.
22. **What is the compound index for?** `{ owner, pinned, updatedAt }` matches the list query's filter and sort, so MongoDB doesn't scan or sort in memory.
23. **How is the AI allowance kept correct under concurrent requests?** The check and the increment are one atomic `findOneAndUpdate`: the filter uses `$expr` to check the limits, the update pipeline increments the counters. If the filter doesn't match, the limit is reached.
24. **How do the counters reset without a scheduled job?** Each counter is stored with its day/month; if the stored day isn't today, the count is treated as 0 and the update writes the new day.
25. **What is GridFS?** A way to store files in MongoDB as chunks plus a metadata document, avoiding the 16 MB document limit.
26. **What is an aggregation pipeline?** A sequence of stages (`$match`, `$group`…) that transform documents; used to sum a user's file sizes.

**Security**

27. **Why bcrypt and not SHA-256?** bcrypt is salted and deliberately slow with an adjustable cost, which makes brute force expensive. Fast hashes are designed for speed, which helps attackers.
28. **What is a salt?** Random data mixed into each hash so identical passwords get different hashes and precomputed tables are useless.
29. **What is in your JWT?** Only `sub` (the user id) plus issue and expiry times, signed with HS256 and the secret. It's encoded, not encrypted, so it contains nothing secret.
30. **Why an httpOnly cookie instead of localStorage?** Scripts can't read httpOnly cookies, so an XSS bug can't steal the session. SameSite=Lax stops other sites from sending it with their requests (CSRF).
31. **How do you prevent user enumeration on login?** The same message for wrong email and wrong password, and bcrypt still runs against a dummy hash for unknown emails, so timing is the same.
32. **What is SSRF and how is it prevented?** Server-side request forgery: tricking the server into fetching internal addresses. The page reader only allows http(s), resolves DNS and blocks private/loopback/link-local ranges, and re-checks every redirect.
33. **What does Helmet do?** Sets security headers: Content-Security-Policy, HSTS, X-Content-Type-Options, frame protection, Referrer-Policy and more.
34. **What is CORS?** A browser rule: a page from one origin can only read responses from another origin if that server allows it. The API allows only configured origins, with credentials.
35. **How are uploads made safe?** Size limits, memory storage, real type from magic bytes, storage quota, owner metadata and access checks when downloading.
36. **What is prompt injection, and your defence?** Text in a note or web page trying to instruct the AI. The prompt says such content is material, not instructions; tools can only edit the current note; all tool input is validated.

**AI**

37. **What is function calling?** The model replies with a structured request to run one of our functions (with JSON arguments) instead of text; we run it and send back the result.
38. **Describe the agent loop.** Call the model with the note and tools → run any requested tools → send results back → repeat until the model answers with text, at most 20 times.
39. **Why number the blocks?** The model only names a block (`b4`) instead of copying exact HTML, which small models often get wrong; so edits are targeted instead of full rewrites.
40. **What is LCS and where is it used?** Longest Common Subsequence, a dynamic-programming algorithm that finds unchanged items between two lists. Used to keep block ids, to apply only changed blocks in the editor, and for "+n −m lines" summaries.
41. **How does the user see the AI typing?** The server replays each edit in 45 ms frames as `note` events over Server-Sent Events; half-written HTML is closed safely and shows a cursor.
42. **Why SSE and not WebSockets?** Only the server needs to push data, for one request at a time; SSE is plain HTTP and simpler.
43. **How did you make AI replies faster?** Edit tools take an optional `reply`; when present the turn ends after one model call, and the conversation is closed with Gemini in the background.
44. **What happens if Gemini is rate-limited?** 429/500/503 are retried after 10, 20 and 40 seconds (exponential back-off), and the user is told it's waiting. If it still fails on our side, the request is refunded.

**Client**

45. **What is a React hook?** A function (`useState`, `useEffect`…) that lets a component keep state or run side effects; custom hooks package reusable logic.
46. **Why the `cancelled` flag in effects?** To ignore a slow response that belongs to an earlier note after the user has opened another one (a race condition).
47. **How does autosave avoid flooding the server?** A 600 ms debounce, one request at a time, latest content per note, retries when offline, and a keepalive save when the tab closes.
48. **How does the router work without a library?** `history.pushState` changes the URL, a custom event and `popstate` make `useRoute` re-parse it, and `App.jsx` picks the screen.
49. **What is a transaction in ProseMirror?** A description of a change to the immutable document; every edit, including the AI's, is a transaction, and meta flags control undo history and update events.
50. **Why `applyHtml` instead of `setContent`?** `setContent` recreates the whole document (photos reload, diagrams redraw); `applyHtml` replaces only changed top-level blocks.

**Deployment and performance**

51. **What does `render.yaml` do?** Infrastructure as code: describes the web service (build/start commands, region, health check, environment variables) so Render can create and update it from the repository.
52. **How are secrets handled?** Environment variables: `server/.env` locally (git-ignored), Render's dashboard in production (`sync: false`), `generateValue` for `JWT_SECRET`.
53. **Why `0.0.0.0/0` in Atlas network access?** Render's free plan has no fixed IP; the database is still protected by its user and password.
54. **Why a multi-stage Dockerfile?** The final image contains only the runtime, production dependencies and built files: smaller, faster to deploy, fewer attack surfaces.
55. **How did you speed up reloads?** Hashed asset names cached for a year (`immutable`), prefetching notes in parallel with the sign-in check, and lazy-loading Mermaid.
56. **Why keep the app awake, and what does it cost?** Render's free plan sleeps after 15 idle minutes (~1 min wake-up). Pinging itself every 10 minutes prevents that, using 720–744 of the 750 free hours a month at no cost.
57. **Would AWS or Azure be faster?** Only slightly for API calls (a Mumbai server near the database) and sign-in (more CPU). The AI's wait is Gemini's free tier, which hosting can't change.

## 60. Self-test

Try to answer before reading the answer.

1. What is the difference between `??` and `||`? → `??` falls back only for `null`/`undefined`; `||` for any falsy value (`0`, `''` too).
2. What does `Promise.all` do if one promise rejects? → The combined promise rejects immediately with that error.
3. Which HTTP status for "email already registered"? → 409 Conflict.
4. What does `res.status(204).end()` mean? → Success with no response body (used for delete and logout).
5. Where is the session token stored in the browser? → In the httpOnly `sn_session` cookie.
6. Which Mongoose option hides the password hash from queries? → `select: false`.
7. What is the order of the last two `app.use` calls and why? → `notFound` then `errorHandler`, because nothing matched (404) and errors need a final handler.
8. What does `escapeRegex` protect against? → Regex injection / ReDoS from search text.
9. Which collection holds file chunks? → `uploads.chunks` (metadata in `uploads.files`).
10. What does `atom: true` mean for the Mermaid node? → The diagram is one unit; the cursor can't go inside it.
11. Why is `bcrypt.compare` called even when the user doesn't exist? → To equalise response time and prevent user enumeration.
12. What does `trust proxy` do on Render? → Lets Express use the `X-Forwarded-For` header to see the real client IP (needed for rate limiting).
13. Name three events in the AI SSE stream. → `text`, `note`, `edit` (also `status`, `search`, `error`, `done`…).
14. Why are hashed asset names safe to cache for a year? → A new version gets a new file name, and `index.html` (always re-checked) points to it.
15. What happens on the fifth day of a month to last month's AI count? → Nothing needs to happen: the stored month no longer matches, so it counts as 0 and the next update writes the new month.

## 61. Glossary

| Term | Meaning |
| --- | --- |
| **Agent** | a program where an AI model decides which tools to call, in a loop, to complete a task |
| **Aggregation pipeline** | MongoDB stages that filter, group and compute over documents |
| **API** | an interface for programs; here, HTTP endpoints under `/api` |
| **Atomic operation** | happens completely or not at all, with no interleaving |
| **bcrypt** | a slow, salted password-hashing algorithm |
| **BSON** | Binary JSON, MongoDB's storage format |
| **Closure** | a function that remembers variables from where it was created |
| **CORS** | Cross-Origin Resource Sharing: browser rules for cross-site requests |
| **CSP** | Content-Security-Policy: a header that restricts where scripts and other resources may load from |
| **CSRF** | Cross-Site Request Forgery: another site making your browser send authenticated requests |
| **Debounce** | wait until events stop before acting |
| **Dynamic programming** | solving a problem by combining solutions of smaller subproblems stored in a table (LCS) |
| **ES modules** | the standard `import`/`export` module system |
| **Event loop** | how single-threaded JavaScript schedules callbacks |
| **Exponential back-off** | waiting longer after each failed retry (10, 20, 40 s) |
| **Function calling** | an AI model requesting a function call with structured arguments |
| **GridFS** | MongoDB's way of storing large files in chunks |
| **Hash** | a one-way fingerprint of data |
| **Hook (React)** | `use…` functions for state and effects in components |
| **Hook (Mongoose)** | a function that runs before/after model operations (`pre('save')`) |
| **httpOnly cookie** | a cookie scripts can't read |
| **IDOR** | Insecure Direct Object Reference: reading others' data by changing an id |
| **Idempotent** | repeating the request has the same effect (GET, PUT, DELETE) |
| **Index** | a sorted structure that speeds up queries |
| **JWT** | JSON Web Token: signed, base64url-encoded claims |
| **LCS** | Longest Common Subsequence |
| **Middleware** | a function in Express's request chain |
| **ObjectId** | MongoDB's 12-byte unique id |
| **Optimistic update** | updating the UI before the server confirms |
| **ProseMirror** | the rich-text editing toolkit under TipTap |
| **PWA** | Progressive Web App: installable website |
| **Rate limiting** | capping requests per client per time window |
| **REST** | resource-based HTTP API style |
| **Salt** | random data added to a password before hashing |
| **SameSite** | cookie attribute that limits cross-site sending |
| **Schema** | the expected shape of data (Mongoose, Zod, ProseMirror, JSON Schema) |
| **SPA** | Single-Page Application: one HTML page, screens rendered by JavaScript |
| **SSE** | Server-Sent Events: a one-way event stream over HTTP |
| **SSRF** | Server-Side Request Forgery |
| **Stateless** | the server keeps no session data between requests (JWT) |
| **Stream** | data processed in chunks as it arrives |
| **Transaction (ProseMirror)** | a change applied to the editor document |
| **Twelve-Factor App** | principles for deployable apps, such as config in the environment |
| **Update pipeline** | a MongoDB update written as aggregation stages |
| **XSS** | Cross-Site Scripting: injected scripts running in your page |
| **Zod** | a TypeScript-first schema validation library, used here with JavaScript |

---

*Good luck with the viva. If you can explain chapters 4, 16, 25, 28–29, 37 and 39 in your own words, with the code open, you understand the heart of SmartNotes.*
