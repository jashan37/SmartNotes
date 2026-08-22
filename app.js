const path = require('path')
const morgan = require('morgan')
const express = require('express')
const app = express()
let port = 5002

app.use(morgan('tiny'))

app.use(express.static(path.resolve(__dirname, './pages'),{ extensions: ['html'] }))
app.use(express.static(path.resolve(__dirname, './static/css'), {extensions: ['css']}))
app.use(express.static(path.resolve(__dirname, './static/js'), { extensions: ['js'] }))

app.get('/', (req, res) => {
    res.status(200).sendFile(path.resolve(__dirname,'./index.html'))
})

app.listen(port, () => {
    console.log(`server starting on https://localhost:${port}...`)
})