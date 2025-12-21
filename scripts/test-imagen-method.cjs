
const { GoogleGenAI } = require('@google/genai');
const path = require('path');
require('dotenv').config({ path: '.env.local' });

async function testImagenMethod() {
    // Fix credential path to be absolute
    if (process.env.GOOGLE_APPLICATION_CREDENTIALS && process.env.GOOGLE_APPLICATION_CREDENTIALS.startsWith('.')) {
        process.env.GOOGLE_APPLICATION_CREDENTIALS = path.resolve(process.cwd(), process.env.GOOGLE_APPLICATION_CREDENTIALS);
    }

    const genAI = new GoogleGenAI({
        vertexai: true,
        project: process.env.GOOGLE_CLOUD_PROJECT,
        location: process.env.GOOGLE_CLOUD_LOCATION || 'us-central1',
    });

    console.log("Testing generateImages with imagen-3.0-generate-001...");
    const prompt = "A cute anime style cat in a magical forest";

    try {
        // Try generateImages method if it exists
        if (genAI.models.generateImages) {
            console.log("Calling genAI.models.generateImages...");
            const response = await genAI.models.generateImages({
                model: 'imagen-3.0-generate-001',
                prompt: prompt,
                number_of_images: 1, // field might be numberOfImages or similar
            });
            console.log("generateImages Success:", JSON.stringify(response, null, 2));
        } else {
            console.log("generateImages method NOT found on models object.");
        }
    } catch (e) {
        console.log("generateImages Failed:", e.message);
        if (e.response) console.log("Response data:", e.response.data);
    }
}

testImagenMethod();
