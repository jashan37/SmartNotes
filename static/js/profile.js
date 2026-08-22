let currUser = null
let currNote = null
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

function loadUserDetails() {
    const profileAvatar = document.getElementsByClassName("profile-avatar")[0]
    const profileName = document.getElementsByClassName("profile-name")[0]
    const profileEmail = document.getElementsByClassName("profile-email")[0]
    const profileStat = document.getElementsByClassName("stat-value")[0]
    const profileStatLabel = document.getElementsByClassName("stat-label")[0]

    profileAvatar.innerText = currUser.name[0].toUpperCase()
    profileName.innerText = currUser.name
    profileEmail.innerText = currUser.email
    if (notes) {
        profileStat.innerText = notes.length
        if (notes.length == 1) {
            profileStatLabel.innerText = "NOTE"
        }
    } else {
        profileStatLabel.innerText = 0
    }
}

function logOut() {
    localStorage.removeItem('currUser')
    localStorage.removeItem('currNote')
    window.location.href = '/signin'
}

document.addEventListener("DOMContentLoaded", () => {
    if(!getCurrUser()) return
    loadNotes()
    loadUserDetails()
    const logout = document.getElementsByClassName("btn-secondary btn-danger")[0]
    logout.addEventListener('click', (e) =>{
        e.preventDefault()
        logOut()
    })
})