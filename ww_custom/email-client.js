#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import net from 'net';
import tls from 'tls';
import crypto from 'crypto';
import { simpleParser } from 'mailparser';
import nodemailer from 'nodemailer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const configPath = path.join(__dirname, 'email.json');
if (!fs.existsSync(configPath)) {
    console.error("Error: Configuration file not found at " + configPath);
    process.exit(1);
}
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));

const [, , command, ...args] = process.argv;

async function main() {
    switch (command) {
        case 'list':
            await listEmails();
            break;
        case 'read':
            if (!args[0]) {
                console.error("Usage: read <msgID>");
                process.exit(1);
            }
            await readEmail(args[0]);
            break;
        case 'send':
            const toIndex = args.indexOf('--to');
            const subjectIndex = args.indexOf('--subject');
            const bodyIndex = args.indexOf('--body');

            if (toIndex === -1 || subjectIndex === -1 || bodyIndex === -1) {
                console.error("Usage: send --to <email> --subject <subject> --body <body>");
                process.exit(1);
            }

            const to = args[toIndex + 1];
            const subject = args[subjectIndex + 1];
            const body = args[bodyIndex + 1];

            await sendEmail(to, subject, body);
            break;
        default:
            console.log("Usage: node ww_custom/email-client.js <list|read|send>");
    }
}

// Advanced connect function with STLS support
function connectAndLogin() {
    return new Promise((resolve, reject) => {
        const socket = new net.Socket();

        let state = 'GREETING';
        let buffer = '';

        console.log(`Connecting to ${config.pop3.host}:${config.pop3.port}...`);
        socket.connect(config.pop3.port, config.pop3.host, () => {
            // Connected
        });

        socket.setEncoding('utf8');

        socket.on('data', (data) => {
            // If TLS upgraded, we should ignore raw data here mostly, 
            // but we switch listeners manually so it's fine.
            if (state === 'TLS_UPGRADED') return;

            buffer += data;

            // Wait for full line for GREETING or STLS response
            if (!buffer.includes('\n')) return;

            // Simple line processing for handshake
            const lines = buffer.split('\n');
            if (lines.length > 0) {
                const line = lines[0].trim();
                // console.log("S: " + line); // Debug

                if (state === 'GREETING' && line.includes('+OK')) {
                    buffer = ''; // Clear
                    console.log(">> STLS");
                    socket.write('STLS\r\n');
                    state = 'STLS';
                }
                else if (state === 'STLS') {
                    buffer = ''; // Clear
                    if (line.includes('+OK')) {
                        console.log(">> Upgrading to TLS...");
                        state = 'TLS_UPGRADED';
                        socket.removeAllListeners('data');

                        const tlsSocket = tls.connect({
                            socket: socket,
                            rejectUnauthorized: false,
                            minVersion: 'TLSv1', // Allow old TLS
                            secureOptions: crypto.constants.SSL_OP_LEGACY_SERVER_CONNECT // Allow legacy renegotiation
                        }, () => {
                            console.log("✅ TLS Connection Established");
                            handleTlsSession(tlsSocket, resolve, reject);
                        });

                        tlsSocket.on('error', (err) => {
                            reject(new Error("TLS Error: " + err.message));
                        });
                    } else {
                        reject(new Error("STLS failed: " + line));
                        socket.end();
                    }
                }
                else if (line.startsWith('-ERR')) {
                    reject(new Error("Server error: " + line));
                    socket.end();
                }
            }
        });

        socket.on('error', (err) => {
            reject(err);
        });
    });
}

function handleTlsSession(socket, resolve, reject) {
    let state = 'USER';
    // Usually standard POP3 flows: Greeting (sometimes re-sent) -> USER -> PASS
    // RFC 2595: "After the TLS handshake... the client MUST discard any knowledge... and Query CAPA or autenticate"
    // Let's assume we just send USER.
    // NOTE: Some servers send a new greeting after TLS upgrade. Some don't.
    // Let's listen.

    // We send CAPA first to flush any greeting or just to be safe.
    // Or we wait for activity? 
    // Safest bet: Send CAPA. If server sends greeting, we see +OK. If server waits for command, we get CAPA response.

    console.log(">> [TLS] CAPA");
    socket.write("CAPA\r\n");
    state = 'CAPA';

    let buffer = '';

    socket.on('data', (data) => {
        buffer += data.toString();

        // Process buffer logic similar to diagnose-mail.js
        if (state === 'CAPA') {
            // Wait for dot or error or greeting?
            // If we get +OK Hello from server (Greeting), then we sent CAPA on top of it.
            // The server might queue CAPA or process it.
            // Let's look for known responses.

            if (buffer.includes('\n.\r\n') || buffer.includes('\r\n.\r\n') || buffer.endsWith('\r\n.\r\n')) {
                buffer = ''; // Consume
                console.log(`>> [TLS] USER ${config.pop3.user}`);
                socket.write(`USER ${config.pop3.user}\r\n`);
                state = 'USER';
            } else if (buffer.includes('-ERR')) {
                buffer = '';
                console.log(`>> [TLS] USER ${config.pop3.user}`);
                socket.write(`USER ${config.pop3.user}\r\n`);
                state = 'USER';
            }
            // If we get +OK Greeting ... and then +OK CAPA list ...
            return;
        }

        if (state === 'USER') {
            if (buffer.includes('+OK')) {
                buffer = '';
                console.log(">> [TLS] PASS [HIDDEN]");
                socket.write(`PASS ${config.pop3.password}\r\n`);
                state = 'PASS';
            } else if (buffer.includes('-ERR')) {
                reject(new Error("USER rejected: " + buffer.trim()));
                socket.end();
            }
            return;
        }

        if (state === 'PASS') {
            if (buffer.includes('+OK')) {
                console.log("✅ [TLS] LOGIN SUCCESS");
                socket.removeAllListeners('data');
                resolve(socket);
            } else if (buffer.includes('-ERR')) {
                reject(new Error("Login failed: " + buffer.trim()));
                socket.end();
            }
            return;
        }
    });
}

function runCommand(socket, cmd, multiLine = false) {
    return new Promise((resolve, reject) => {
        let buffer = '';
        const onData = (data) => {
            buffer += data.toString();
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

async function listEmails() {
    try {
        const socket = await connectAndLogin();

        const statRes = await runCommand(socket, 'STAT');
        console.log("STAT:", statRes.trim());
        const parts = statRes.split(' ');
        const count = parseInt(parts[1]);

        console.log(`Total messages: ${count}`);

        const start = Math.max(1, count - 4);

        for (let i = count; i >= start; i--) {
            const topRes = await runCommand(socket, `TOP ${i} 0`, true);
            const lines = topRes.split('\n');
            // Robust slicing for +OK and .
            // Usually first line is +OK, last is .
            // Find first line ending
            const contentStart = topRes.indexOf('\n') + 1;
            const contentEnd = topRes.lastIndexOf('\n.\r\n'); // or variance

            // Simplification: Join lines skipping first and last
            const raw = lines.slice(1, lines.length - 1).join('\n');

            const parsed = await simpleParser(raw);
            console.log(`[${i}] ${parsed.date ? parsed.date.toISOString().split('T')[0] : 'N/A'} - ${parsed.subject} (${parsed.from?.text})`);
        }

        console.log(">> QUIT (Leaving messages on server)");
        socket.write('QUIT\r\n');
        socket.end();

    } catch (e) {
        console.error("Error:", e.message);
    }
}

async function readEmail(msgId) {
    try {
        const socket = await connectAndLogin();
        const retrRes = await runCommand(socket, `RETR ${msgId}`, true);

        const lines = retrRes.split('\n');
        const raw = lines.slice(1, lines.length - 1).join('\n');
        const parsed = await simpleParser(raw);

        console.log(`Subject: ${parsed.subject}`);
        console.log(`From: ${parsed.from?.text}`);
        console.log(`Date: ${parsed.date}`);
        console.log("\n--- Body ---\n");
        console.log(parsed.text || parsed.html || "(No content)");

        socket.write('QUIT\r\n');
        socket.end();
    } catch (e) {
        console.error("Error:", e.message);
    }
}

async function sendEmail(to, subject, body) {
    const transporter = nodemailer.createTransport({
        host: config.smtp.host,
        port: config.smtp.port,
        secure: config.smtp.secure,
        auth: {
            user: config.smtp.user,
            pass: config.smtp.password
        },
        tls: {
            rejectUnauthorized: false
        }
    });

    try {
        const fromAddress = config.account
            ? `"${config.account.name}" <${config.account.email}>`
            : config.smtp.user;

        const info = await transporter.sendMail({
            from: fromAddress,
            to: to,
            subject: subject,
            text: body
        });
        console.log("Message sent to %s", to);
    } catch (e) {
        console.error("Send Error:", e);
    }
}

main();
