let currUser = null
let notes = null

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


document.addEventListener("DOMContentLoaded", () => {
    if (getCurrUser()) {
        const profileIcon = document.getElementById("home-profile")
        if (profileIcon && currUser) {
            profileIcon.innerText = currUser.name[0].toUpperCase()
        }
    }
    loadNotes()
    if (notes && notes.length!=0)
         window.location.href = "/"
})