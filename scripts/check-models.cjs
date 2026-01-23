const fs = require('fs');
const path = require('path');
const { GoogleGenAI } = require('@google/genai');
const { GoogleGenerativeAI } = require('@google/generative-ai');

// Manually load .env.local (preferred) or .env for script execution
const envCandidates = ['.env.local', '.env'].map(name => path.resolve(__dirname, `../${name}`));
const envPath = envCandidates.find(fs.existsSync);
if (envPath) {
    const envConfig = fs.readFileSync(envPath, 'utf8');
    envConfig.split('\n').forEach(line => {
        const match = line.match(/^([^=]+)=(.*)$/);
        if (match) {
            const key = match[1].trim();
            const value = match[2].trim().replace(/^"(.*)"$/, '$1'); // Remove quotes
            process.env[key] = value;
        }
    });
    console.log(`Loaded env from ${path.basename(envPath)}`);
} else {
    console.log('No .env.local or .env found; relying on process environment.');
}

const project = process.env.GOOGLE_CLOUD_PROJECT;
const configuredLocation = process.env.GOOGLE_CLOUD_LOCATION;
const geminiApiKey = process.env.GEMINI_API_KEY;
if (!project) {
    console.error('GOOGLE_CLOUD_PROJECT not set. Update your .env before running this script.');
    process.exit(1);
}
const appLocation = 'global'; // matches src/lib/gemini.ts
if (configuredLocation && configuredLocation !== appLocation) {
    console.log(`Ignoring GOOGLE_CLOUD_LOCATION=${configuredLocation}; app uses ${appLocation}.`);
}
console.log(`Using project=${project}, location=${appLocation}`);

async function listModels() {
    let geminiListed = [];
    if (geminiApiKey) {
        try {
            const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${geminiApiKey}`);
            if (!res.ok) {
                throw new Error(`Gemini API listModels failed: ${res.status}`);
            }
            const data = await res.json();
            geminiListed = (data.models || [])
                .map(model => model.name || '')
                .filter(Boolean)
                .map(name => name.replace(/^models\//, ''));
            console.log(`Found ${geminiListed.length} Gemini API models for the API key.`);
        } catch (error) {
            console.error('Failed to list Gemini API models. Check GEMINI_API_KEY.');
            console.error(error?.message || error);
        }
    } else {
        console.log('GEMINI_API_KEY not set; skipping Gemini API model checks.');
    }
    const geminiSet = new Set(geminiListed);

    // Checking specific suspects
    const suspects = [
        { name: 'gemini-3-pro-image-preview', type: 'vertex' },
        { name: 'gemini-2.5-flash-image', type: 'vertex' },
        { name: 'gemini-3-flash-preview', type: 'gemini' },
    ];

    const imageConfig = {
        temperature: 1,
        topP: 0.95,
        maxOutputTokens: 8192,
        responseModalities: ['TEXT', 'IMAGE'],
        imageConfig: {
            aspectRatio: '2:3',
            imageSize: '1K',
            outputMimeType: 'image/png',
        },
    };

    console.log(`\nFetching accessible Vertex models for ${project} (${appLocation})...`);
    const genAI = new GoogleGenAI({
        vertexai: true,
        project,
        location: appLocation,
        apiVersion: 'v1beta1',
    });

        let vertexListed = null;
        try {
            const res = await genAI.models.list();
            const page = res.models || res.pageInternal || res.data?.models || [];
            vertexListed = page
                .map(model => model.name || model.model || model.displayName)
                .filter(Boolean)
                .map(name => name.replace(/^publishers\/google\/models\//, ''));
            console.log(`Found ${vertexListed.length} Vertex models in this project/region.`);
        } catch (error) {
            console.error('Failed to list Vertex models. Will fall back to direct pings only.');
            console.error(error?.message || error);
        }

        const vertexSet = vertexListed ? new Set(vertexListed) : null;

    for (const { name, type } of suspects) {
        if (type !== 'vertex') {
            continue;
        }

        const listedState = vertexSet
            ? (vertexSet.has(name) ? 'LISTED' : 'NOT LISTED')
            : 'LIST UNKNOWN';
        const showListedState = vertexSet && vertexSet.has(name);

        try {
            await genAI.models.generateContent({
                model: name,
                config: imageConfig,
                contents: [{ role: 'user', parts: [{ text: 'Generate a simple monochrome square.' }] }],
            });
            const suffix = showListedState ? `, ${listedState}` : '';
            console.log(`✅ ${name} is AVAILABLE (Vertex @ ${appLocation}${suffix})`);
        } catch (error) {
            const message = error?.message || String(error);
            if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
                const suffix = showListedState ? `, ${listedState}` : '';
                console.log(`⚠️ ${name} QUOTA LIMIT (Vertex access ok, rate-limited${suffix})`);
            } else if (message.includes('NOT_FOUND')) {
                const suffix = showListedState ? `, ${listedState}` : '';
                console.log(`⚠️ ${name} NOT_CALLABLE (Vertex @ ${appLocation}${suffix})`);
            } else {
                console.log(`⚠️ ${name} Error: ${message.split('\n')[0]}`);
            }
        }
    }

    console.log('\nChecking Gemini API models...');
    for (const { name, type } of suspects) {
        if (type !== 'gemini') {
            continue;
        }

        if (!geminiApiKey) {
            console.log(`⚠️ ${name} SKIPPED (GEMINI_API_KEY not set)`);
            continue;
        }

        if (!geminiSet.has(name)) {
            console.log(`❌ ${name} NOT LISTED (no access for this API key)`);
            continue;
        }

        try {
            const textAI = new GoogleGenerativeAI(geminiApiKey);
            const model = textAI.getGenerativeModel({ model: name });
            await model.generateContent('ping');
            console.log(`✅ ${name} is AVAILABLE (Gemini API)`);
        } catch (error) {
            const message = error?.message || String(error);
            if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
                console.log(`⚠️ ${name} QUOTA LIMIT (Gemini API access ok, rate-limited)`);
            } else {
                console.log(`⚠️ ${name} Error: ${message.split('\n')[0]}`);
            }
        }
    }
}

listModels();
