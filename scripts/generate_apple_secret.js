const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');

function dotenvConfig() {
    try {
        const envPath = path.join(__dirname, '../.env');
        if (fs.existsSync(envPath)) {
            const envContent = fs.readFileSync(envPath, 'utf8');
            envContent.split('\n').forEach(line => {
                const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
                if (match) {
                    const key = match[1];
                    let value = match[2] || '';
                    if (value.length > 0 && value.charAt(0) === '"' && value.charAt(value.length - 1) === '"') {
                        value = value.replace(/^"|"/g, '');
                    }
                    process.env[key] = value;
                }
            });
        }
    } catch (e) {
        console.error("dotenv parsing error:", e);
    }
}

dotenvConfig();

function generateAppleSecret() {
    console.log("=== Apple Client Secret Generator ===");

    // 1. Find .p8 private key file in the root directory
    const rootDir = path.join(__dirname, '..');
    const files = fs.readdirSync(rootDir);
    const p8File = files.find(f => f.endsWith('.p8'));

    if (!p8File) {
        console.error("\n❌ Error: Could not find any Apple Private Key (.p8 file) in the project root directory.");
        console.log("\n👉 Please copy/move your downloaded Apple key (e.g. AuthKey_7RP67P8S7Q.p8) into this folder:");
        console.log(`   ${path.resolve(rootDir)}`);
        console.log("\nOnce moved, re-run this script.");
        process.exit(1);
    }

    console.log(`\nFound key file: ${p8File}`);
    const privateKey = fs.readFileSync(path.join(rootDir, p8File), 'utf8');

    // 2. Extract Key ID from filename (AuthKey_7RP67P8S7Q.p8 -> 7RP67P8S7Q)
    const keyIdMatch = p8File.match(/AuthKey_(.+)\.p8/);
    let keyId = keyIdMatch ? keyIdMatch[1] : '';

    if (!keyId) {
        console.log("Could not auto-extract Key ID from filename.");
        keyId = process.env.APPLE_KEY_ID || '';
    }

    const teamId = process.env.APPLE_TEAM_ID || '6ZW23MVKF8'; // Default from your old config
    const clientId = process.env.APPLE_ID || 'com.blueechostudios.golf.service'; // Default from your old config

    if (!keyId) {
        console.error("❌ Error: Missing Key ID. Please name the file AuthKey_YOURKEYID.p8");
        process.exit(1);
    }

    console.log(`Using Key ID: ${keyId}`);
    console.log(`Using Team ID: ${teamId}`);
    console.log(`Using Client ID (Service ID): ${clientId}`);

    // 3. Generate the Client Secret JWT
    const now = Math.floor(Date.now() / 1000);
    const expiration = now + (180 * 24 * 60 * 60); // 180 days (Apple's maximum limit)

    const claims = {
        iss: teamId,
        iat: now,
        exp: expiration,
        aud: 'https://appleid.apple.com',
        sub: clientId
    };

    const token = jwt.sign(claims, privateKey, {
        algorithm: 'ES256',
        header: {
            alg: 'ES256',
            kid: keyId
        }
    });

    console.log("\n=====================================================================================");
    console.log("✅ Success! Your new Apple Client Secret has been generated successfully.");
    console.log("📅 It is valid for 180 days (expires on: " + new Date(expiration * 1000).toLocaleDateString() + ")");
    console.log("=====================================================================================\n");
    console.log(token);
    console.log("\n=====================================================================================");
    console.log("👉 Action Required:");
    console.log("   Copy the token string above and set it as your APPLE_SECRET environment variable");
    console.log("   in your AWS Lightsail container service settings (or in .env.prod and redeploy).");
    console.log("=====================================================================================");
}

generateAppleSecret();
