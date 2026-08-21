let currUser = null

function getCurrUser() {
    currUser = localStorage.getItem('currUser')
    if (currUser) {
        currUser = JSON.parse(currUser);
        return true
    } else {
        window.location.href = "/login"
        return false
    }
}

document.addEventListener("DOMContentLoaded", () => {
    if (getCurrUser()) {
        const profileIcon = document.getElementById("home-profile")
        if (profileIcon && currUser) {
            profileIcon.innerText = currUser.name[0].toUpperCase()
        }
    }
})