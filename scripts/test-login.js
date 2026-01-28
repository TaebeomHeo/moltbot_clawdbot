#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import POP3Client from 'poplib';

// Resolve __dirname in ESM
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const configPath = path.join(__dirname, '../config/email.json');
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));

// Variants to test
const variants = [
    config.pop3.user, // Current value in config
    "tbheo",
    "tbheo@wisewires.com",
    "wisewires\\tbheo",
    "WISEWIRES\\tbheo"
];

// Remove duplicates
const uniqueVariants = [...new Set(variants)];

console.log(`Testing ${uniqueVariants.length} username variants...`);
console.log(`Target: ${config.pop3.host}:${config.pop3.port} (TLS: ${config.pop3.tls})`);

async function testVariant(username) {
    return new Promise((resolve) => {
        console.log(`\n--- Testing User: '${username}' ---`);
        const client = new POP3Client(config.pop3.port, config.pop3.host, {
            tlserrs: false,
            enabletls: config.pop3.tls,
            debug: false
        });

        let connected = false;

        client.on("error", (err) => {
            if (!connected) {
                console.log("❌ Connection Failed:", err.message);
                resolve(false);
            }
        });

        client.on("connect", () => {
            connected = true;
            client.login(username, config.pop3.password);
        });

        client.on("login", (status, data) => {
            if (status) {
                console.log("✅ LOGIN SUCCESS!");
                client.quit();
                resolve(true);
            } else {
                console.log("❌ Login Failed:", data);
                client.quit();
                resolve(false);
            }
        });

        // Timeout
        setTimeout(() => {
            if (connected) client.quit();
            resolve(false);
        }, 5000);
    });
}

async function main() {
    for (const variant of uniqueVariants) {
        const success = await testVariant(variant);
        if (success) {
            console.log(`\n🎉 Found working username: '${variant}'`);
            console.log("Please update config/email.json with this value.");
            process.exit(0);
        }
    }
    console.log("\n❌ All variants failed.");
}

main();
