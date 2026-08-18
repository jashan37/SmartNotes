let notes = []
let currNote = {}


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
        notes.filter((note) => {
           return note.user == currUser.email
        })
    }
}

function openNote(header, body) {
    currNote = localStorage.getItem('currNote')
    if (currNote) {
        currNote = JSON.parse(currNote)
        header.value = currNote.header
        body.value = currNote.body
    }
}

function modifyNote(note) {
    for (let i in notes) {
        if (note.id == notes[i]['id']) {
            notes[i].header = note.header,
            notes[i].body = note.body,
            notes[i].date = new Date().toLocaleString()
        }
    }
}

function createNote(header, body) {
    getCurrUser()
    loadNotes()
    let note = {
        id: currNote.id? currNote.id : new Date.now(),
        user: currUser.email,
        header: header,
        body: body,
        date: new Date().toLocaleString()
    }
    if (note.id == currNote.id)
        modifyNote(note)
    else {
        notes.shift(note)
    }
    saveNote()
}

function saveNote() {
    localStorage.setItem('notes',JSON.stringify(notes))
}

document.addEventListener("DOMContentLoaded", () => {
    const header = document.getElementById("header")
    const body = document.getElementsByClassName("editor-content")[0]
    const save = document.getElementById("saveNote")
    openNote(header,body)
    if (save) {
        save.addEventListener('click', (e) => {
            e.preventDefault()
            console.log(body.value)
            createNote(header.value,body.value)
        })
    }
})