const http = require('http')
const fs = require('fs')

let port = 5001

const loginPage = fs.readFileSync("./.public/login.html")
const signup = fs.readFileSync("./.public/signup.html")
const home = fs.readFileSync("./.public/home.html")
const note = fs.readFileSync("./.public/note.html")
const profile = fs.readFileSync("./.public/profile.html")
const empty = fs.readFileSync("./.public/empty.html")
const css = fs.readFileSync("./.public/styles/style.css")
const userJs = fs.readFileSync("./user.js")
const homeJs = fs.readFileSync("./home.js")
const noteJs = fs.readFileSync("./note.js")
const profileJs = fs.readFileSync("./profile.js")
const emptyJs = fs.readFileSync("./empty.js")
const utilsJs = fs.readFileSync("./utils.js")
const ocrJs = fs.readFileSync("./ocr.js")


const server = http.createServer((req, res) => {
    const url = req.url

    if (url === '/login') {
        res.writeHead(200, { 'Content-Type': 'text/html' })
        res.end(loginPage)
    } else if (url === '/signup') {
        res.writeHead(200, { 'Content-Type': 'text/html' })
        res.end(signup)
    } else if (url === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html' })
        res.end(home)
    } else if (url === '/note') {
        res.writeHead(200, { 'Content-Type': 'text/html' })
        res.end(note)
    } else if (url === '/profile') {
        res.writeHead(200, { 'Content-Type': 'text/html' })
        res.end(profile)
    } else if (url === '/createyourfirstnote') {
        res.writeHead(200, { 'Content-Type': 'text/html' })
        res.end(empty)
    } else if (url === '/style.css') {
        res.writeHead(200, { 'Content-Type': 'text/css' })
        res.end(css)
    } else if (url === '/user.js') {
        res.writeHead(200, { 'Content-Type': 'text/javascript' })
        res.end(userJs)
    } else if (url === '/home.js') {
        res.writeHead(200, { 'Content-Type': 'text/javascript' })
        res.end(homeJs)
    } else if (url === '/note.js') {
        res.writeHead(200, { 'Content-Type': 'text/javascript' })
        res.end(noteJs)
    } else if (url === '/profile.js') {
        res.writeHead(200, { 'Content-Type': 'text/javascript' })
        res.end(profileJs)
    } else if (url === '/utils.js') {
        res.writeHead(200, { 'Content-Type': 'text/javascript' })
        res.end(utilsJs)
    } else if (url === '/empty.js') {
        res.writeHead(200, { 'Content-Type': 'text/javascript' })
        res.end(emptyJs)
    } else if (url === '/ocr.js') {
        res.writeHead(200, { 'Content-Type': 'text/javascript' })
        res.end(ocrJs)
    } else {
        res.writeHead(404)
        res.end("404 Not Found")
    }
})

server.listen(port, () => {
    console.log(`Server listening on http://localhost:${port}...`)
})