let users = null
let currUser = null

function getCurrUser() {
    currUser = localStorage.getItem('currUser')
    if (currUser) {
        currUser = JSON.parse(currUser);
        window.location.href = "/"
    }
}


function validateUser(name, email, pass, cpass) {
    if (!name || !email || !pass || !cpass) {
        showNotification("All fields are required to proceed.", "error");
        return false;
    }

    if (!validateEmail(email))
        return false

    const passwordRegex = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[@$!%*?&#.\-_])[A-Za-z\d@$!%*?&#.\-_]{8,}$/;
    if (!passwordRegex.test(pass)) {
        showNotification("Password must have 8+ chars, a letter, a number, and a special char.", "error");
        return false;
    }

    if (pass !== cpass) {
        showNotification("The passwords you entered do not match.", "error");
        return false;
    }

    return true;
}

function validateEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        showNotification("Please provide a valid email format.", "error");
        return false;
    }
    return true;
}

function createUser(name, email, pass) {
    let user = {
        name: name,
        email: email,
        pass: pass
    }
    users.push(user)
    storeUsers()
}

function storeUsers() {
    localStorage.setItem('users', JSON.stringify(users))
}

function storeUser() {
    localStorage.setItem('currUser', JSON.stringify(currUser))
}

const loadUsers = () => {
    const user = localStorage.getItem('users')
    users = user ? JSON.parse(user) : []
}

function findUser(email) {
    return users.find(u => u.email === email)
}

document.addEventListener("DOMContentLoaded", () => {
    const name = document.getElementById("signup-name")
    const email = document.getElementById("signup-email")
    const password = document.getElementById("signup-password")
    const confirmPass = document.getElementById("confirm-password")
    const submit = document.getElementById("signupSubmit")

    const loginMail = document.getElementById("login-email")
    const loginPass = document.getElementById("login-password")
    const loginSubmit = document.getElementById("loginSubmit")

    getCurrUser()
    loadUsers()

    if (submit) {
        submit.addEventListener('click', (e) => {
            e.preventDefault()
            if (validateUser(name.value, email.value, password.value, confirmPass.value)) {
                if (!findUser(email.value)) {
                    createUser(name.value, email.value, password.value)
                    currUser = findUser(email.value)
                    storeUser()
                    window.location.href = '/'
                } else {
                    showNotification("Email already registered. Please sign in.", "error");
                    setTimeout(() => window.location.href = '/signin', 1500);
                }
            }
        })
    }

    if (loginSubmit) {
        loginSubmit.addEventListener('click', (e) => {
            e.preventDefault()
            if (validateEmail(loginMail.value)) {
                let user = findUser(loginMail.value);
                if (user) {
                    if (loginPass.value === user.pass) {
                        currUser = user
                        storeUser()
                        window.location.href = '/'
                    } else {
                        showNotification("The password entered is incorrect.", "error");
                    }
                } else {
                    showNotification("No account found with this email. Please sign up.", "error");
                }
            }
        })
    }
})