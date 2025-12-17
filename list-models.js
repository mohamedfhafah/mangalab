const { GoogleGenAI } = require('@google/genai');

const genAI = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY || '',
});

async function listModels() {
    try {
        console.log('Fetching available models...');
        const response = await genAI.models.list();
        console.log('Models:', JSON.stringify(response, null, 2));
    } catch (error) {
        console.error('Error listing models:', error);
    }
}

listModels();
