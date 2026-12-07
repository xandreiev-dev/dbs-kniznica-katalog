const assert = require('node:assert/strict');
const path = require('node:path');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

const config = {
    host: process.env.TEST_DB_HOST || '127.0.0.1',
    port: Number(process.env.TEST_DB_PORT || 3307),
    user: process.env.TEST_DB_USER || 'root',
    password: process.env.TEST_DB_PASSWORD || '',
    multipleStatements: true,
};

async function startServer(database, overrides = {}) {
    const listener = net.createServer();
    listener.listen(0, '127.0.0.1');
    await once(listener, 'listening');
    const port = listener.address().port;
    await new Promise(resolve => listener.close(resolve));
    const server = spawn(process.execPath, ['server.js'], {
        cwd: path.join(__dirname, '..'),
        env: { ...process.env, NODE_ENV: 'test', HOST: '127.0.0.1', CORS_ORIGIN: `http://localhost:${port}`, TRUST_PROXY: '', DB_HOST: config.host, DB_PORT: String(config.port),
            DB_USER: config.user, DB_PASSWORD: config.password, DB_NAME: database, PORT: String(port), ...overrides },
        stdio: 'ignore', windowsHide: true,
    });
    const url = `http://127.0.0.1:${port}`;
    for (let attempt = 0; attempt < 100; attempt++) {
        try {
            await fetch(url);
            return { url, stop: async () => { server.kill(); await once(server, 'exit'); } };
        } catch {
            if (server.exitCode !== null) throw new Error('Test server exited before startup.');
            await new Promise(resolve => setTimeout(resolve, 50));
        }
    }
    server.kill();
    throw new Error('Test server did not start.');
}

async function request(url, route, method = 'GET', body, expected = 200, auth) {
    const response = await fetch(url + route, {
        method, headers: { 'Content-Type': 'application/json', ...(auth?.cookie ? { Cookie: auth.cookie } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (auth && response.headers.has('set-cookie')) {
        const headers = response.headers.getSetCookie();
        auth.setCookie = headers.join('; ');
        const cookies = new Map((auth.cookie || '').split('; ').filter(Boolean).map(pair => {
            const index = pair.indexOf('='); return [pair.slice(0, index), pair.slice(index + 1)];
        }));
        for (const header of headers) {
            const pair = header.split(';')[0];
            const index = pair.indexOf('=');
            if (pair.slice(index + 1)) cookies.set(pair.slice(0, index), pair.slice(index + 1));
            else cookies.delete(pair.slice(0, index));
        }
        auth.cookie = [...cookies].map(([name, value]) => `${name}=${value}`).join('; ');
    }
    const content = await response.text();
    assert.equal(response.status, expected, `${method} ${route}: ${content}`);
    return response.headers.get('content-type')?.includes('application/json') ? JSON.parse(content) : content;
}

module.exports = { config, startServer, request };
