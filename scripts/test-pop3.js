#!/usr/bin/env node
import net from 'net';

const HOST = 'webmail.wisewires.com';
const PORT = 110;
const USER = 'tbheo@wisewires.com';
const PASS = 'whdmswjd018!';

function waitLine(socket) {
    return new Promise((resolve) => {
        let buffer = '';
        const onData = (data) => {
            buffer += data;
            const idx = buffer.indexOf('\r\n');
            if (idx !== -1) {
                socket.removeListener('data', onData);
                resolve(buffer.substring(0, idx));
            }
        };
        socket.on('data', onData);
    });
}

async function main() {
    const socket = new net.Socket();

    await new Promise((resolve) => {
        socket.connect(PORT, HOST, resolve);
    });
    socket.setEncoding('utf8');

    // Greeting
    let line = await waitLine(socket);
    console.log('S:', line);

    // USER
    console.log('C: USER', USER);
    socket.write(`USER ${USER}\r\n`);
    line = await waitLine(socket);
    console.log('S:', line);

    // PASS
    console.log('C: PASS ****');
    socket.write(`PASS ${PASS}\r\n`);
    line = await waitLine(socket);
    console.log('S:', line);

    if (line.includes('+OK')) {
        console.log('✅ LOGIN SUCCESS!');

        // STAT
        console.log('C: STAT');
        socket.write('STAT\r\n');
        line = await waitLine(socket);
        console.log('S:', line);
    } else {
        console.log('❌ LOGIN FAILED');
    }

    // QUIT
    console.log('C: QUIT');
    socket.write('QUIT\r\n');
    socket.end();
}

main().catch(console.error);
