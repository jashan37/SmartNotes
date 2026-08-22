let notes = null
let currNote = null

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
        notes.filter((note) => {
           return note.user == currUser.email
        })
    } else
        notes = []
}

function openNote(header, body) {
    currNote = localStorage.getItem('currNote')
    if (currNote) {
        currNote = JSON.parse(currNote)
        header.value = currNote.header
        body.value = currNote.body
    }
}

function deleteCurrNote(noteId) {
    loadNotes()
    notes = notes.filter((note) => {
        return note.id != noteId
    })
    currNote = null
    localStorage.removeItem('currNote')
    saveNotes()
}

function createNote(header, body) {
    getCurrUser()
    loadNotes()
    let note = {
        id: currNote ? currNote.id : Date.now(),
        user: currUser.email,
        header: header,
        body: body,
        date: new Date().toLocaleString()
    }
    if (note.id == (currNote ? currNote.id : null)) {
        deleteCurrNote(currNote.id)
        createNote(header, body)
    } else {
        notes.unshift(note)
    }
    saveNotes()
}

function saveNotes() {
    localStorage.setItem('notes', JSON.stringify(notes))
}

document.addEventListener("DOMContentLoaded", () => {
    if(!getCurrUser()) return
    const header = document.getElementById("header")
    const body = document.getElementsByClassName("editor-content")[0]
    const save = document.getElementById("saveNote")
    const backButton = document.getElementsByClassName("btn-icon")[0]

    openNote(header,body)
    if (save) {
        save.addEventListener('click', (e) => {
            e.preventDefault()
            createNote(header.value, body.value)
            window.location.href = '/'
        })
    }

    if (backButton) {
        backButton.addEventListener('click', () => {
            localStorage.removeItem('currNote')
        })
    }

})