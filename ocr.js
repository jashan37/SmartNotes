function convertFileToBase64(file, callback) {
    const reader = new FileReader()
    reader.onload = () => {
        const base64Data = reader.result.split(',')[1]
        callback(base64Data)
    }
    reader.readAsDataURL(file)
}

function extractTextFromImage(file) {
    if (!file || !file.type.startsWith('image/')) {
        showNotification("Please select a valid image file.")
        return
    }

    showNotification("Reading handwritten note...")

    convertFileToBase64(file, (base64Data) => {
        let apiKey = localStorage.getItem('geminiApiKey')
        if (!apiKey) {
            apiKey = prompt("Enter your Gemini API Key:")
            if (apiKey) {
                apiKey = apiKey.trim()
                localStorage.setItem('geminiApiKey', apiKey)
            } else {
                showNotification("Gemini API Key is required.")
                return
            }
        }

        const apiUrl = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent"

        fetch(apiUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': apiKey
            },
            body: JSON.stringify({
                contents: [{
                    parts: [
                        { text: "Extract and transcribe all handwritten text from this image. Just return the extracted text nothing else." },
                        { inline_data: { mime_type: file.type, data: base64Data } }
                    ]
                }]
            })
        })
            .then(res => res.json())
            .then(data => {
                if (data.error) {
                    localStorage.removeItem('geminiApiKey')
                    showNotification("API Error: " + (data.error.message || "Invalid API key"))
                    return
                }

                if (data.candidates && data.candidates[0] && data.candidates[0].content) {
                    const extractedText = data.candidates[0].content.parts[0].text
                    const noteBody = document.getElementsByClassName("editor-content")[0]
                    if (noteBody) {
                        if (noteBody.value) {
                            noteBody.value = noteBody.value + "\n\n" + extractedText
                        } else {
                            noteBody.value = extractedText
                        }
                        showNotification("Handwritten note extracted successfully!")
                    }
                } else {
                    showNotification("Could not extract text from image.")
                }
            })
            .catch(() => {
                showNotification("Failed to connect to Gemini API.")
            })
    })
}

document.addEventListener("DOMContentLoaded", () => {
    const ocrBtn = document.getElementById("ocrBtn")
    const ocrInput = document.getElementById("ocrInput")

    if (ocrBtn && ocrInput) {
        ocrBtn.addEventListener("click", (e) => {
            e.preventDefault()
            ocrInput.click()
        })

        ocrInput.addEventListener("change", (e) => {
            const file = e.target.files[0]
            if (file) {
                extractTextFromImage(file)
            }
        })
    }
})
