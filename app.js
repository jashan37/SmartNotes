const http = require('http')
const fs = require('fs')
const { readFileSync } = fs

const loginPage = readFileSync("./.public/login.html")
const signup = readFileSync("./.public/signup.html")
const css = readFileSync("./.public/styles/style.css")
const home = readFileSync("./.public/home.html")
const note = readFileSync("./.public/note.html")
const profile = readFileSync("./.public/profile.html")

const userJs = readFileSync("./user.js")

const server = http.createServer();

server.on('request', (req, res) => {
    const url = req.url
    if (url == '/login') {
        res.write(loginPage)
        res.end()
    } else if (url == '/signup') {
        res.write(signup)
        res.end()
    } else if (url == '/user.js') { 
        res.write(userJs)
        res.end()
    } else if (url == '/style.css') {
        res.write(css)
        res.end()
    } else if (url == '/') {
        res.write(home)
        res.end()
    } else if (url == '/note') {
        res.write(note)
        res.end()
    }else if (url == '/profile') {
        res.write(profile)
        res.end()
    }else {
        res.end()
    }
})



server.listen(5001, () => {
    console.log("server listening on :5001...")
})