const fs = require('fs');
const path = require('path');
const { VertexAI } = require('@google-cloud/vertexai');

// Manually load .env for script execution
const envPath = path.resolve(__dirname, '../.env');
if (fs.existsSync(envPath)) {
    const envConfig = fs.readFileSync(envPath, 'utf8');
    envConfig.split('\n').forEach(line => {
        const match = line.match(/^([^=]+)=(.*)$/);
        if (match) {
            const key = match[1].trim();
            const value = match[2].trim().replace(/^"(.*)"$/, '$1'); // Remove quotes
            process.env[key] = value;
        }
    });
}

// Initialize Vertex with your project and location
const vertex_ai = new VertexAI({
    project: process.env.GOOGLE_CLOUD_PROJECT || 'gen-lang-client-0059230028',
    location: process.env.GOOGLE_CLOUD_LOCATION || 'us-central1'
});
const model = vertex_ai.preview.getGenerativeModel({
    model: 'gemini-1.5-flash-001', // Dummy model to get client
});

async function listModels() {
    console.log('Fetching accessible models...');
    // Note: Vertex AI SDK doesn't have a simple "listModels" on the GenerativeModel client directly usually.
    // We might needed the ModelGardenService or just try typical IDs.
    // But let's try to infer from what worked.

    // Checking specific suspects
    const suspects = [
        'gemini-3-pro-image-preview',
        'gemini-2.5-flash-image',
        'gemini-2.0-flash-exp',
        'gemini-1.5-pro-002',
        'imagen-3.0-capability-001',
        'imagen-3.0-generate-001'
    ];

    for (const name of suspects) {
        try {
            const m = vertex_ai.preview.getGenerativeModel({ model: name });
            // Try a lightweight call
            await m.generateContent("Test");
            console.log(`✅ ${name} is AVAILABLE`);
        } catch (e) {
            if (e.message && e.message.includes('NOT_FOUND')) {
                console.log(`❌ ${name} NOT FOUND`);
            } else {
                console.log(`⚠️ ${name} Error: ${e.message.split('\n')[0]}`); // Could be permission or 429, but implies existence
            }
        }
    }
}

listModels();
