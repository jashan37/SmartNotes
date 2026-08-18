let users = []
let currUser = {}

function validateUser(name, email, pass, cpass) {
    if (!name || !email || !pass || !cpass) {
        alert("Please fill in all fields.");
        return false;
    }

    if (!validateEmail(email))
        return false

    const passwordRegex = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[@$!%*?&#.\-_])[A-Za-z\d@$!%*?&#.\-_]{8,}$/;
    if (!passwordRegex.test(pass)) {
        alert("Password must be at least 8 characters long and contain at least one letter, one number, and one special character.");
        return false;
    }

    if (pass !== cpass) {
        alert("Passwords do not match.");
        return false;
    }

    return true;
}

function validateEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        alert("Please enter a valid email address.");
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
                    alert("Email already registered - Sign in")
                    window.location.href = '/login'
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
                        alert("Invalid Password")
                    }
                } else {
                    alert("User not found - Please Sign up")
                }
            }
        })
    }
})