// Function to convert image file to base64 encoding
function convertFileToBase64(file, callback) {
    const reader = new FileReader()
    reader.onload = () => {
        const base64Data = reader.result.split(',')[1]
        callback(base64Data)
    }
    reader.readAsDataURL(file)
}

// Function to validate image and request Gemini API for OCR
function extractTextFromImage(file) {
    // Check if file is valid image
    if (!file || !file.type.startsWith('image/')) {
        showNotification("Please select a valid image file.", "error")
        return
    }

    showNotification("Reading handwritten note...", "info")

    convertFileToBase64(file, (base64Data) => {
        // Get Gemini API key from local storage or prompt user
        let apiKey = localStorage.getItem('geminiApiKey')
        if (!apiKey) {
            apiKey = prompt("Enter your Gemini API Key:")
            if (apiKey) {
                localStorage.setItem('geminiApiKey', apiKey.trim())
            } else {
                showNotification("Gemini API Key is required.", "error")
                return
            }
        }

        const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`

        // Send POST request to Gemini API with image and prompt
        fetch(apiUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                contents: [{
                    parts: [
                        { text: "Extract and transcribe all handwritten text from this image." },
                        { inline_data: { mime_type: file.type, data: base64Data } }
                    ]
                }]
            })
        })
        .then(res => res.json())
        .then(data => {
            if (data.candidates && data.candidates[0]) {
                const extractedText = data.candidates[0].content.parts[0].text
                const noteBody = document.getElementsByClassName("editor-content")[0]
                if (noteBody) {
                    if (noteBody.value) {
                        noteBody.value = noteBody.value + "\n\n" + extractedText
                    } else {
                        noteBody.value = extractedText
                    }
                    showNotification("Handwritten note extracted successfully!", "success")
                }
            } else {
                showNotification("Could not extract text from image.", "error")
            }
        })
        .catch(err => {
            showNotification("Failed to connect to Gemini API.", "error")
        })
    })
}

// Event listener initialization on page load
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
