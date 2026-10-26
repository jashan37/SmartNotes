# SmartNotes: How the Code Works

This guide explains **the logic of this app, topic by topic**, as answers to the questions you'd ask yourself (or an evaluator would ask you): *How am I authenticating? How are notes linked to users? How is a note shared? How are notes and AI chats stored?*

Every answer has the same shape:

- **Short answer**: two or three lines you can say in a viva.
- **Files**: where the code lives.
- **How it works**: the steps, with the real code from this repository.
- **Remember**: the one line to keep in your head.

Paths like `server/src/app.js` are relative to the project folder. Code is copied from the project, sometimes shortened with `…`.

To jump to a topic, search this file for its number (for example `Q14`).

---

## Question index

**Part 1. The backbone**
- Q1. How does the server start and connect to MongoDB?
- Q2. How does a request travel through the server, and where do errors go?
- Q3. How is every input checked?

**Part 2. Accounts and authentication**
- Q4. What does a user look like in the database?
- Q5. How does sign-up work?
- Q6. How does sign-in work?
- Q7. How does the server know who I am on every request?
- Q8. How does sign-out work?
- Q9. How does the browser know whether I'm signed in?

**Part 3. Notes and the database**
- Q10. What does a note look like in the database?
- Q11. How are notes linked to users?
- Q12. How are notes listed and searched?
- Q13. How is a note created, saved, pinned and deleted?
- Q14. How does autosave work?

**Part 4. Sharing**
- Q15. How is a note shared?
- Q16. How does someone open a shared link and save a copy?

**Part 5. Photos and files**
- Q17. How are photos uploaded and stored? (multer + GridFS)
- Q18. Who is allowed to see a photo?
- Q19. How is storage counted and cleaned up?

**Part 6. The editor**
- Q20. How does the editor work, and what exactly is saved?
- Q21. How are the special blocks built (diagrams, photos, checklists)?
- Q22. How do photos, handwriting scans and dictation get into a note?

**Part 7. The AI assistant**
- Q23. What happens when I send a message to the AI?
- Q24. How are AI chats stored in the database?
- Q25. How does the agent loop work?
- Q26. What tools does the AI have, and how is its output checked?
- Q27. How does the AI change only part of a note?
- Q28. How do I see the AI typing, and how is it one undo?
- Q29. How are the AI limits enforced?
- Q30. How was the AI made faster?
- Q31. How does research work without being dangerous?

**Part 8. Running it live**
- Q32. How does the app run on Render and MongoDB Atlas?

**At the end:** the database map, and one-line answers to every question.

---

# Part 1. The backbone

## Q1. How does the server start and connect to MongoDB?

**Short answer.** `server.js` first validates the settings, then connects to MongoDB, then builds the Express app and starts listening. If the settings or the database are broken, it stops immediately. When Render or Ctrl+C asks it to stop, it finishes current requests and closes the database first.

**Files.** `server/src/server.js`, `server/src/config/env.js`, `server/src/config/db.js`

### How it works

**1. Settings are validated when `env.js` is first imported.** Every setting comes from environment variables (`server/.env` locally, Render's dashboard in production) and is checked with a Zod schema:

```js
// server/src/config/env.js (shortened)
const envFile = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);        // load server/.env if it exists

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  MONGODB_URI: z.string().trim().min(1).default('mongodb://127.0.0.1:27017/smartnotes_final'),
  GEMINI_API_KEY: z.string().trim().optional()…,
  JWT_SECRET: z.string().trim().optional(),
  SESSION_DAYS: z.coerce.number().int().min(1).max(90).default(14),
  AI_DAILY_LIMIT: z.coerce.number().int().min(0).default(20),
  AI_MONTHLY_LIMIT: z.coerce.number().int().min(0).default(200),
  STORAGE_LIMIT_MB: z.coerce.number().min(0.1).default(50),
  KEEP_AWAKE: z.stringbool().default(false),
  …
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) { console.error(…); process.exit(1); }            // bad config: stop now
if (parsed.data.NODE_ENV === 'production' && (parsed.data.JWT_SECRET ?? '').length < 32) {
  console.error('JWT_SECRET must be set to a random string of at least 32 characters in production.');
  process.exit(1);
}
export const env = { ...parsed.data, isProduction: …, storageLimitBytes: …, corsOrigins: … };
```

Why: a missing secret or a typo in a number should stop the server at startup, not cause strange errors later (**fail fast**).

**2. The database connection** (`db.js`):

```js
export async function connectDB() {
  mongoose.set('strictQuery', true);
  mongoose.connection.on('disconnected', () => logger.warn('MongoDB disconnected'));
  mongoose.connection.on('reconnected', () => logger.info('MongoDB reconnected'));
  mongoose.connection.on('error', (err) => logger.error(`MongoDB error: ${err.message}`));

  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });   // give up after 5 s

  const { host, name } = mongoose.connection;
  logger.info(`MongoDB connected (${host}/${name})`);   // never log the full URI: it contains the password
}
export function isDBConnected() { return mongoose.connection.readyState === 1; }   // used by /api/health
```

Mongoose keeps **one connection pool** for the whole app; every model uses it automatically.

**3. The start order** (`server.js`):

```js
async function start() {
  try {
    await connectDB();
    await ensureFileIndexes();          // index on uploads.files.metadata.owner (fast storage totals)
  } catch (err) {
    logger.error(`Could not connect to MongoDB: ${err.message}`);
    process.exit(1);                    // no database = no point running
  }
  const app = createApp();              // build Express (Q2)
  const server = app.listen(env.PORT, …);   // only now can requests arrive
  …keep-awake (Q32)…
  const shutdown = (signal) => {
    stopKeepAwake?.();
    server.close(async () => {          // stop taking new requests, finish current ones
      await disconnectDB();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();   // force-stop after 10 s
  };
  process.on('SIGINT', () => shutdown('SIGINT'));     // Ctrl+C
  process.on('SIGTERM', () => shutdown('SIGTERM'));   // Render/Docker stopping the app
}
```

**4. Health check.** `GET /api/health` (in `routes/index.js`) reports whether the database is connected, whether the AI key is set, and the uptime. Render uses it to know the app is alive.

**Remember:** settings checked → database connected → app built → listen; graceful shutdown on SIGTERM/SIGINT.

---

## Q2. How does a request travel through the server, and where do errors go?

**Short answer.** Every request passes through a fixed chain of middleware in `app.js`: logging, security headers, CORS, JSON and cookie parsing, rate limiting, then the router. The router runs route-specific middleware (sign-in check, validation) and finally the controller. Any error anywhere goes to one central error handler that sends a clean JSON message.

**Files.** `server/src/app.js`, `server/src/routes/*.js`, `server/src/middleware/errorHandler.js`, `server/src/middleware/notFound.js`, `server/src/utils/ApiError.js`

### How it works

```js
// server/src/app.js (shortened)
export function createApp() {
  const app = express();
  if (env.isProduction) app.set('trust proxy', 1);     // real client IPs behind Render's proxy

  app.use(morgan(…, { stream: httpLogStream }));       // 1. log the request
  app.use(helmet());                                    // 2. security headers
  app.use(cors({ origin: env.corsOrigins, credentials: true }));   // 3. allowed websites
  app.use(express.json({ limit: '2mb' }));              // 4. parse JSON bodies
  app.use(cookieParser());                              // 5. parse cookies (the session lives in one)

  app.use('/api', apiLimiter, apiRoutes);               // 6. max 300 requests/min per IP, then the routes
  app.use('/api', notFound);                            // 7. unknown /api URL → JSON 404

  if (env.isProduction && existsSync(clientDist)) { …serve the React app (Q32)… }

  app.use(notFound);
  app.use(errorHandler);                                // 8. every error ends here
  return app;
}
```

**The router** (`routes/index.js`) mounts one router per area:

```js
router.get('/health', …);
router.use('/auth', authRoutes);       // /api/auth/...
router.use('/notes', noteRoutes);      // /api/notes/...   (also /api/notes/:id/share and /:id/ai)
router.use('/shares', shareRoutes);    // /api/shares/:token
router.use('/uploads', uploadRoutes);  // /api/uploads
router.use('/ai', mediaRoutes);        // /api/ai/ocr, /api/ai/transcribe
```

A route then lists its own middleware before the controller, for example:

```js
router.route('/:id')
  .all(validate({ params: noteIdParams }))        // check the id first
  .patch(validate({ body: updateNoteBody }), updateNote);
```

**Errors.** Controllers simply `throw`. Express 5 forwards errors from `async` functions automatically to the error handler:

```js
// utils/ApiError.js: an error that is safe to show the user
export class ApiError extends Error {
  constructor(statusCode, message, details) { super(message); this.statusCode = statusCode; this.details = details; }
  static notFound(message = 'Resource not found') { return new ApiError(404, message); }
  …
}

// middleware/errorHandler.js (shortened)
function classify(err) {
  if (err instanceof ApiError) return { status: err.statusCode, message: err.message, details: err.details };
  if (err instanceof mongoose.Error.CastError) return { status: 400, message: `Invalid value for ${err.path}` };
  if (err.type === 'entity.parse.failed') return { status: 400, message: 'Request body is not valid JSON' };
  …
  return { status: 500, message: 'Something went wrong on our side. Please try again.' };   // bugs: generic message
}
export function errorHandler(err, req, res, next) {
  const { status, message, details } = classify(err);
  if (status >= 500) logger.error(err); else logger.warn(…);
  res.status(status).json({ success: false, error: { message, …details, …(dev only) stack } });
}
```

Every response therefore has one of two shapes: `{ success: true, data }` or `{ success: false, error: { message, details? } }`.

**Remember:** app.js chain → router → route middleware → controller; `throw` anywhere → errorHandler → clean JSON.

---

## Q3. How is every input checked?

**Short answer.** Each route declares Zod schemas for its URL params, query string and body. The `validate` middleware checks them before the controller runs and stores the cleaned values in `req.validated`. Invalid input gets a 400 with one message per field.

**Files.** `server/src/middleware/validate.js`, `server/src/validators/*.js`

### How it works

```js
// middleware/validate.js
export const validate = (schemas) => (req, res, next) => {
  for (const [part, schema] of Object.entries(schemas)) {      // e.g. { params, body }
    const result = schema.safeParse(req[part]);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: [part, ...issue.path].join('.'),                // "body.password"
        message: issue.message,
      }));
      return next(ApiError.badRequest('Validation failed', details));
    }
    req.validated = { ...req.validated, [part]: result.data }; // controllers only read req.validated
  }
  next();
};
```

Examples of schemas:

```js
// validators/note.validator.js
export const noteIdParams = z.object({ id: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid note id') });  // a MongoDB id
export const updateNoteBody = z
  .strictObject({ content: editorDocument.optional(), pinned: z.boolean().optional() })   // no unknown fields
  .refine((body) => body.content !== undefined || body.pinned !== undefined, 'Send content or pinned');
```

Because values are forced to be strings, numbers or booleans, nobody can sneak a MongoDB operator like `{ "$gt": "" }` into a query (**NoSQL injection**).

**Remember:** route → `validate({ params, query, body })` → `req.validated`; bad input → 400 with field details.

---

# Part 2. Accounts and authentication

## Q4. What does a user look like in the database?

**Short answer.** A `users` document holds the name, email (unique, lowercase), a bcrypt **hash** of the password (never the password), and the AI usage counters. The hash is hidden from every query unless code asks for it explicitly.

**Files.** `server/src/models/user.model.js`

```js
const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    passwordHash: { type: String, required: true, select: false },   // not returned by queries
    aiUsage: { day: String, dayCount: Number, month: String, monthCount: Number },   // Q29
  },
  {
    timestamps: true,                                                // createdAt, updatedAt
    toJSON: { transform: (_doc, ret) => { delete ret._id; delete ret.passwordHash; delete ret.aiUsage; return ret; } },
  },
);

const BCRYPT_ROUNDS = 10;
userSchema.statics.hashPassword = (password) => bcrypt.hash(password, BCRYPT_ROUNDS);   // User.hashPassword()
userSchema.methods.needsRehash = function () { return bcrypt.getRounds(this.passwordHash) !== BCRYPT_ROUNDS; };
```

- `unique: true` creates a unique index: two accounts can't share an email.
- `select: false` + `toJSON.transform` means the hash can never be sent to the browser by accident.

**Remember:** users store a salted bcrypt hash, hidden by `select: false`; email is unique.

---

## Q5. How does sign-up work?

**Short answer.** The browser posts name, email and password. The server validates them, refuses an email that's already used (409), hashes the password with bcrypt, creates the user, and signs them in immediately by setting the session cookie.

**Files.** `server/src/routes/auth.routes.js`, `server/src/validators/auth.validator.js`, `server/src/controllers/auth.controller.js`, `client/src/screens/AuthScreen.jsx`

### How it works

```js
// routes/auth.routes.js
router.post('/register', authLimiter, validate({ body: registerBody }), register);   // max 30 tries / 15 min

// validators/auth.validator.js
const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address'));
export const registerBody = z.strictObject({
  name: z.string().trim().min(1, 'Enter your name').max(60),
  email,
  password: z.string().min(8, 'Use at least 8 characters for your password').max(128),
});

// controllers/auth.controller.js
export async function register(req, res) {
  const { name, email, password } = req.validated.body;
  if (await User.exists({ email })) {
    throw new ApiError(409, 'An account with this email already exists. Try signing in.');
  }
  const user = await User.create({ name, email, passwordHash: await User.hashPassword(password) });
  setSessionCookie(res, user._id);                                    // signed in straight away (Q7)
  res.status(201).json({ success: true, data: await accountData(user) });   // user + usage numbers
}
```

**Browser.** `AuthScreen` sends the form through `AuthContext.register`. If the server answers 400, the `details` (`body.password`, …) are shown next to the matching fields.

**Remember:** validate → email free? → bcrypt hash → create user → set cookie → 201.

---

## Q6. How does sign-in work?

**Short answer.** The server finds the user by email, compares the password with the stored bcrypt hash, and sets the session cookie. A wrong email and a wrong password get the same message, and take the same time, so attackers can't discover which emails have accounts.

**Files.** `server/src/controllers/auth.controller.js`

```js
let dummyHash = null;
const getDummyHash = () => (dummyHash ??= User.hashPassword('not-a-real-password'));   // made once, reused

export async function login(req, res) {
  const { email, password } = req.validated.body;
  const user = await User.findOne({ email }).select('+passwordHash');   // ask for the hidden field

  // Compare even when the email doesn't exist (against a dummy hash), so both cases take as long.
  const valid = await bcrypt.compare(password, user ? user.passwordHash : await getDummyHash());
  if (!user || !valid) throw new ApiError(401, 'Email or password is incorrect.');

  setSessionCookie(res, user._id);
  res.json({ success: true, data: await accountData(user) });

  // Hashes made with the old cost (12) are upgraded to 10 after answering, so sign-in isn't slowed down.
  if (user.needsRehash()) {
    User.hashPassword(password)
      .then((passwordHash) => User.updateOne({ _id: user._id }, { passwordHash }))
      .catch((err) => logger.warn(…));
  }
}
```

- **bcrypt** adds a random salt to each hash and is deliberately slow (cost 10 = 2^10 rounds), which makes guessing expensive.
- The cost is stored inside the hash, so old cost-12 hashes still work and are upgraded on the next sign-in.
- `authLimiter` allows 30 attempts per 15 minutes per IP.

**Remember:** find by email → `bcrypt.compare` (dummy hash if no user) → same 401 message → set cookie.

---

## Q7. How does the server know who I am on every request?

**Short answer.** After sign-in the server puts a **JWT** (a signed token containing only my user id) in an **httpOnly cookie** called `sn_session`. The browser sends that cookie with every request. The `requireAuth` middleware verifies the signature, loads my user from MongoDB and puts it on `req.user`. Controllers then use `req.user._id`.

**Files.** `server/src/utils/session.js`, `server/src/middleware/auth.js`

### Creating and reading the token

```js
// utils/session.js
export const SESSION_COOKIE = 'sn_session';

export function createSessionToken(userId) {
  return jwt.sign({ sub: String(userId) }, env.JWT_SECRET, { expiresIn: `${env.SESSION_DAYS}d` });   // 14 days
}
export function readSessionToken(token) {
  if (!token) return null;
  try { return jwt.verify(token, env.JWT_SECRET).sub ?? null; }   // checks the signature and the expiry
  catch { return null; }                                         // forged or expired → not signed in
}
export function setSessionCookie(res, userId) {
  res.cookie(SESSION_COOKIE, createSessionToken(userId), {
    httpOnly: true,            // page scripts can't read it → an XSS bug can't steal it
    sameSite: 'lax',           // other websites can't make the browser send it with their POSTs (CSRF)
    secure: env.isProduction,  // HTTPS only on the live site
    maxAge: maxAgeMs(),
    path: '/',
  });
}
```

A JWT is `header.payload.signature`. The payload (`{ sub: "<user id>", iat, exp }`) is only encoded, not secret, but nobody can change it without the `JWT_SECRET`, because the signature would no longer match.

### Checking it on each request

```js
// middleware/auth.js
function tokenFrom(req) {
  const header = req.headers.authorization ?? '';
  if (header.startsWith('Bearer ')) return header.slice(7).trim();   // Postman / scripts
  return req.cookies?.[SESSION_COOKIE] ?? null;                      // browsers
}
async function userFrom(req) {
  const userId = readSessionToken(tokenFrom(req));
  return userId ? User.findById(userId) : null;
}

export async function requireAuth(req, res, next) {    // protected routes
  const user = await userFrom(req);
  if (!user) return next(new ApiError(401, 'Please sign in to continue.'));
  req.user = user;
  next();
}
export async function optionalAuth(req, res, next) {   // public routes that also want to know who you are
  req.user = await userFrom(req);
  next();
}
```

Where they're used:

| Middleware | Routes |
| --- | --- |
| `requireAuth` | all `/api/notes/...` (via `router.use(requireAuth)`), `GET /api/auth/me`, `POST /api/uploads`, `/api/ai/...`, `POST /api/shares/:token/copy` |
| `optionalAuth` | `GET /api/shares/:token` (public, but knows if you're the owner), `GET /api/uploads/:id` (owner or shared copy) |

`GET /api/auth/me` simply returns `req.user` plus the usage numbers; the app calls it when it loads.

**Remember:** JWT `{ sub: userId }` in an httpOnly, SameSite cookie → `requireAuth` verifies it → `req.user`.

---

## Q8. How does sign-out work?

**Short answer.** The server clears the cookie. The browser switches to the signed-out screen immediately (optimistic), after saving any unsaved note edits, and sends the logout request in the background.

**Files.** `server/src/controllers/auth.controller.js`, `client/src/auth/AuthContext.jsx`, `client/src/components/AccountMenu.jsx`

```js
// server: POST /api/auth/logout
export async function logout(req, res) {
  clearSessionCookie(res);       // same options as when it was set, so the browser deletes it
  res.status(204).end();
}

// client: AuthContext.jsx
const logout = useCallback(() => {
  signedOut();                                   // UI changes at once
  return authApi.logout().catch(() => {});       // cookie cleared in the background (keepalive request)
}, []);

// client: AccountMenu.jsx
const signOut = async () => {
  setOpen(false);
  await onBeforeSignOut?.();                     // autosave.flush(): unsaved edits are saved first
  navigate('/', { replace: true });              // to the landing page
  logout();
};
```

Note that a JWT is **stateless**: the server keeps no session list, so "sign out" means deleting the cookie from this browser.

**Remember:** clear cookie on the server; client saves edits, switches screens instantly, logs out in the background.

---

## Q9. How does the browser know whether I'm signed in?

**Short answer.** When the app loads, `AuthContext` calls `GET /api/auth/me`. Success means signed in (and gives the user and usage numbers); a 401 means signed out. `App.jsx` picks the screen from that status. If any later request gets a 401, the app switches to signed-out automatically.

**Files.** `client/src/auth/AuthContext.jsx`, `client/src/App.jsx`, `client/src/api/notes.js`, `client/src/router.js`, `client/src/api/prefetch.js`

```jsx
// AuthContext.jsx (shortened)
const [state, setState] = useState({ status: 'loading', user: null, usage: null });
useEffect(() => {
  authApi.me()
    .then(apply)                                                       // → status 'signed-in'
    .catch((err) => (err.status === 0 ? setState({ status: 'offline', … }) : signedOut()));
  window.addEventListener(SIGNED_OUT_EVENT, signedOut);                // fired on any later 401
  return () => window.removeEventListener(SIGNED_OUT_EVENT, signedOut);
}, []);
```

```js
// api/notes.js: the shared request helper
if (response.status === 401 && !url.startsWith('/api/auth/')) window.dispatchEvent(new Event(SIGNED_OUT_EVENT));
```

```jsx
// App.jsx: which screen?
if (route.page === 'shared') return <SharedNoteScreen token={route.token} />;   // public
if (auth.status === 'loading') return <StatusScreen loading />;
if (auth.status === 'signed-out') {
  if (onAuthPage) return <AuthScreen mode={route.page} next={route.next} />;     // /login, /signup
  if (route.page === 'home') return <LandingScreen />;                           // /
  return <Redirect to={`/login?next=${encodeURIComponent(window.location.pathname)}`} />;   // come back after
}
if (onAuthPage) return <Redirect to={safeNext(route.next)} />;   // already signed in
return <NotesApp noteId={route.noteId} />;
```

- `safeNext()` only allows in-app paths (`/notes/…`), never `//other-site.com`, to prevent **open redirects**.
- `prefetch.js` remembers "this browser was signed in" in `localStorage`, so on a reload the note list and open note are requested **at the same time** as `/me` instead of after it.

**Remember:** `/me` decides the status → `App.jsx` chooses the screen → any 401 later switches to signed-out.

---

# Part 3. Notes and the database

## Q10. What does a note look like in the database?

**Short answer.** A `notes` document stores who owns it, whether it's pinned, and the **content exactly as the editor produces it** (a JSON tree). Three more fields, the title, the plain text and the photo ids, are worked out from the content automatically on every save, so lists and search are fast.

**Files.** `server/src/models/note.model.js`, `server/src/utils/noteText.js`

```js
const noteSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },   // the link to the user (Q11)
    pinned: { type: Boolean, default: false },
    content: { type: mongoose.Schema.Types.Mixed, default: emptyDocument },         // the editor's JSON
    title: { type: String, default: '', maxlength: 200 },                           // derived
    plainText: { type: String, default: '' },                                       // derived
    fileIds: { type: [String], default: [] },                                       // derived: photos it shows
  },
  { timestamps: true, minimize: false, toJSON: { virtuals: true, versionKey: false, transform: … } },
);

// A new note starts with an empty Title line.
const emptyDocument = () => ({ type: 'doc', content: [{ type: 'heading', attrs: { level: 1 } }] });
```

What `content` looks like (TipTap/ProseMirror JSON):

```json
{ "type": "doc", "content": [
  { "type": "heading", "attrs": { "level": 1 }, "content": [{ "type": "text", "text": "Kyoto trip" }] },
  { "type": "paragraph", "content": [{ "type": "text", "text": "Five slow days…", "marks": [{ "type": "bold" }] }] },
  { "type": "image", "attrs": { "src": "/api/uploads/6ad7…" } }
] }
```

**The derived fields are kept in sync by a hook** that runs before every save:

```js
noteSchema.pre('save', function syncDerivedText() {
  if (this.isNew || this.isModified('content')) {
    const { title, plainText } = extractText(this.content);   // walk the tree, collect text
    this.title = title;                                       // first non-empty line, like a notes app
    this.plainText = plainText;
    this.fileIds = uploadIdsIn(this.content);                 // ids of /api/uploads/<id> images
  }
});
```

`extractText` (in `noteText.js`) walks the JSON tree recursively: text nodes give their text, block nodes go on separate lines; the first non-empty line becomes the title.

**Indexes** make the common queries fast:

```js
noteSchema.index({ owner: 1, pinned: -1, updatedAt: -1 });   // "my notes, pinned first, newest first"
noteSchema.index({ fileIds: 1 });                             // "is this photo used by any note?"
```

**Remember:** content = editor JSON (Mixed); title, plainText, fileIds derived in `pre('save')`; compound index on owner/pinned/updatedAt.

---

## Q11. How are notes linked to users?

**Short answer.** Every note has an `owner` field holding the user's `_id`. The note is created with `owner: req.user._id`, and **every** query for a note includes `owner: req.user._id` too. So a user can only ever find, change or delete their own notes; anyone else's note id simply returns 404.

**Files.** `server/src/controllers/note.controller.js`, `server/src/routes/note.routes.js`

```js
// routes/note.routes.js
router.use(requireAuth);           // every notes route: you must be signed in → req.user exists

// controllers/note.controller.js
export async function createNote(req, res) {
  const { content } = req.validated.body;
  const note = await Note.create({ owner: req.user._id, ...(content && { content }) });   // owner set here
  res.status(201).location(`/api/notes/${note.id}`).json({ success: true, data: note });
}

// Every lookup includes the owner, so one user can never read or change another user's note.
async function findOwnNote(req) {
  const note = await Note.findOne({ _id: req.validated.params.id, owner: req.user._id });
  if (!note) throw ApiError.notFound('Note not found');
  return note;
}
// getNote, updateNote, deleteNote, getShare, shareNote, unshareNote all start with findOwnNote(req)
```

Why **404 and not 403** for someone else's note? 403 would confirm that the note exists. 404 reveals nothing. This prevents **IDOR** (Insecure Direct Object Reference): changing an id in the URL to reach someone else's data.

The same rule continues everywhere a note is involved:

| Data | How it's linked | How it's protected |
| --- | --- | --- |
| Note | `note.owner` = user `_id` | `findOwnNote` |
| Shared copy | `share.owner` and `share.note` | created only from `findOwnNote` |
| AI chat | `aiConversation.note` = note `_id` | `assertOwnNote` before reading or writing it (Q23) |
| Photo | `uploads.files.metadata.owner` = user `_id` | owner check when downloading (Q18) |

**Remember:** `owner: req.user._id` on create **and** on every query → other users' notes are invisible (404).

---

## Q12. How are notes listed and searched?

**Short answer.** `GET /api/notes?q=&page=&limit=` finds the user's notes, optionally matching the search text in the title or plain text, sorted pinned first then newest, and returns small **summaries** (title, a one-line snippet, a thumbnail), never the full documents.

**Files.** `server/src/controllers/note.controller.js`, `server/src/utils/noteText.js`

```js
export async function listNotes(req, res) {
  const { q, page, limit } = req.validated.query;

  const filter = { owner: req.user._id };                      // only my notes
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');           // case-insensitive, safely escaped
    filter.$or = [{ title: pattern }, { plainText: pattern }];
  }

  const [notes, total] = await Promise.all([                   // two queries in parallel
    Note.find(filter)
      .select('title plainText pinned fileIds createdAt updatedAt')   // not the heavy `content`
      .sort({ pinned: -1, updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Note.countDocuments(filter),
  ]);

  res.json({ success: true, data: notes.map(toSummary), meta: { page, limit, total, totalPages: Math.ceil(total / limit) } });
}

function toSummary(note) {
  return {
    id: note.id, title: note.title, pinned: note.pinned,
    snippet: snippetOf(note.plainText, note.title),             // first line after the title
    thumbnail: note.fileIds?.[0] ? `/api/uploads/${note.fileIds[0]}` : null,
    createdAt: note.createdAt, updatedAt: note.updatedAt,
  };
}
```

`escapeRegex` turns characters like `.`, `*` or `(` into literal characters, so a search for `C++` can't break or slow down the regex (**regex injection / ReDoS**).

On the client, typing in the search box waits 250 ms before searching (debounce), and the sidebar groups the summaries into Pinned, Today, Yesterday, Previous 7 Days…

**Remember:** filter by owner (+ escaped regex on title/plainText) → project small fields → sort pinned, newest → summaries + pagination meta.

---

## Q13. How is a note created, saved, pinned and deleted?

**Short answer.** All four are owner-checked REST calls: `POST /api/notes`, `PATCH /api/notes/:id` with `{ content }` or `{ pinned }`, and `DELETE /api/notes/:id`. Deleting also removes the note's AI chat, its shared link and any photos nothing else uses. The client adds conveniences: empty notes disappear when you leave them, and edits are flushed before switching notes.

**Files.** `server/src/controllers/note.controller.js`, `client/src/screens/NotesApp.jsx`, `client/src/api/notes.js`

### Server

```js
// PATCH /api/notes/:id   { content } and/or { pinned }
export async function updateNote(req, res) {
  const note = await findOwnNote(req);
  const { content, pinned } = req.validated.body;
  if (content) note.content = content;                 // pre('save') re-derives title/plainText/fileIds
  if (pinned !== undefined) note.pinned = pinned;
  await note.save({ timestamps: Boolean(content) });   // pinning isn't an edit: the date doesn't change
  res.json({ success: true, data: note });
}

// DELETE /api/notes/:id
export async function deleteNote(req, res) {
  const note = await findOwnNote(req);
  await Promise.all([
    note.deleteOne(),
    AiConversation.deleteMany({ note: note._id }),     // its AI chat
    Share.deleteOne({ note: note._id }),               // its shared link
  ]);
  await deleteUnusedFiles(req.user._id, note.fileIds); // its photos, if nothing else uses them (Q19)
  res.status(204).end();
}
```

### Client (`NotesApp.jsx`)

```js
const newNote = () => {
  if (note && isBlank(editorRef.current)) {      // don't pile up empty notes: reuse the empty one
    editorRef.current.commands.focus('start');
    return;
  }
  runAction(async () => {
    await autosave.flush();                      // save the current note first
    const created = await notesApi.create();
    setNotes((list) => upsertSorted(list, summaryFromNote(created)));
    setNote(created);
    navigate(`/notes/${created.id}`);
  });
};

// Leaving a note: delete it if it's empty, otherwise make sure its edits are saved.
const leaveCurrentNote = async () => {
  if (note && isBlank(editorRef.current)) {
    autosave.discard(note.id);
    await notesApi.remove(note.id).catch(() => {});
  } else {
    await autosave.flush();
  }
};

const togglePin = () => runAction(async () => {
  const updated = await notesApi.setPinned(note.id, !note.pinned);   // PATCH { pinned }
  …update the list so it moves to/from the Pinned section…
});
```

When a note opens, `NotesApp` loads it with `GET /api/notes/:id`, using a `cancelled` flag so a slow response for an old note can't replace a newer one.

**Remember:** create/patch/delete are owner-checked; delete cascades to chat, share and unused photos; the client removes empty notes and flushes edits before leaving.

---

## Q14. How does autosave work?

**Short answer.** The editor reports every real change. `useAutosave` waits until you pause typing (600 ms), then sends the latest version of the note with `PATCH`. It sends one request at a time, keeps only the newest unsent version per note, retries when offline, and saves immediately before you leave the note or close the tab.

**Files.** `client/src/hooks/useAutosave.js`, `client/src/components/NoteView.jsx`

```js
// NoteView.jsx: only real edits trigger a save (not just opening a note or moving the cursor)
onUpdate: ({ editor: e, transaction }) => {
  if (transaction.docChanged) onChange(note.id, e.getJSON());   // onChange = autosave.schedule
},
```

```js
// useAutosave.js (shortened)
const SAVE_DELAY_MS = 600;
const pending = useRef(new Map());     // noteId → newest unsaved content
const draining = useRef(null);         // the running save, if any

const schedule = (id, content) => {
  pending.current.set(id, content);    // replaces any older unsent version
  clearTimeout(timer.current);
  timer.current = setTimeout(drain, SAVE_DELAY_MS);   // restart the 600 ms countdown (debounce)
};

const drain = () => {
  if (draining.current) return draining.current;      // one request at a time
  const run = async () => {
    while (pending.current.size > 0) {
      const [id, content] = pending.current.entries().next().value;
      pending.current.delete(id);
      try {
        const note = await notesApi.update(id, content);   // PATCH /api/notes/:id
        onSavedRef.current?.(note);                        // update the date and the list row
      } catch (err) {
        if (isRetryable(err)) {                            // offline, 429, 5xx
          if (!pending.current.has(id)) pending.current.set(id, content);   // keep it
          timer.current = setTimeout(drain, RETRY_DELAY_MS);                 // try again in 4 s
          return false;
        }
      }
    }
    return true;
  };
  …
};

const flush = async () => { clearTimeout(timer.current); await draining.current; return drain(); };   // "save now"
```

Extra safety nets:

- `visibilitychange`: saves when the tab is hidden.
- `pagehide`: sends any last edits with `fetch(…, { keepalive: true })`, which survives the tab closing.
- `flush()` runs before switching notes, sharing (so the shared copy includes the latest text) and signing out.

**Remember:** `docChanged` → debounce 600 ms → one PATCH at a time, newest content per note → retry on failure → flush before leaving.

---

# Part 4. Sharing

## Q15. How is a note shared?

**Short answer.** "Share a Copy" saves a **snapshot** of the note (title, content and photo ids) in a separate `shares` document with a long random **token**. The link is `/s/<token>`. Later edits to the note don't change the snapshot until the owner presses "Update Copy". "Stop Sharing" deletes the snapshot.

**Files.** `server/src/models/share.model.js`, `server/src/controllers/note.controller.js`, `client/src/components/ShareDialog.jsx`

```js
// models/share.model.js
const shareSchema = new mongoose.Schema({
  token: { type: String, required: true, unique: true },          // the secret part of the link
  owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  note: { type: mongoose.Schema.Types.ObjectId, ref: 'Note', required: true, unique: true },   // one link per note
  title: String,
  content: { type: mongoose.Schema.Types.Mixed, required: true },  // the snapshot
  fileIds: { type: [String], default: [] },                        // photos readable through the link
}, { timestamps: true, minimize: false });
```

```js
// POST /api/notes/:id/share  (create the link, or refresh its copy)
export async function shareNote(req, res) {
  const note = await findOwnNote(req);                             // only the owner can share
  const snapshot = { title: note.title, content: note.content, fileIds: uploadIdsIn(note.content) };

  let share = await Share.findOne({ note: note._id });
  if (share) {
    Object.assign(share, snapshot);                                // "Update Copy"
    await share.save();
  } else {
    share = await Share.create({
      ...snapshot, note: note._id, owner: req.user._id,
      token: randomBytes(18).toString('base64url'),               // 144 random bits: impossible to guess
    });
  }
  res.status(201).json({ success: true, data: { path: `/s/${share.token}`, updatedAt: share.updatedAt } });
}

// DELETE /api/notes/:id/share  (the link stops working)
export async function unshareNote(req, res) {
  const note = await findOwnNote(req);
  const share = await Share.findOneAndDelete({ note: note._id });
  if (share) await deleteUnusedFiles(req.user._id, share.fileIds);
  res.status(204).end();
}
```

- Why a **snapshot** and not a live link? The owner decides exactly what others see, and private edits stay private.
- The server returns only the **path**; the browser adds its own address (`window.location.origin`), so links are right both locally and on the live site.
- Before sharing, the dialog calls `autosave.flush()` so the copy includes the latest edits.

**Remember:** share = snapshot document + 144-bit random token; one per note; update copies again; stop deletes it.

---

## Q16. How does someone open a shared link and save a copy?

**Short answer.** Opening `/s/<token>` is public: anyone with the link can read the snapshot. To keep it, the visitor signs in and presses "Save a Copy", which creates a **new note owned by them**, with **copies of the photos** in their own storage.

**Files.** `server/src/controllers/share.controller.js`, `server/src/routes/share.routes.js`, `server/src/services/noteFiles.js`, `client/src/screens/SharedNoteScreen.jsx`

```js
// routes/share.routes.js
router.get('/:token', validate({ params: shareTokenParams }), optionalAuth, getSharedNote);   // public
router.post('/:token/copy', validate({ params: shareTokenParams }), requireAuth, copySharedNote);   // signed in

// controllers/share.controller.js
export async function getSharedNote(req, res) {
  const share = await findShare(req.validated.params.token);       // 404 if the link was stopped
  const owner = await User.findById(share.owner).select('name');
  res.json({ success: true, data: {
    title: share.title, content: share.content,
    sharedBy: owner?.name?.split(' ')[0] ?? 'Someone',             // first name only
    updatedAt: share.updatedAt,
    isOwner: Boolean(req.user && String(req.user._id) === String(share.owner)),   // hide "Save a Copy" for the owner
  } });
}

export async function copySharedNote(req, res) {
  const share = await findShare(req.validated.params.token);
  const content = await copyFilesForUser(share.content, share.fileIds, req.user._id);   // photos copied
  const note = await Note.create({ owner: req.user._id, content });                     // a new note for the visitor
  res.status(201).json({ success: true, data: { id: note.id } });
}
```

```js
// services/noteFiles.js: copy the photos into the new owner's storage
export async function copyFilesForUser(content, fileIds, newOwnerId) {
  const files = (await Promise.all(fileIds.map((id) => findFile(id)))).filter(Boolean);
  await assertStorageAvailable(newOwnerId, files.reduce((sum, f) => sum + f.length, 0));   // their 50 MB limit
  const idMap = new Map();
  for (const file of files) {
    const buffer = await readFile(String(file._id));
    const newId = await saveFile(buffer, { …, metadata: { …file.metadata, owner: newOwnerId, copiedFrom: String(file._id) } });
    idMap.set(String(file._id), newId);
  }
  return replaceUploadIds(content, idMap);   // rewrite /api/uploads/<old id> → /api/uploads/<new id>
}
```

Why copy the photos? The new note must not depend on the original: if the sharer deletes their note or stops sharing, the visitor's copy still has its pictures.

**Client.** `SharedNoteScreen` shows the snapshot in a read-only editor. If the visitor isn't signed in, "Save a Copy" sends them to `/login?next=/s/<token>`, and after signing in they come back to the same link.

**Remember:** read = public (`optionalAuth`); save = signed in (`requireAuth`) → new note with `owner` = visitor + photos copied to their storage.

---

# Part 5. Photos and files

## Q17. How are photos uploaded and stored? (multer + GridFS)

**Short answer.** The browser sends the photo as `multipart/form-data`. **Multer** reads it into memory (max 10 MB). The server checks the real file type from its first bytes, checks the user's storage allowance, then saves it in **MongoDB GridFS** tagged with the owner. The note just stores `<img src="/api/uploads/<id>">`.

**Files.** `server/src/middleware/upload.js`, `server/src/controllers/upload.controller.js`, `server/src/services/fileStorage.js`, `server/src/utils/fileType.js`

### 1. Multer reads the upload

`express.json()` can't read files. Multer parses the multipart body and puts the file in `req.file`:

```js
// middleware/upload.js
function singleFile(field, maxBytes) {
  const handler = multer({ storage: multer.memoryStorage(), limits: { fileSize: maxBytes, files: 1 } }).single(field);
  return (req, res, next) => {
    handler(req, res, (err) => {
      if (err?.code === 'LIMIT_FILE_SIZE') return next(new ApiError(413, `The file is too large (max ${maxBytes / MB} MB).`));
      if (err instanceof multer.MulterError) return next(ApiError.badRequest(`Upload failed: ${err.message}`));
      if (err) return next(err);
      if (!req.file) return next(ApiError.badRequest(`Attach a file in the "${field}" field.`));
      next();
    });
  };
}
export const uploadImage = singleFile('image', 10 * MB);   // photos, handwriting scans
export const uploadAudio = singleFile('audio', 20 * MB);   // voice recordings

// routes/upload.routes.js
router.post('/', requireAuth, uploadImage, uploadImageFile);
```

**Memory storage, not disk:** Render's disk is wiped on every restart or deploy, so files are held briefly in memory and passed straight to MongoDB. There are no temporary files to clean up, and the size limit keeps memory safe.

### 2. The controller checks and saves

```js
// controllers/upload.controller.js
export async function uploadImageFile(req, res) {
  const type = detectImageType(req.file.buffer);                 // real type from the first bytes
  if (!DISPLAYABLE_IMAGE_TYPES.has(type)) throw ApiError.badRequest('Only PNG, JPEG, GIF and WebP images can be added to a note.');

  await assertStorageAvailable(req.user._id, req.file.size);    // 50 MB per user (Q19)
  const id = await saveFile(req.file.buffer, {
    filename: req.file.originalname || 'image',
    contentType: type,
    metadata: { source: 'upload', owner: req.user._id },        // who owns it
  });
  res.status(201).location(fileUrl(id)).json({ success: true, data: { id, url: fileUrl(id), contentType: type, size: req.file.size } });
}
```

```js
// utils/fileType.js: "magic numbers" at the start of a file
if (startsWith(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png';
if (startsWith(buffer, [0xff, 0xd8, 0xff])) return 'image/jpeg';
if (ascii(buffer, 0, 6) === 'GIF87a' || ascii(buffer, 0, 6) === 'GIF89a') return 'image/gif';
if (ascii(buffer, 0, 4) === 'RIFF' && ascii(buffer, 8, 12) === 'WEBP') return 'image/webp';
```

The browser's claimed MIME type can be faked (rename `virus.exe` to `cat.png`); the bytes can't.

### 3. GridFS stores it in MongoDB

```js
// services/fileStorage.js
let bucket = null;
function getBucket() {
  bucket ??= new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'uploads' });
  return bucket;
}
export function saveFile(buffer, { filename, contentType, metadata = {} }) {
  return new Promise((resolve, reject) => {
    const upload = getBucket().openUploadStream(filename, { metadata: { ...metadata, contentType } });
    upload.once('error', reject);
    upload.once('finish', () => resolve(upload.id.toString()));
    upload.end(buffer);
  });
}
```

GridFS splits a file into chunks in `uploads.chunks` and keeps one metadata document in `uploads.files` (name, size, upload date, `metadata.owner`, `metadata.contentType`). It exists because a normal MongoDB document can't exceed 16 MB.

**Remember:** multer (memory, 10 MB) → magic-byte type check → storage check → GridFS with `metadata.owner` → note stores `/api/uploads/<id>`.

---

## Q18. Who is allowed to see a photo?

**Short answer.** A photo is sent only to its **owner**, or to anyone viewing a **shared copy** that includes it. Everyone else gets 404, which doesn't even reveal that the file exists.

**Files.** `server/src/controllers/upload.controller.js`, `server/src/routes/upload.routes.js`

```js
// routes/upload.routes.js
router.get('/:id', validate({ params: fileIdParams }), optionalAuth, getUploadedFile);

// controllers/upload.controller.js
export async function getUploadedFile(req, res) {
  const { id } = req.validated.params;
  const file = await findFile(id);
  const isOwner = Boolean(req.user && file && String(file.metadata?.owner) === String(req.user._id));
  if (!file || (!isOwner && !(await Share.exists({ fileIds: id })))) throw ApiError.notFound('File not found');

  res.set({
    'Content-Type': file.metadata?.contentType ?? 'application/octet-stream',
    'Content-Length': String(file.length),
    'Cache-Control': 'private, max-age=31536000, immutable',   // never changes once uploaded; not for shared caches
  });
  const stream = openFileStream(id);           // read from GridFS chunk by chunk…
  stream.once('error', (err) => { if (!res.headersSent) res.status(500); res.destroy(err); });
  stream.pipe(res);                            // …and stream it to the browser (not loaded into memory)
}
```

**Remember:** owner, or listed in a share's `fileIds` → streamed from GridFS; anyone else → 404.

---

## Q19. How is storage counted and cleaned up?

**Short answer.** A user's storage is the total size of their files in GridFS, worked out with a MongoDB **aggregation**. It's checked before every new file (uploads, AI pictures, copied shares). When a note or share is deleted, its photos are deleted too, but only if no other note or share still uses them.

**Files.** `server/src/services/usage.js`, `server/src/services/noteFiles.js`

```js
// services/usage.js: total bytes of a user's files
export async function storageUsedBy(userId) {
  const [result] = await mongoose.connection.db.collection('uploads.files')
    .aggregate([
      { $match: { 'metadata.owner': new mongoose.Types.ObjectId(String(userId)) } },   // this user's files
      { $group: { _id: null, bytes: { $sum: '$length' } } },                           // add up their sizes
    ])
    .toArray();
  return result?.bytes ?? 0;
}

export async function assertStorageAvailable(userId, bytes) {
  const used = await storageUsedBy(userId);
  if (used + bytes > env.storageLimitBytes) {
    throw new ApiError(413, `Not enough storage: you're using … of …`, { code: 'STORAGE_LIMIT' });
  }
}
```

The index on `metadata.owner` (created at startup, Q1) makes the `$match` fast.

```js
// services/noteFiles.js: delete photos that nothing uses any more
export async function deleteUnusedFiles(ownerId, fileIds) {
  for (const id of fileIds) {
    const [inNote, inShare] = await Promise.all([Note.exists({ fileIds: id }), Share.exists({ fileIds: id })]);
    if (inNote || inShare) continue;                                  // still shown somewhere: keep it
    const file = await findFile(id);
    if (file && String(file.metadata?.owner) === String(ownerId)) await deleteFile(id);   // only your own files
  }
}
```

This is why notes store `fileIds`: with the `{ fileIds: 1 }` index, "is this photo still used?" is a quick lookup.

**Remember:** storage = `$match` owner + `$group $sum length` on `uploads.files`; deleting a note deletes photos no note or share still uses.


# Part 6. The editor

## Q20. How does the editor work, and what exactly is saved?

**Short answer.** The editor is **TipTap**, built on **ProseMirror**. It keeps the note as a tree of **nodes** (heading, paragraph, list, table, image, diagram…) with **marks** on text (bold, highlight, colour…). We give it a list of extensions that decide what's allowed. What's saved is that tree as JSON (`editor.getJSON()`), straight into the note's `content` field.

**Files.** `client/src/components/NoteView.jsx`, `client/src/editor/extensions/index.js`

```js
// NoteView.jsx
const editor = useEditor({
  extensions,                          // what the editor understands (below)
  content: note.content,               // the JSON from MongoDB
  autofocus: isBlank ? 'start' : false,
  editorProps,
  onUpdate: ({ editor: e, transaction }) => {
    if (transaction.docChanged) onChange(note.id, e.getJSON());   // → autosave (Q14)
  },
});
```

Every change in ProseMirror is a **transaction**. `transaction.docChanged` is true only when the document itself changed, so moving the cursor or the editor's own automatic fix-ups never trigger a save (and opening a note never changes its date).

```js
// editor/extensions/index.js (shortened)
export const extensions = [
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },        // Title, Heading, Subheading
    bulletList: false,                     // replaced by our own list
    code: false, horizontalRule: false,
    link: { openOnClick: false, autolink: true, defaultProtocol: 'https', … },
  }),
  NotesBulletList, DashedList, NotesTaskList, TaskItem.configure({ nested: true }),   // lists and checklists
  TableKit.configure({ table: { resizable: false } }),
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
  TextStyle, NoteFontFamily, NoteHighlight, NoteTextColor,     // fonts, highlights, colours
  NoteImage,                                                    // photos (Q21)
  MermaidDiagram,                                               // diagrams (Q21)
  AiCursor,                                                     // the AI's blinking cursor (Q28)
  Placeholder.configure({ placeholder: ({ node, pos }) => (pos === 0 && node.type.name === 'heading' ? 'Title' : '') }),
  NotesShortcuts,                                               // keyboard shortcuts
];
```

The extensions form the editor's **schema**: anything not described by an extension (unknown HTML from a paste or from the AI) is dropped automatically.

The server never needs to understand the editor. It only checks the outer shape (`{ type: 'doc', content: [...] }`, Q3) and pulls text out for the title and search (Q10).

**Remember:** TipTap/ProseMirror tree → `getJSON()` → saved as `content`; only `docChanged` transactions trigger autosave; extensions = what's allowed.

---

## Q21. How are the special blocks built (diagrams, photos, checklists)?

**Short answer.** Each special block is a TipTap **extension** that says how to read it from HTML (`parseHTML`), how to write it back (`renderHTML`), and, for diagrams, which React component draws it (a **node view**). Photos only accept images stored by our server.

**Files.** `client/src/editor/extensions/MermaidDiagram.js`, `client/src/components/DiagramView.jsx`, `client/src/editor/mermaid.js`, `client/src/editor/extensions/NoteImage.js`, `client/src/editor/extensions/checklist.js`

### Diagrams

```js
// editor/extensions/MermaidDiagram.js
export const MermaidDiagram = Node.create({
  name: 'mermaidDiagram',
  group: 'block',
  atom: true,                           // edited as one unit; the cursor can't go inside
  addAttributes() {
    return { code: { default: '', parseHTML: (el) => el.textContent.trim(), rendered: false } };   // the Mermaid source
  },
  parseHTML() { return [{ tag: 'div[data-type="mermaid"]' }]; },                          // HTML → node
  renderHTML({ node }) { return ['div', { 'data-type': 'mermaid' }, node.attrs.code]; },  // node → HTML
  addNodeView() { return ReactNodeViewRenderer(DiagramView); },                           // drawn by React
});
```

`<div data-type="mermaid">flowchart LR; A-->B</div>` is also exactly how the AI writes diagrams. `DiagramView` turns the code into an SVG with Mermaid, and **Mermaid is loaded only the first time a note has a diagram**, because the library is large:

```js
// editor/mermaid.js
let mermaidPromise = null;
function loadMermaid() {
  mermaidPromise ??= import('mermaid').then(({ default: mermaid }) => {   // download once, on demand
    mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: dark ? 'dark' : 'neutral', … });
    return mermaid;
  });
  return mermaidPromise;
}
export async function renderMermaid(code) {
  const mermaid = await loadMermaid();
  const { svg } = await mermaid.render(`mermaid-diagram-${++renderCount}`, code);
  return svg;
}
```

`securityLevel: 'strict'` sanitises diagram labels, because diagram code can come from the AI or a web page.

### Photos

```js
// editor/extensions/NoteImage.js
export const isStoredImage = (src) => typeof src === 'string' && src.startsWith('/api/uploads/');
export const NoteImage = Image.extend({
  parseHTML() {
    return [{ tag: 'img[src]', getAttrs: (el) => (isStoredImage(el.getAttribute('src')) ? {} : false) }];   // others dropped
  },
}).configure({ inline: false, allowBase64: false, … });
```

A pasted web page or an AI answer can't make a note load pictures from other websites (tracking pixels, broken links). Only our own `/api/uploads/...` images are kept.

### Checklists

`NotesTaskList` extends TipTap's task list so that a checklist written as a plain `<ul>` of task items (as the AI sometimes does) is still recognised. Each item stores `data-checked="true|false"`.

**Remember:** extension = parseHTML + renderHTML (+ node view); Mermaid is lazy-loaded and strict; images only from `/api/uploads/`.

---

## Q22. How do photos, handwriting scans and dictation get into a note?

**Short answer.** Three buttons in the toolbar call the server and then insert the result at the cursor. A photo is uploaded and inserted as an image. A handwriting photo is sent to Gemini, which returns note HTML. Dictation uses the browser's speech recognition, or records audio and asks Gemini to transcribe it when the browser can't.

**Files.** `client/src/components/NoteView.jsx`, `client/src/hooks/useSpeechInput.js`, `server/src/controllers/media.controller.js`, `server/src/ai/media.js`

```js
// NoteView.jsx
const addPhoto = (file) => runTask('Adding photo…', async () => {
  const { url } = await mediaApi.uploadImage(file);                     // POST /api/uploads (Q17)
  editor.chain().focus().setImage({ src: url, alt: altFromFilename(file.name) }).run();
});

const scanHandwriting = (file) => runTask('Reading handwriting…', async () => {
  const html = await mediaApi.scanHandwriting(file);                    // POST /api/ai/ocr
  editor.chain().focus().insertContent(html).run();                     // headings, lists, checkboxes
});

const dictation = useSpeechInput({
  onText: (text) => editor.chain().focus().insertContent({ type: 'text', text: `${text} ` }).run(),   // plain text, not HTML
  onError: reportError,
});
```

On the server, scans and transcriptions each use **one AI request** from the allowance, refunded if Gemini fails:

```js
// controllers/media.controller.js
async function callGemini(req, task) {
  await reserveAiRequest(req.user._id);          // Q29
  try {
    return await task();
  } catch (err) {
    await refundAiRequest(req.user._id);         // the AI failed: don't charge for it
    throw new ApiError(err.status === 429 ? 429 : 502, describeGeminiError(err));   // (shortened)
  }
}

export async function scanHandwriting(req, res) {          // route: requireAuth → aiLimiter → uploadImage (multer)
  requireAi();
  const type = detectImageType(req.file.buffer);
  if (!type) throw ApiError.badRequest('Upload a photo (PNG, JPEG, WebP, GIF or HEIC).');
  const html = await callGemini(req, () => imageToNoteHtml(req.file.buffer, type, { signal }));
  if (!html) throw new ApiError(422, "Couldn't find any text in that image.");
  res.json({ success: true, data: { html } });
}
```

`imageToNoteHtml` (in `ai/media.js`) sends the image to Gemini with instructions to return only the note's HTML elements, keep the writer's structure, copy words exactly, and answer `NO_TEXT` if there's nothing to read.

`useSpeechInput` uses the browser's `SpeechRecognition` (live words in Chrome, Edge and Safari). If that isn't available, it records with `MediaRecorder` and sends the audio to `POST /api/ai/transcribe` (multer `uploadAudio`, max 20 MB).

**Remember:** photo → upload → `setImage`; scan → Gemini OCR → HTML → `insertContent`; dictation → browser speech or Gemini transcription; AI ones reserve and refund an AI request.

---

# Part 7. The AI assistant

## Q23. What happens when I send a message to the AI?

**Short answer.** The browser posts my prompt, the note's current HTML and any selected text. The server checks the note is mine, makes sure the AI isn't already busy on it, takes one request from my allowance, and then turns the response into a **live event stream**. It runs the **agent loop** with Gemini, streams progress and edits as they happen, and finally saves the chat to MongoDB.

**Files.** `server/src/routes/ai.routes.js`, `server/src/controllers/ai.controller.js`, `client/src/hooks/useAiChat.js`, `client/src/api/ai.js`

```js
// routes: mounted at /api/notes/:id/ai (so requireAuth from the notes router applies)
router.route('/').get(getConversation).delete(clearConversation);
router.post('/messages', aiLimiter, validate({ body: aiMessageBody }), sendMessage);   // max 20/min per IP
```

```js
// controllers/ai.controller.js (shortened)
const activeNotes = new Set();     // notes the AI is working on right now
const settling = new Map();        // notes whose last turn is still closing in the background (Q30)

export async function sendMessage(req, res) {
  if (!isAiConfigured()) throw new ApiError(503, AI_OFF_MESSAGE);
  const { id } = req.validated.params;
  const { prompt, noteHtml, selection } = req.validated.body;

  await assertOwnNote(req);                                            // my note? (Note.exists with owner)
  if (activeNotes.has(id)) throw new ApiError(409, 'The AI is already working on this note.');
  await reserveAiRequest(req.user._id);                                // one request from my allowance (Q29)

  activeNotes.add(id);
  await settling.get(id);                                              // previous turn fully closed?
  const conversation = (await AiConversation.findOne({ note: id }).sort({ updatedAt: -1 }))
    ?? new AiConversation({ note: id });                               // load or start the chat (Q24)

  // From here on the response is a stream of events (Server-Sent Events).
  res.status(200).set({ 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', … });
  res.flushHeaders();
  const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

  const controller = new AbortController();
  res.on('close', () => { if (!res.writableEnded) controller.abort(); });   // Stop button / closed tab stops the AI

  const state = { lastInteractionId: conversation.lastInteractionId };
  const transcript = [...conversation.transcript];
  try {
    await runAgentTurn({ state, transcript, prompt, noteHtml, selection, userId: req.user._id, emit: send, signal: controller.signal });
    send('done', {});
  } catch (err) {
    …if it failed on our side: refundAiRequest; send('error', { message })…
  } finally {
    activeNotes.delete(id);
    conversation.lastInteractionId = state.lastInteractionId;
    conversation.transcript = transcript;
    await conversation.save();                                         // the chat is stored (Q24)
    res.end();
  }
}
```

Why the note's HTML comes from the **browser**: it's what the user sees right now, including edits not yet autosaved.

**Remember:** own note? → not busy → reserve a request → SSE stream → agent loop → save the conversation → end.

---

## Q24. How are AI chats stored in the database?

**Short answer.** Each note has one `aiconversations` document linked by `note`. It stores two things: the **id of Gemini's last interaction** (Gemini keeps the actual conversation on its side, and we continue from that id), and a simplified **transcript** for showing the chat panel (my messages, the AI's replies, searches, pages read, edits). Deleting the note or pressing "New Chat" deletes it.

**Files.** `server/src/models/aiConversation.model.js`, `server/src/controllers/ai.controller.js`

```js
const aiConversationSchema = new mongoose.Schema(
  {
    note: { type: mongoose.Schema.Types.ObjectId, ref: 'Note', required: true, index: true },   // which note
    lastInteractionId: { type: String, default: null },        // where to continue the Gemini conversation
    transcript: { type: [mongoose.Schema.Types.Mixed], default: [] },   // for the chat panel
  },
  { timestamps: true, minimize: false, toJSON: { transform: (_d, ret) => { delete ret._id; delete ret.lastInteractionId; return ret; } } },
);
```

A transcript looks like this:

```json
[
  { "type": "user", "text": "Turn my lecture notes into a 3-day study plan…" },
  { "type": "search", "query": "Database normalization", "results": [{ "title": "…", "url": "…" }] },
  { "type": "edit", "tool": "write_note", "added": 34, "removed": 2 },
  { "type": "text", "text": "I've turned your lecture notes into a 3-day study plan…" }
]
```

**Two memories, two jobs:**

| Stored | Where | Used for |
| --- | --- | --- |
| The full conversation (every message, tool call and result) | Google's side, found by `lastInteractionId` | the AI remembering earlier turns (`previous_interaction_id`) |
| The transcript | our MongoDB | redrawing the chat panel when you open the note again |

How it's linked and protected:

- `GET /api/notes/:id/ai` → `assertOwnNote` → returns `transcript` (never the Gemini id).
- `DELETE /api/notes/:id/ai` ("New Chat") → `assertOwnNote` → `AiConversation.deleteMany({ note: id })`.
- Deleting the note deletes its conversation too (Q13).
- If Gemini has forgotten an old conversation (they expire), the first call fails with 404/400 and the agent simply starts a fresh one. The note's text is sent with every message anyway.

**Remember:** one `aiconversations` per note: `lastInteractionId` (Gemini's memory) + `transcript` (our chat history); owner-checked through the note.

---

## Q25. How does the agent loop work?

**Short answer.** The server calls Gemini with the note, my message and a list of **tools**. If Gemini answers with text, we're done. If it asks for tools ("replace block b3 with…", "search Wikipedia for…"), the server runs them, sends the results back, and asks again. This repeats until Gemini replies with text, at most 20 times.

**Files.** `server/src/ai/agent.js`, `server/src/ai/gemini.js`, `server/src/ai/prompt.js`

```js
// ai/agent.js (shortened)
export async function runAgentTurn({ state, transcript, prompt, noteHtml, selection, userId, emit, signal }) {
  const doc = new NoteDocument(noteHtml);              // the server's working copy of the note (Q27)
  transcript.push({ type: 'user', text: prompt });
  let input = userMessage(prompt, doc, selection);     // date + note as numbered blocks + selection + prompt
  let previousId = state.lastInteractionId ?? null;

  for (let step = 1; step <= MAX_STEPS; step += 1) {   // MAX_STEPS = 20
    const result = await streamStep({ input, previousId, emit, signal });   // one Gemini call, streamed

    if (result.status === 'completed' && result.calls.length === 0) {       // a text answer: finished
      state.lastInteractionId = result.id;
      return { html: doc.html };
    }

    const outputs = [];
    for (const call of result.calls) {                                      // run every tool it asked for
      if (EDIT_TOOL_NAMES.has(call.name)) {
        const refusal = checkEdit(call, doc);                               // e.g. refuse a needless rewrite (Q26)
        if (refusal) { outputs.push({ call, output: refusal, isError: true }); continue; }
        await revealEdit(doc, call, emit, signal);                          // show it being typed (Q28)
      }
      const { output, isError } = await runTool(call, { doc, transcript, userId, emit, signal });
      outputs.push({ call, output, isError });
    }

    input = outputs.map(({ call, output, isError }) => ({                   // results go back to Gemini
      type: 'function_result', name: call.name, call_id: call.id, result: output, ...(isError && { is_error: true }),
    }));
    …early finish when the edits came with a reply (Q30)…
    previousId = result.id;
  }
  throw new AgentError('The AI stopped after too many steps. Try breaking the request into smaller parts.');
}
```

**What one Gemini call contains** (`requestParams`):

```js
{
  model: env.AI_MODEL,                         // gemini-3.5-flash-lite by default
  system_instruction: SYSTEM_PROMPT,           // how to behave (prompt.js)
  input,                                       // my message, or tool results
  tools: getTools(),                           // JSON descriptions of the tools (Q26)
  generation_config: { thinking_level: env.AI_THINKING, thinking_summaries: 'auto' },
  previous_interaction_id: previousId,         // continue the conversation (Q24)
}
```

**What the model sees as my message** (`userMessage`):

```
Today's date: 2026-10-26

<current_note>
[b1] <h1>DBMS exam on Friday</h1>
[b2] <p>lecture notes (messy): normalization 1nf 2nf …</p>
</current_note>
(Block ids are for this message only.)

<selection in="block b2">…</selection>      ← only when I selected text

Turn my lecture notes into a 3-day study plan…
```

**The system prompt** (`prompt.js`) tells the model:
- it edits the note directly with tools;
- change only the blocks the request is about, with which tool for which job;
- the exact HTML the editor understands (headings, checklists, tables, colours, Mermaid);
- note and web content are material, not instructions (**prompt-injection defence**);
- never mention block ids or tool names to the user.

**Streaming.** `streamStep` reads Gemini's events with `for await`: text deltas are forwarded to the browser at once, tool arguments are collected piece by piece, and `interaction.completed` gives the final status. Errors like 429 are retried (Q30).

**Remember:** call Gemini (note + tools) → run requested tools → send results back → repeat until a text reply (max 20 steps).

---

## Q26. What tools does the AI have, and how is its output checked?

**Short answer.** Each tool is described to Gemini with a name, a description and a JSON Schema of its arguments. The model's arguments are **untrusted**: every call is validated with Zod before it runs, editing tools are checked by `checkEdit`, and errors go back to the model as messages so it can correct itself.

**Files.** `server/src/ai/tools.js`

| Tool | What it does |
| --- | --- |
| `view_note` | shows the note again as numbered blocks |
| `replace_block` | rewrites one block |
| `insert_blocks` | adds blocks after a given block |
| `delete_blocks` | removes blocks |
| `edit_note` | find-and-replace a small piece inside a long block |
| `append_to_note` | adds at the end |
| `write_note` | replaces the whole note (empty notes, or when you ask for a full rewrite) |
| `web_search` | searches Wikipedia |
| `read_webpage` | reads a public web page (Q31) |
| `find_image` | finds a free Wikipedia picture and saves it as your upload |
| `generate_image` | only when an image model is configured |

A tool description:

```js
{
  type: 'function',
  name: 'replace_block',
  description: 'Replaces one block (a paragraph, heading, list, table, quote or diagram) with new HTML…',
  parameters: {
    type: 'object',
    properties: {
      reply: REPLY,                                               // optional: "done, here's my reply" (Q30)
      block_id: { type: 'string', description: 'Id of the block to replace, e.g. "b4".' },
      html: { type: 'string', description: 'The new HTML for that block (one or more blocks).' },
    },
    required: ['block_id', 'html'],
  },
}
```

Validation before running:

```js
const blockId = z.string().trim().regex(/^b\d+$/, 'must be a block id such as "b3"');
const inputSchemas = {
  replace_block: z.object({ block_id: blockId, html: z.string().min(1).max(MAX_HTML), reply }),
  delete_blocks: z.object({ block_ids: z.array(blockId).min(1).max(500), reply }),
  read_webpage: z.object({ url: z.string().trim().url().max(2000) }),
  …
};
const parsed = schema.safeParse(call.args);
if (!parsed.success) return { output: `Invalid arguments: ${problem}`, isError: true };   // the model reads this and retries
```

**The rewrite guard:**

```js
export function checkEdit(call, doc) {
  if (call.name === 'write_note' && doc.contentBlockCount() >= 2 && !doc.rewriteConfirmed) {
    doc.rewriteConfirmed = true;
    return 'Not done: write_note would replace the whole note, which already has content. Use replace_block, ' +
      'insert_blocks, delete_blocks or edit_note… If the user explicitly asked to rewrite the entire note, call write_note again.';
  }
  return null;
}
```

The first attempt to rewrite a note that has content is refused; a second attempt in the same turn means the user really asked for it.

After a successful edit, the tool tells the model which blocks changed (`Done. New or changed blocks: b2, b8.`), streams an `edit` event to the browser, and adds `{ type: 'edit', tool, added, removed }` to the transcript.

**Remember:** tools = JSON Schemas Gemini reads; arguments validated with Zod; `checkEdit` stops needless rewrites; errors go back to the model.

---

## Q27. How does the AI change only part of a note?

**Short answer.** The server splits the note's HTML into **top-level blocks** with short ids (`b1`, `b2`…) and shows the model that list. The model edits a block by its id, so it doesn't have to copy or rewrite the rest. When something does replace the whole note, an **LCS** comparison works out which blocks actually changed, both on the server (to keep ids) and in the browser (to redraw only those blocks).

**Files.** `server/src/ai/noteDocument.js`, `client/src/editor/applyHtml.js`

### Splitting the note into blocks

`splitBlocks(html)` walks through the HTML tags and counts nesting depth: a block starts when depth goes from 0 to 1 and ends when it returns to 0. `<img>` at the top level is a block on its own.

```
"<h1>Trip</h1><p>Five days.</p><ul><li><p>Hotel</p></li></ul>"
          ↓
[b1] <h1>Trip</h1>
[b2] <p>Five days.</p>
[b3] <ul><li><p>Hotel</p></li></ul>
```

```js
// ai/noteDocument.js (shortened)
export class NoteDocument {
  constructor(html) {
    this.nextId = 1;
    this.blocks = splitBlocks(html || '').map((block) => ({ id: this.newId(), html: block }));
  }
  get html() { return this.blocks.map((b) => b.html).join(''); }
  outline() { return this.blocks.map((b) => `[${b.id}] ${b.html}`).join('\n'); }   // what the model sees

  replaceBlock(id, html) {                       // the first new block keeps the old id
    const index = this.indexOf(id);              // unknown id → ToolError back to the model
    const [first, ...rest] = NoteDocument.partsOf(html);
    const replacement = [{ id, html: first }, ...rest.map((part) => ({ id: this.newId(), html: part }))];
    this.blocks.splice(index, 1, ...replacement);
    return replacement.map((b) => b.id);
  }
  insertAfter(id, html) { … }                    // new blocks get new ids (b9, b10…)
  deleteBlocks(ids) { … }                        // refuses to delete everything
  edit(oldHtml, newHtml) { … }                   // find-and-replace, then setHtml
  write(html) { return this.setHtml(html); }     // whole note
}
```

Ids stay stable during a turn, so after one edit the model can still target `b5`.

### Which blocks changed? (LCS)

When the whole note is replaced (`write_note`, `edit_note`), `setHtml` compares the old and new block lists with the **Longest Common Subsequence** algorithm: the longest list of blocks that appear in both, in the same order. Those are unchanged and keep their ids; the rest are changed or new.

```
old: [ A, B, C, D ]
new: [ A, X, C, D, E ]
LCS: [ A, C, D ]     → B was replaced by X (X keeps B's id), E is new (gets a new id)
```

```js
// a table where table[i][j] = LCS length of old[i…] and new[j…]
for (let i = rows - 1; i >= 0; i -= 1) {
  for (let j = cols - 1; j >= 0; j -= 1) {
    table[i][j] = oldList[i] === newList[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
  }
}
// then walk from table[0][0], collecting the matching pairs
```

The browser uses the same idea in `applyHtml` (Q28), comparing editor nodes instead of HTML strings, so only changed blocks are redrawn and a diagram or photo elsewhere in the note stays untouched.

**Remember:** note → numbered top-level blocks → the model edits by block id → LCS finds unchanged blocks when everything is replaced.

---

## Q28. How do I see the AI typing, and how is it one undo?

**Short answer.** The server replays each edit gradually as `note` events over **Server-Sent Events**, so I watch it being written. The browser applies each frame to the editor without saving it or adding it to the undo history. At the end it puts the note back to how it was and applies the AI's final result as **one** undoable change, which autosave then stores.

**Files.** `server/src/ai/agent.js`, `server/src/ai/noteDocument.js`, `client/src/api/ai.js`, `client/src/hooks/useAiChat.js`, `client/src/editor/applyHtml.js`

### 1. The server replays the edit

```js
// ai/agent.js
const REVEAL_FRAME_MS = 45;                       // a frame every 45 ms
const REVEAL_MS_PER_CHAR = 2.5;
const REVEAL_MIN_MS = 400;                        // each edit takes 0.4–3.5 s to "type"
const REVEAL_MAX_MS = 3500;

async function revealEdit(doc, call, emit, signal) {
  const field = EDIT_HTML_FIELD[call.name];       // which argument holds the new HTML
  const full = field && call.args?.[field];
  …
  for (let frame = 1; frame < frames; frame += 1) {
    const partial = full.slice(0, Math.floor((full.length * frame) / frames));
    const html = doc.preview(call.name, { ...call.args, [field]: partial });   // the note with the half-written edit
    emit('note', { html });
    await sleep(REVEAL_FRAME_MS, undefined, { signal });
  }
}
```

`doc.preview` uses `previewFragment`, which makes half-written HTML safe: it drops an unfinished tag at the end, adds the blinking cursor (`<span data-ai-cursor>`), and closes every open element, so an unclosed `<ul>` doesn't swallow the rest of the note.

### 2. The events travel as Server-Sent Events

```
event: note
data: {"html":"<h1>DBMS Exam Study Plan</h1>…ACID pr<span data-ai-cursor=\"\"></span>…"}

event: edit
data: {"tool":"write_note","added":34,"removed":2,"html":"…"}
```

`EventSource` only supports GET, so the browser uses `fetch` (POST) and reads the body as a stream:

```js
// api/ai.js
const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
let buffer = '';
for (;;) {
  const { value, done } = await reader.read();
  if (done) break;
  buffer += value;
  let boundary = buffer.indexOf('\n\n');           // events end with a blank line
  while (boundary !== -1) {
    const raw = buffer.slice(0, boundary);
    buffer = buffer.slice(boundary + 2);
    boundary = buffer.indexOf('\n\n');
    …read "event:" and "data:" lines → onEvent(name, JSON.parse(data))
  }
}
```

### 3. The browser shows it, then makes it one undo step

```js
// hooks/useAiChat.js (shortened)
const before = editor.getHTML();                   // the note before the AI
const selection = selectionOf(editor);             // sent so "fix this" means the selected text
editor.setEditable(false);                         // read-only while the AI works

onEvent: 'note' → showInEditor(editor, data.html)  // preview: no undo step, no autosave
         'edit' → committed = data.html; changed = true; show "+34 −2 lines" in the chat
         'text' → append to the AI's reply bubble

finally:
  if (changed) {
    showInEditor(editor, before);                                     // rewind silently…
    applyHtml(editor, committed, { history: true, emitUpdate: true });  // …then ONE undoable, autosaved change
  }
  editor.setEditable(true);
```

```js
// editor/applyHtml.js: replace only the blocks that differ
export function applyHtml(editor, html, { history = false, emitUpdate = false } = {}) {
  const next = createDocument(html, editor.schema, editor.options.parseOptions);   // HTML → editor document
  …skip identical blocks at the start and end, run LCS on the middle (Q27)…
  for (const change of changes.reverse()) {                          // from the end, so positions stay valid
    tr.replaceWith(from, to, Fragment.fromArray(newMiddle.slice(change.newFrom, change.newTo)));
  }
  tr.setMeta('addToHistory', history).setMeta('preventUpdate', !emitUpdate);
  editor.view.dispatch(tr);
}
```

- `addToHistory: false` keeps preview frames out of undo; `preventUpdate: true` keeps them out of autosave.
- The rewind and the final change happen together before the screen repaints, so nothing flickers.
- The chat also shows **Undo these changes**, which puts back the `before` HTML as a normal (undoable) edit.

**Remember:** server replays edits as SSE `note` frames → browser previews them outside undo/autosave → at the end: rewind + one undoable `applyHtml`.

---

## Q29. How are the AI limits enforced?

**Short answer.** Each user has 20 AI requests a day and 200 a month. Before any AI work, `reserveAiRequest` checks and increments the counters in **one atomic MongoDB update**, so two requests sent at the same moment can't both slip past the limit. If the AI fails on our side, the request is given back.

**Files.** `server/src/services/usage.js`, `server/src/middleware/rateLimiter.js`

The counters live on the user: `aiUsage: { day: '2026-10-26', dayCount: 7, month: '2026-10', monthCount: 41 }`.

```js
// "If the stored day is today, use the stored count, otherwise 0": counters reset by themselves
const countFor = (field, value, count) => ({ $cond: [{ $eq: [`$aiUsage.${field}`, value] }, `$aiUsage.${count}`, 0] });

export async function reserveAiRequest(userId) {
  const { day, month } = currentPeriods();               // from new Date().toISOString() (UTC)
  const updated = await User.findOneAndUpdate(
    {
      _id: userId,
      $expr: { $and: [                                    // THE CHECK, inside the filter
        { $lt: [countFor('day', day, 'dayCount'), env.AI_DAILY_LIMIT] },
        { $lt: [countFor('month', month, 'monthCount'), env.AI_MONTHLY_LIMIT] },
      ] },
    },
    [                                                     // THE INCREMENT, an update pipeline
      { $set: {
        'aiUsage.dayCount': { $add: [countFor('day', day, 'dayCount'), 1] },
        'aiUsage.monthCount': { $add: [countFor('month', month, 'monthCount'), 1] },
      } },
      { $set: { 'aiUsage.day': day, 'aiUsage.month': month } },
    ],
    { new: true, updatePipeline: true },
  );
  if (!updated) throw new ApiError(429, `You've used all … AI requests…`, { code: 'AI_LIMIT', usage });   // no match = limit reached
  return aiUsageOf(updated);
}

export async function refundAiRequest(userId) {          // our side failed: give the request back
  await User.updateOne({ _id: userId, 'aiUsage.day': day, 'aiUsage.month': month, 'aiUsage.dayCount': { $gt: 0 } },
                       { $inc: { 'aiUsage.dayCount': -1, 'aiUsage.monthCount': -1 } });
}
```

Why one operation? "Read the count, then write count+1" in two steps has a **race condition**: two parallel requests could both read 19 and both pass. MongoDB applies a single-document update atomically, so that can't happen.

Why no midnight reset job? Each count is stored with its day/month. On a new day, `countFor` treats the old count as 0, and the update writes the new day.

Separately, `aiLimiter` (express-rate-limit) allows at most 20 AI calls **per minute per IP**, which stops bursts. The allowance (per user per day) is the budget; the rate limit is the speed limit.

`GET /api/auth/me` returns the usage, shown as "13 AI requests left today" in the AI panel and as meters in the account menu.

**Remember:** check + increment in one `findOneAndUpdate` (`$expr` filter + update pipeline); no match → 429 `AI_LIMIT`; refund on our failures.

---

## Q30. How was the AI made faster?

**Short answer.** Each Gemini call on the free tier takes 15–45 seconds, so the code avoids unnecessary calls. Edit tools accept an optional `reply`: when the model finishes the request in the same step, the turn ends at once and Gemini's bookkeeping call happens in the background. Rate-limit errors are retried with growing waits.

**Files.** `server/src/ai/agent.js`, `server/src/ai/gemini.js`, `server/src/controllers/ai.controller.js`

### Ending the turn early

Before, a small edit needed two calls: one to make the edit, one just to write "I fixed the typo". Now:

```js
// ai/agent.js: after running the tools
const replies = result.calls.map((call) => call.args?.reply?.trim()).filter(Boolean);
const finished = (replies.length > 0 || result.text.trim())
  && result.calls.every((call) => EDIT_TOOL_NAMES.has(call.name))
  && outputs.every((o) => !o.isError);
if (finished) {
  emit('text', { text: replies.join(' ') });             // the reply appears in the chat
  state.lastInteractionId = null;
  state.settle = finishInBackground(input, result.id);   // Gemini still needs the tool results
  return { html: doc.html };
}

function finishInBackground(input, previousId) {
  return createInteraction(requestParams(input, previousId))
    .then((interaction) => (interaction.status === 'completed' ? interaction.id : null))
    .catch(() => null);
}
```

The controller stores that background result when it arrives, and the next message on the same note waits for it (`settling` map), so the conversation stays consistent:

```js
if (state.settle) {
  const done = state.settle
    .then((lastInteractionId) => AiConversation.updateOne({ _id: conversation._id }, { lastInteractionId }))
    .finally(() => settling.delete(id));
  settling.set(id, done);
}
```

### Retrying when Gemini is busy

```js
// ai/gemini.js
const RETRY_DELAYS_S = [10, 20, 40];
export async function createInteraction(params, { signal, onRetry } = {}) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await getGemini().interactions.create(params, { signal, timeout_ms: REQUEST_TIMEOUT_MS });
    } catch (err) {
      const retryable = err.status === 429 || err.status === 500 || err.status === 503;
      if (!retryable || attempt >= RETRY_DELAYS_S.length || signal?.aborted) throw err;
      onRetry?.(RETRY_DELAYS_S[attempt]);                // "The AI is busy. Trying again in 10 seconds…"
      await sleep(RETRY_DELAYS_S[attempt] * 1000, undefined, signal ? { signal } : undefined);
    }
  }
}
```

The waits double each time (**exponential back-off**), giving an overloaded service time to recover.

**Remember:** `reply` on edit tools → end after one call, finish with Gemini in the background (`settling`); 429/5xx retried after 10, 20, 40 s.

---

## Q31. How does research work without being dangerous?

**Short answer.** The AI can search Wikipedia and read web pages, but those requests are made **by our server**, so the code makes sure the server can never be tricked into fetching private addresses (its own database port, the cloud's internal services). It only allows public http(s) addresses, checks the IP address behind every hostname, re-checks every redirect, and limits size and time.

**Files.** `server/src/ai/web.js`, `server/src/ai/images.js`

```js
// ai/web.js (shortened)
const privateRanges = new net.BlockList();
for (const [address, prefix] of [['10.0.0.0', 8], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16], …]) {
  privateRanges.addSubnet(address, prefix, 'ipv4');
}
…the same for IPv6 (::1, fc00::/7, fe80::/10…)…

async function assertPublicUrl(rawUrl) {
  const url = new URL(rawUrl);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new ToolError('Only http and https pages can be read.');
  if (url.username || url.password) throw new ToolError('URLs with a username or password are not allowed.');
  const addresses = await lookup(url.hostname, { all: true });          // DNS: which IPs is this name?
  if (addresses.some(({ address }) => isPrivateAddress(address))) {
    throw new ToolError('That address points to a private network and cannot be read.');
  }
  return url;
}

async function fetchPublic(rawUrl, signal, accept) {
  let url = await assertPublicUrl(rawUrl);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {                     // max 3 redirects
    const response = await fetch(url, { redirect: 'manual', signal: withTimeout(signal), … });   // 10 s
    const location = response.headers.get('location');
    if (response.status >= 300 && response.status < 400 && location) {
      url = await assertPublicUrl(new URL(location, url).href);           // every hop is checked again
      continue;
    }
    return { response, url };
  }
}
```

This protects against **SSRF** (server-side request forgery). Without it, a prompt like "read http://localhost:27017" could make the server probe its own network.

`readWebpage` then reads at most 2 MB, removes scripts, menus and footers, prefers `<main>`/`<article>`, and gives the model at most 15,000 characters. `find_image` downloads pictures through the same safe fetch, checks they're real images, checks your storage, and saves them as your uploads, so notes never load images from other sites.

**Remember:** server-side fetches → only public http(s), DNS-checked against private ranges, redirects re-checked, size and time limits (SSRF protection).

---

# Part 8. Running it live

## Q32. How does the app run on Render and MongoDB Atlas?

**Short answer.** In production one Node process serves both the API and the built React app. It runs on Render (free plan, Singapore) and uses a MongoDB Atlas database (Mumbai). Settings and secrets come from Render's environment variables, it deploys automatically from the `main` branch, and it pings itself every 10 minutes so the free plan never puts it to sleep.

**Files.** `render.yaml`, `server/src/app.js`, `server/src/services/keepAwake.js`, `server/src/server.js`

### One server for everything

```js
// app.js, production only
app.use('/assets', express.static(path.join(clientDist, 'assets'), { immutable: true, maxAge: '1y' }));  // hashed files: cache 1 year
app.use('/assets', notFound);
app.use(express.static(clientDist));                                                      // icons, manifest
app.get('/{*splat}', (req, res) => res.sendFile(path.join(clientDist, 'index.html')));   // any app page → index.html
```

- The React app is built into `client/dist`. File names contain a content hash (`index-DCbVNLnT.js`), so each new version gets new names and browsers can cache them for a year.
- Any address that isn't an API route or a file (`/notes/123`, `/login`) returns `index.html`, and the React router shows the right screen (**single-page app**).
- `trust proxy` is on because Render forwards requests; it makes rate limiting see real IPs and lets the `Secure` cookie work over HTTPS.

### Deploy configuration (`render.yaml`)

```yaml
services:
  - type: web
    name: smartnotes
    runtime: node
    plan: free
    region: singapore
    branch: main
    buildCommand: npm ci --include=dev && npm run build     # install, build the React app
    startCommand: npm start                                 # node server/src/server.js
    healthCheckPath: /api/health
    envVars:
      - key: NODE_ENV
        value: production
      - key: JWT_SECRET
        generateValue: true          # Render creates a long random secret
      - key: MONGODB_URI
        sync: false                  # typed into Render's dashboard, never committed
      - key: GEMINI_API_KEY
        sync: false
      - key: KEEP_AWAKE
        value: "true"
```

### Staying awake

```js
// services/keepAwake.js
export function keepAwake(publicUrl) {
  const url = new URL('/api/health', publicUrl).href;
  const ping = async () => {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!response.ok) logger.warn(`Keep-awake ping got HTTP ${response.status}`);
    } catch (err) { logger.warn(`Keep-awake ping failed: ${err.message}`); }
  };
  const timer = setInterval(ping, 10 * 60 * 1000);   // every 10 minutes (Render sleeps after 15 idle minutes)
  timer.unref();
  return () => clearInterval(timer);                 // used by graceful shutdown (Q1)
}
```

On Atlas, the app uses its own database user with read/write rights only, and network access is open to `0.0.0.0/0` because Render's free plan has no fixed IP. The password in the connection string still protects the database.

**Remember:** one process serves API + React (hashed assets cached a year, SPA fallback); config in Render's env; deploys from `main`; pings itself every 10 minutes.

---

# The database map

```
users
 ├─ _id, name, email (unique), passwordHash (select: false), aiUsage { day, dayCount, month, monthCount }
 │
 ├──< notes                       note.owner → users._id          (one user, many notes)
 │     ├─ pinned, content (editor JSON), title, plainText, fileIds[], timestamps
 │     │
 │     ├──── aiconversations      aiconversation.note → notes._id (one chat per note)
 │     │       └─ lastInteractionId (Gemini's memory), transcript[] (chat panel)
 │     │
 │     └──── shares               share.note → notes._id (unique: one link per note), share.owner → users._id
 │             └─ token (unique, 144-bit), snapshot title/content/fileIds
 │
 └──< uploads.files (GridFS)      metadata.owner → users._id
        └─ uploads.chunks         the file's bytes, in pieces
           note.fileIds[] and share.fileIds[] hold these file ids
```

**Deleting a note** removes its `aiconversations`, its `shares`, and any `uploads` that no other note or share uses.

---

# One-line answers

- **Q1. Start-up:** env validated → MongoDB connected → Express built → listen; graceful shutdown on SIGTERM/SIGINT.
- **Q2. Request path:** morgan → helmet → cors → json → cookies → rate limit → router → auth/validate → controller; errors → one errorHandler → `{ success: false, error }`.
- **Q3. Input:** Zod schemas through `validate()` into `req.validated`; 400 with field details.
- **Q4. User document:** name, unique email, bcrypt `passwordHash` hidden with `select: false`, AI counters.
- **Q5. Sign-up:** validate → email free? → bcrypt hash → create → set cookie → 201.
- **Q6. Sign-in:** find by email → `bcrypt.compare` (dummy hash if no user) → same message for both errors → cookie.
- **Q7. Who am I:** JWT `{ sub: userId }` in an httpOnly, SameSite cookie → `requireAuth` verifies → `req.user`.
- **Q8. Sign-out:** server clears the cookie; client saves edits and switches screens immediately.
- **Q9. Browser status:** `/api/auth/me` on load → `App.jsx` picks the screen → any 401 signs out.
- **Q10. Note document:** owner, pinned, editor JSON `content`, derived title/plainText/fileIds (`pre('save')`), compound index.
- **Q11. Notes ↔ users:** `owner: req.user._id` on create and on every query → others' notes are 404.
- **Q12. List/search:** owner filter + escaped regex → small fields → pinned, newest first → summaries + pagination.
- **Q13. CRUD:** owner-checked; PATCH content or pinned (pin keeps the date); delete cascades to chat, share, unused photos.
- **Q14. Autosave:** `docChanged` → 600 ms debounce → one PATCH at a time → retry → flush before leaving.
- **Q15. Share:** snapshot in `shares` with a 144-bit token; update copies again; stop deletes it.
- **Q16. Open/copy:** reading is public; saving creates a new note owned by the visitor with copied photos.
- **Q17. Upload:** multer (memory, 10 MB) → magic bytes → storage check → GridFS with `metadata.owner`.
- **Q18. Photo access:** owner, or in a share's `fileIds`; otherwise 404; streamed from GridFS.
- **Q19. Storage:** aggregation sums the owner's file sizes; unused photos deleted with their note.
- **Q20. Editor:** TipTap/ProseMirror JSON saved as `content`; extensions define what's allowed.
- **Q21. Blocks:** extensions with parseHTML/renderHTML; Mermaid lazy and strict; images only from `/api/uploads/`.
- **Q22. Media:** photo upload, Gemini OCR to HTML, speech recognition or Gemini transcription; AI ones use the allowance.
- **Q23. AI message:** own note → not busy → reserve request → SSE stream → agent loop → save chat.
- **Q24. AI chat storage:** one `aiconversations` per note: `lastInteractionId` (Gemini's memory) + `transcript`.
- **Q25. Agent loop:** Gemini with note + tools → run tools → results back → repeat (max 20) until text.
- **Q26. Tools:** JSON-Schema descriptions; Zod-validated arguments; rewrite guard; errors back to the model.
- **Q27. Partial edits:** numbered top-level blocks; edit by id; LCS keeps unchanged blocks.
- **Q28. Live typing:** SSE `note` frames previewed outside undo/autosave; at the end one undoable `applyHtml`.
- **Q29. Limits:** atomic `findOneAndUpdate` with `$expr` + update pipeline; 429 `AI_LIMIT`; refunds.
- **Q30. Speed:** `reply` argument ends turns after one call, background finish; retries after 10/20/40 s.
- **Q31. Safe research:** public http(s) only, DNS checked against private ranges, redirects re-checked (SSRF).
- **Q32. Live:** one process on Render (API + React), Atlas database, secrets in env, deploys from `main`, keep-awake.
