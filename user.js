let users = []
let user = {}

function validateUser(name, email, pass, cpass) {
    if (!name || !email || !pass || !cpass) {
        alert("Please fill in all fields.");
        return false;
    }

    if (!validateEmail(email))
        return false

    const passwordRegex = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
    if (!passwordRegex.test(pass)) {
        alert("Password must be at least 8 characters long and contain at least one letter, one number, and one special character");
        return false;
    }

    if (pass !== cpass) {
        alert("Passwords do not match.");
        return false;
    }

    return true
}

function validateEmail(email) {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        alert("Please enter a valid email address.");
        return false;
    }
    return true
}

function createUser(name, email, pass) {
    let user = {
        name: name,
        email: email,
        pass:pass
    }
    users.push(user)
    storeUser()
}

function storeUser() {
    localStorage.setItem('users', JSON.stringify(users))
}

const loadUsers =()=> {
    const user = localStorage.getItem('users')
    users = JSON.parse(user)
}

// sign in
function findUser(email) {
    let u = undefined
    for (i in users) {
        if (email == users[i]['email'])
            u = users[i]
    }
    return u
}


document.addEventListener("DOMContentLoaded", () => {
    // sign up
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
                if (findUser(email.value)) {
                    createUser(name.value, email.value, password.value)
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
                    if (loginPass.value ==user['pass']) {
                        window.location.href = '/'
                    } else {
                        alert("Invalid Password")
                    }
                } else {
                    alert("User not found Sign up")
                }
            }
        })
    }
})
