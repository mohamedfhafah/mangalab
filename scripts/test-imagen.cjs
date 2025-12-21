
const { GoogleGenAI } = require('@google/genai');
require('dotenv').config({ path: '.env.local' });

async function testImagen() {
    const genAI = new GoogleGenAI({
        vertexai: true,
        project: process.env.GOOGLE_CLOUD_PROJECT,
        location: process.env.GOOGLE_CLOUD_LOCATION || 'us-central1',
    });

    try {
        console.log("Testing generateContent with imagen-3.0-generate-001 (Previously failed with 429)...");
        // This is what we were doing
        // const model = genAI.getGenerativeModel({ model: 'imagen-3.0-generate-001' });

        // Let's inspect if there's a specialized image method on the client
        console.log("Keys on genAI:", Object.keys(genAI));
        console.log("Keys on genAI.models:", Object.keys(genAI.models));

        // Try to generate a simple image
        const prompt = "A cute anime style cat in a magical forest";

        try {
            const result = await genAI.models.generateContent({
                model: 'imagen-3.0-generate-001',
                contents: [{ role: 'user', parts: [{ text: prompt }] }]
            });
            console.log("generateContent Success:", result);
        } catch (e) {
            console.log("generateContent Failed:", e.message);
        }

        // Try 'imagen-3.0-fast-generate-001'
        console.log("\nTesting imagen-3.0-fast-generate-001...");
        try {
            const result = await genAI.models.generateContent({
                model: 'imagen-3.0-fast-generate-001',
                contents: [{ role: 'user', parts: [{ text: prompt }] }]
            });
            console.log("fast-generate Success:", result);
        } catch (e) {
            console.log("fast-generate Failed:", e.message);
        }

    } catch (error) {
        console.error('Test Error:', error);
    }
}

testImagen();
