# SmartNotes

A simple notes app made with JavaScript.

## Start the app

```bash
npm install
npm run app
```

Open: http://localhost:5001

## What it can do

| Feature | What it does |
| --- | --- |
| Sign up | Creates a new account. |
| Sign in | Opens the app for an existing user. |
| Password check | Requires 8+ characters, a letter, number, and special character. |
| Create note | Adds a note with a title and content. |
| Edit note | Opens a note and saves changes. |
| Delete note | Removes a note. |
| My notes | Shows only the signed-in user's notes. |
| Profile | Shows the user's name, email, and note count. |
| Log out | Signs the user out. |
| Dark mode | Switches between light and dark themes. |
| Notifications | Shows messages for errors and actions. |
| Dates | Shows when each note was saved. |

## How data is saved

This version uses browser **localStorage**.

- Users and notes stay in the same browser.
- Notes are not stored in a database yet.
- Do not use real passwords: this is a learning project.

## Every function

### `app.js` - Server

| Part | What it does |
| --- | --- |
| `http.createServer(...)` | Creates the web server. |
| Route checks | Sends the correct page when a user opens a URL. |
| `server.listen(5001, ...)` | Starts the app on port `5001`. |

Routes served by this file:

| URL | Page or file |
| --- | --- |
| `/login` | Login page |
| `/signup` | Sign-up page |
| `/` | Notes home page |
| `/note` | Create or edit note page |
| `/profile` | Profile page |
| `/createyourfirstnote` | Empty-notes page |
| `/style.css` | App styles |
| `/user.js`, `/home.js`, `/note.js`, `/profile.js`, `/utils.js` | JavaScript needed by pages |

### `user.js` - Accounts

| Function | What it does |
| --- | --- |
| `validateUser(name, email, pass, cpass)` | Checks that sign-up fields are filled, the email is valid, the password is strong, and both passwords match. |
| `validateEmail(email)` | Checks that an email looks valid. |
| `createUser(name, email, pass)` | Makes a user object and adds it to the users list. |
| `storeUsers()` | Saves all users in browser localStorage. |
| `storeUser()` | Saves the currently signed-in user in localStorage. |
| `loadUsers()` | Loads saved users from localStorage. |
| `findUser(email)` | Finds a user by email address. |
| `DOMContentLoaded` listener | Connects sign-up and login buttons to their actions after the page opens. |

Sign-up checks whether the email is already registered. Login checks the email and password, then sends the user to the home page.

### `home.js` - Notes home page

| Function | What it does |
| --- | --- |
| `getCurrUser()` | Loads the signed-in user. Sends visitors to login if nobody is signed in. |
| `loadNotes()` | Loads notes from localStorage and keeps only the signed-in user's notes. |
| `formatDate(dateString)` | Changes a saved date into an easy format such as “Today at 3:20 PM”. |
| `renderNote(note)` | Creates the HTML card for one note. |
| `renderNotes()` | Shows all notes. Opens the empty-notes page if there are no notes. |
| `saveNotes()` | Saves the notes list in localStorage. |
| `deleteNote(noteId)` | Removes one note by its ID, saves the list, and refreshes the page. |
| `openNote(noteId)` | Saves the selected note as the current note and opens the note page. |
| `DOMContentLoaded` listener | Loads and displays notes when the page opens. It also connects the new-note button. |

### `note.js` - Create and edit notes

| Function | What it does |
| --- | --- |
| `getCurrUser()` | Loads the signed-in user or redirects to login. |
| `loadNotes()` | Loads notes saved in localStorage. |
| `openNote(header, body)` | Fills the title and content fields when editing an existing note. |
| `deleteCurrNote(noteId)` | Removes the note currently being edited and clears the current-note memory. |
| `createNote(header, body)` | Creates a new note or replaces the note being edited. It saves the title, content, user email, ID, and date. |
| `saveNotes()` | Saves all notes in localStorage. |
| `DOMContentLoaded` listener | Opens selected note data, connects Save, and clears current-note data when Back is pressed. |

### `profile.js` - Profile and logout

| Function | What it does |
| --- | --- |
| `getCurrUser()` | Loads the signed-in user or redirects to login. |
| `loadNotes()` | Loads notes from localStorage. |
| `loadUserDetails()` | Shows the user's first initial, name, email, and total number of notes. |
| `logOut()` | Removes login data and returns to the login page. |
| `DOMContentLoaded` listener | Loads profile information and connects the logout button. |

### `utils.js` - Small shared features

| Function or value | What it does |
| --- | --- |
| `showNotification(message, type)` | Shows a temporary success or error message. It disappears after 4 seconds. |
| `sunSvg` | Icon shown when dark mode is on; clicking changes to light mode. |
| `moonSvg` | Icon shown when light mode is on; clicking changes to dark mode. |
| `updateThemeIcons(isDark)` | Updates every theme button icon. |
| `toggleDarkMode()` | Changes between light and dark mode and saves the choice. |
| `DOMContentLoaded` listener | Restores the saved theme and connects theme-toggle buttons. |

## Pages

- `/signup` - Create an account
- `/login` - Sign in
- `/` - View notes
- `/note` - Create or edit a note
- `/profile` - View profile
