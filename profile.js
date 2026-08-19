let currUser = {}
let currNote = {}

function getCurrUser() {
    currUser = localStorage.getItem('currUser')
    if (currUser) {
        currUser = JSON.parse(currUser);
    } else {
        window.location.href = "/login"
    }
}
getCurrUser()

function logOut() {
    localStorage.removeItem('currUser')
    localStorage.removeItem('currNote')
    window.location.href = '/login'
}

document.addEventListener("DOMContentLoaded", () => {
    const logout = document.getElementsByClassName("btn-secondary btn-danger")[0]
    logout.addEventListener('click', (e) =>{
        e.preventDefault()
        logOut()
    })
})