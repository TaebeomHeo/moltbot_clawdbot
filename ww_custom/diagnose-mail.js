#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import net from 'net';
import tls from 'tls';
import crypto from 'crypto';

// Resolve __dirname in ESM
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const configPath = path.join(__dirname, 'email.json');
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));

const HOST = config.pop3.host;
const PORT = config.pop3.port;
const TLS = config.pop3.tls;

console.log(`Diagnosing connection to ${HOST}:${PORT} (TLS: ${TLS})...`);
const TLS_ENABLED = true;

const socket = new net.Socket();

socket.connect(PORT, HOST, () => {
    console.log('Connected via TCP.');
});

socket.setEncoding('utf8');

let buffer = '';

let state = 'GREETING';

socket.on('data', (data) => {
    console.log('<< ' + data.trim());
    // If we upgraded to TLS, this 'data' listener on raw socket might still fire 
    // but we should ignore it if the tlsSocket is active?
    // Actually, once upgraded, we should stop listening to raw socket.
    // But let's handle the handshake here.

    if (state === 'TLS_UPGRADED') return; // Ignore raw data after upgrade

    buffer += data;

    if (state === 'GREETING' && data.includes('+OK')) {
        if (TLS_ENABLED) {
            console.log(">> STLS");
            socket.write('STLS\r\n');
            state = 'STLS';
        } else {
            console.log(">> CAPA");
            socket.write('CAPA\r\n');
            state = 'CAPA'; // Wait for CAPA response
        }
        return;
    }

    if (state === 'STLS') {
        if (data.includes('+OK')) {
            console.log(">> Upgrading to TLS...");
            state = 'TLS_UPGRADED';
            socket.removeAllListeners('data'); // Stop listening to raw

            const tlsSocket = tls.connect({
                socket: socket,
                rejectUnauthorized: false,
                minVersion: 'TLSv1',
                secureOptions: crypto.constants.SSL_OP_LEGACY_SERVER_CONNECT
            }, () => {
                console.log("✅ TLS Connection Established");
                // Authenticate over TLS
                handleTlsSession(tlsSocket);
            });

            tlsSocket.on('error', (err) => {
                console.error("TLS Error:", err);
            });
        } else {
            console.log("❌ STLS Failed:", data);
            socket.end();
        }
        return;
    }

    if (state === 'CAPA') {
        // CAPA response ends with .
        if (data.includes('\r\n.\r\n') || data.includes('\n.\r\n') || data.endsWith('\n.\r\n')) {
            console.log(">> USER tbheo");
            socket.write('USER tbheo\r\n');
            state = 'USER';
        } else if (data.includes('-ERR')) {
            // CAPA not supported, try USER anyway
            console.log(">> USER tbheo");
            socket.write('USER tbheo\r\n');
            state = 'USER';
        }
        return;
    }

    if (state === 'USER' && data.includes('+OK')) {
        // Password required
        console.log(`>> PASS (hidden)`);
        socket.write(`PASS ${config.pop3.password}\r\n`);
        state = 'PASS';
    } else if (state === 'USER' && data.includes('-ERR')) {
        console.log(">> QUIT");
        socket.write('QUIT\r\n');
        state = 'DONE';
    }

    // ... inside socket.on('data') ...
    if (state === 'PASS') {
        console.log(`PASS Response: ${data.trim()}`);
        if (data.includes('+OK')) {
            console.log("✅ LOGIN SUCCESS (tbheo)");
            socket.removeAllListeners('data');

            // Perform List
            (async () => {
                try {
                    const statRes = await runCommand(socket, 'STAT');
                    console.log("STAT:", statRes);
                    const parts = statRes.split(' ');
                    const count = parseInt(parts[1]);

                    console.log(`Total messages: ${count}`);
                    const start = Math.max(1, count - 4);
                    for (let i = count; i >= start; i--) {
                        const topRes = await runCommand(socket, `TOP ${i} 0`, true);
                        const lines = topRes.split('\n');
                        const raw = lines.slice(1, lines.length - 1).join('\n');
                        console.log(`[${i}] Raw Header Length: ${raw.length}`);
                        // Note: simpleParser requires import, skipping for now to reduce diff risk
                    }
                } catch (e) { console.error(e); }
                console.log(">> QUIT");
                socket.write('QUIT\r\n');
                socket.end();
            })();
            return;
        } else {
            console.log("❌ LOGIN FAILED (tbheo)");
            socket.end();
        }
    }
});

// Helper to run a command and get response
function runCommand(socket, cmd, multiLine = false) {
    return new Promise((resolve, reject) => {
        let buffer = '';
        const onData = (data) => {
            buffer += data;
            if (multiLine) {
                if (buffer.includes('\n.\r\n') || buffer.includes('\r\n.\r\n') || buffer.endsWith('\r\n.\r\n')) {
                    socket.removeListener('data', onData);
                    resolve(buffer);
                }
            } else {
                if (buffer.includes('\n')) {
                    socket.removeListener('data', onData);
                    resolve(buffer.trim());
                }
            }
        };
        socket.on('data', onData);
        socket.write(cmd + '\r\n');
    });
}

function handleTlsSession(socket) {
    let state = 'CAPA';
    console.log(">> [TLS] CAPA");
    socket.write("CAPA\r\n");

    let buffer = '';

    socket.on('data', (data) => {
        const str = data.toString();
        // console.log('[TLS] << ' + str.trim());
        buffer += str;

        if (state === 'CAPA') {
            if (buffer.includes('\n.\r\n') || buffer.includes('\r\n.\r\n') || buffer.endsWith('\r\n.\r\n')) {
                console.log(">> [TLS] USER tbheo");
                socket.write(`USER ${config.pop3.user}\r\n`);
                state = 'USER';
                buffer = '';
            } else if (str.includes('-ERR')) {
                console.log(">> [TLS] USER tbheo");
                socket.write(`USER ${config.pop3.user}\r\n`);
                state = 'USER';
                buffer = '';
            }
            return;
        }

        if (state === 'USER') {
            if (str.includes('+OK')) {
                console.log(">> [TLS] PASS (hidden)");
                socket.write(`PASS ${config.pop3.password}\r\n`);
                state = 'PASS';
            } else {
                console.log("❌ [TLS] USER Failed:", str);
                socket.end();
            }
            return;
        }

        if (state === 'PASS') {
            if (str.includes('+OK')) {
                console.log("✅ [TLS] LOGIN SUCCESS!");

                // Try STAT
                state = 'STAT';
                socket.write('STAT\r\n');
            } else {
                console.log("❌ [TLS] PASS Failed:", str);
                socket.end();
            }
            return;
        }

        if (state === 'STAT') {
            console.log("STAT Res:", str);
            socket.write('QUIT\r\n');
            socket.end();
        }
    });
}

socket.on('close', () => {
    console.log('Connection closed');
});

socket.on('error', (err) => {
    console.error('Socket error:', err);
});
