
const { GoogleGenAI } = require('@google/genai');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: '.env.local' });

async function testImagenEdit() {
    // Fix credential path to be absolute
    if (process.env.GOOGLE_APPLICATION_CREDENTIALS && process.env.GOOGLE_APPLICATION_CREDENTIALS.startsWith('.')) {
        process.env.GOOGLE_APPLICATION_CREDENTIALS = path.resolve(process.cwd(), process.env.GOOGLE_APPLICATION_CREDENTIALS);
    }

    const genAI = new GoogleGenAI({
        vertexai: true,
        project: process.env.GOOGLE_CLOUD_PROJECT,
        location: process.env.GOOGLE_CLOUD_LOCATION || 'us-central1',
    });

    console.log("Testing editImage with imagen-3.0-capability-001...");
    // We need a dummy image for editing. 
    // Usually editImage takes a mask or prompt. 
    // Colorization is tricky with Imagen 3. It's usually "Input Image + Prompt".

    // For this test, we mimic the call structure to see if we get a 200 or 404/403.
    // We won't actually pass real image data to keep it simple, expecting a validation error instead of 404 if the method exists.

    try {
        if (genAI.models.editImage) {
            console.log("Calling genAI.models.editImage...");
            // Validating signature from grep: editImage(params: types.EditImageParameters)
            const response = await genAI.models.editImage({
                model: 'imagen-3.0-capability-001',
                prompt: 'colorize this manga page',
                image: { imageBytes: 'VGhpcyBpcyBhbiBpbnZhbGlkIGltYWdl' }, // Dummy base64
                // referenceImages might be needed for style, or simply 'image' for editing.
                // types.EditImageParameters usually has 'image' or 'referenceImages'?
                // We'll inspect error message to refine.
            });
            console.log("editImage Success:", JSON.stringify(response, null, 2));
        } else {
            console.log("editImage method NOT found on models object.");
        }
    } catch (e) {
        console.log("editImage Failed:", e.message);
        if (e.response) console.log("Response data:", e.response.data);
    }
}

testImagenEdit();
