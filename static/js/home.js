let notes = null
let currUser = null

function getCurrUser() {
    currUser = localStorage.getItem('currUser')
    if (currUser) {
        currUser = JSON.parse(currUser);
        return true
    } else {
        window.location.href = "/signin"
        return false
    }
}


function loadNotes() {
    notes = localStorage.getItem("notes")
    notes = notes ? JSON.parse(notes) : null
    if (notes) {
        notes = notes.filter((note) => {
           return note.user == currUser.email
        })
    }
}

function formatDate(dateString) {
    if (!dateString) return '';
    const date = new Date(dateString);
    if (isNaN(date.getTime())) return dateString;
    
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    const isToday = date.getDate() === today.getDate() && date.getMonth() === today.getMonth() && date.getFullYear() === today.getFullYear();
    const isYesterday = date.getDate() === yesterday.getDate() && date.getMonth() === yesterday.getMonth() && date.getFullYear() === yesterday.getFullYear();

    const timeOptions = { hour: 'numeric', minute: '2-digit', hour12: true };
    const timeStr = date.toLocaleTimeString('en-US', timeOptions);

    if (isToday) {
        return `Today at ${timeStr}`;
    } else if (isYesterday) {
        return `Yesterday at ${timeStr}`;
    } else {
        const dateOptions = { month: 'long', day: 'numeric', year: 'numeric' };
        const dateStr = date.toLocaleDateString('en-US', dateOptions);
        return `${dateStr} at ${timeStr}`;
    }
}

function renderNote(note) {
    return `
        <div class="note-card" onclick="openNote(${note.id})">
            <button class="delete-note-btn btn-icon" style="position: absolute; top: 16px; right: 16px; width: 32px; height: 32px; box-shadow: none;" onclick="event.stopPropagation(); deleteNote(${note.id})">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="3 6 5 6 21 6"></polyline>
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                </svg>
            </button>
            <div class="note-card-title" style="padding-right: 32px;">${note.header}</div>
            <div class="note-card-preview">${note.body}</div>
            <div class="note-card-date">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 4px"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
                ${formatDate(note.date)}
            </div>
        </div>
    `;
}

function renderNotes() {
    if (!notes || notes.length === 0) {
        window.location.href = '/createyourfirstnote'
        return;
    }
    const container = document.querySelector(".notes-grid") || document.getElementsByClassName("container")[0];
    let allNotesHTML = '';
    for (let i in notes) {
        allNotesHTML += renderNote(notes[i]);
    }
    container.innerHTML = allNotesHTML;
}


function saveNotes() {
    
    localStorage.setItem('notes', JSON.stringify(notes))
}

function deleteNote(noteId) {
    loadNotes()
    notes = notes.filter((note) => {
        return note.id != noteId
    })
    saveNotes()
    renderNotes()
}

function openNote(noteId) {
    loadNotes()
    window.location.href = "/note"
    let note = notes.find((note) => {
        return note.id === noteId
    })
    if (note)
        localStorage.setItem("currNote", JSON.stringify(note));
}

document.addEventListener("DOMContentLoaded", () => {
    const addNewNote = document.getElementsByClassName("btn-primary")[0]
    const profileIcon = document.getElementById("home-profile")
    if(!getCurrUser()) return
    loadNotes()
    renderNotes()
    profileIcon.innerText = currUser.name[0].toUpperCase()
    addNewNote.addEventListener('click', (e) => {
        e.preventDefault()
        openNote()
    })
})