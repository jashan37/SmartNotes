let notes = {}
let currUser = {}

function getCurrUser() {
    currUser = localStorage.getItem('currUser')
    if (currUser) {
        currUser = JSON.parse(currUser);
    } else {
        window.location.href = "/login"
    }
}


function loadNotes() {
    notes = localStorage.getItem("notes")
    notes = notes ? JSON.parse(notes) : {}
    if (notes) {
        notes = notes.filter((note) => {
           return note.user === currUser.email
        })
    }
}

function renderNotes(container) {
    for (let i in notes) {
        let note = document.createElement('div')
        note.className = "note-card"
        note.setAttribute("onclick",`openNote(${notes[i].id})`)
        note.innerHTML = `<div class="note-card-title">${notes[i].header}</div>
                <div class="note-card-preview">${notes[i].body}</div>
                <div class="note-card-date">${notes[i].date}</div>
        `
        container.appendChild(note)
    }
}

function openNote(noteId) {
    loadNotes()
    window.location.href = "/note"
    let note = notes.find((note) => {
        return note.id === noteId
    })
    if(note)
        localStorage.setItem("currNote", JSON.stringify(note));
    else
        localStorage.setItem("currNote", {});
}

document.addEventListener("DOMContentLoaded", () => {
    const container = document.getElementsByClassName("container")[0]
    const addNewNote = document.getElementsByClassName("btn-primary")[0]
    getCurrUser()
    loadNotes()
    renderNotes(container)
    addNewNote.addEventListener('click', (e) => {
        e.preventDefault()
        openNote()
    })
})