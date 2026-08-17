// sign up
const name = document.getElementById("signup-name")
const email = document.getElementById("signup-email")
const password = document.getElementById("signup-password")
const confirmPass = document.getElementById("confirm-password")
const submit = document.getElementById("signupSubmit")


let users = []


submit.addEventListener('click', (e) => {
    e.preventDefault()
    if (validateUser(name.value, email.value, password.value, confirmPass.value)) {
        createUser(name.value, email.value, password.value)
        window.location.href = '/'
    }
})

function validateUser(name, email, pass, cpass) {
    if (!name || !email || !pass || !cpass) {
        alert("Please fill in all fields.");
        return false;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
        alert("Please enter a valid email address.");
        return false;
    }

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
    localStorage.setItem('users',JSON.stringify(users))
}

// sign in

const loginMail = document.getElementById("login-email")
const loginPass = document.getElementById("login-password")
