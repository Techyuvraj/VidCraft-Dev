const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const rootDir = __dirname;
const dataDir = path.join(rootDir, 'data');
const usersFile = path.join(dataDir, 'users.json');
const sessions = new Map();
const port = process.env.PORT || 8000;

const contentTypes = {
    '.css': 'text/css; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
    '.jpeg': 'image/jpeg',
    '.jpg': 'image/jpeg',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.pdf': 'application/pdf',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
};

ensureDataStore();

http.createServer(async (req, res) => {
    try {
        const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);

        if (url.pathname.startsWith('/api/')) {
            await handleApi(req, res, url);
            return;
        }

        serveStatic(req, res, url);
    } catch (error) {
        sendJson(res, 500, { message: 'Internal server error.' });
    }
}).listen(port, () => {
    console.log(`Server running at http://localhost:${port}`);
});

function ensureDataStore() {
    if (!fs.existsSync(dataDir)) {
        fs.mkdirSync(dataDir, { recursive: true });
    }

    if (!fs.existsSync(usersFile)) {
        fs.writeFileSync(usersFile, JSON.stringify({ users: [] }, null, 2));
    }
}

async function handleApi(req, res, url) {
    if (req.method === 'POST' && url.pathname === '/api/auth/register') {
        const body = await parseJsonBody(req);
        const name = (body.name || '').trim();
        const email = (body.email || '').trim().toLowerCase();
        const password = body.password || '';

        if (!name || !email || !password) {
            sendJson(res, 400, { message: 'Name, email, and password are required.' });
            return;
        }

        if (!isValidEmail(email)) {
            sendJson(res, 400, { message: 'Please enter a valid email address.' });
            return;
        }

        if (password.length < 6) {
            sendJson(res, 400, { message: 'Password must be at least 6 characters.' });
            return;
        }

        const db = readUsersDb();
        const existingUser = db.users.find((user) => user.email === email);

        if (existingUser) {
            sendJson(res, 409, { message: 'An account with this email already exists.' });
            return;
        }

        const passwordHash = hashPassword(password);
        const user = {
            id: crypto.randomUUID(),
            name,
            email,
            passwordHash,
            purchased: false,
            createdAt: new Date().toISOString(),
        };

        db.users.push(user);
        writeUsersDb(db);

        const sessionId = createSession(user.id);
        setSessionCookie(res, sessionId);
        sendJson(res, 201, { user: sanitizeUser(user), message: 'Registration successful.' });
        return;
    }

    if (req.method === 'POST' && url.pathname === '/api/auth/login') {
        const body = await parseJsonBody(req);
        const email = (body.email || '').trim().toLowerCase();
        const password = body.password || '';

        if (!email || !password) {
            sendJson(res, 400, { message: 'Email and password are required.' });
            return;
        }

        const db = readUsersDb();
        const user = db.users.find((item) => item.email === email);

        if (!user || !verifyPassword(password, user.passwordHash)) {
            sendJson(res, 401, { message: 'Invalid email or password.' });
            return;
        }

        const sessionId = createSession(user.id);
        setSessionCookie(res, sessionId);
        sendJson(res, 200, { user: sanitizeUser(user), message: 'Login successful.' });
        return;
    }

    if (req.method === 'POST' && url.pathname === '/api/auth/logout') {
        const sessionId = getSessionId(req);

        if (sessionId) {
            sessions.delete(sessionId);
        }

        clearSessionCookie(res);
        sendJson(res, 200, { message: 'Logged out successfully.' });
        return;
    }

    if (req.method === 'GET' && url.pathname === '/api/auth/me') {
        const user = getAuthenticatedUser(req);

        if (!user) {
            sendJson(res, 200, { user: null });
            return;
        }

        sendJson(res, 200, { user: sanitizeUser(user) });
        return;
    }

    if (req.method === 'POST' && url.pathname === '/api/purchase/demo') {
        const user = getAuthenticatedUser(req);

        if (!user) {
            sendJson(res, 401, { message: 'Please log in before purchasing.' });
            return;
        }

        const db = readUsersDb();
        const dbUser = db.users.find((item) => item.id === user.id);
        dbUser.purchased = true;
        dbUser.purchasedAt = new Date().toISOString();
        writeUsersDb(db);

        sendJson(res, 200, { user: sanitizeUser(dbUser), message: 'Plan unlocked successfully.' });
        return;
    }

    sendJson(res, 404, { message: 'Route not found.' });
}

function serveStatic(req, res, url) {
    const pathname = url.pathname === '/' ? '/index.html' : url.pathname;
    const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
    const filePath = path.join(rootDir, safePath);

    if (!filePath.startsWith(rootDir)) {
        sendText(res, 403, 'Forbidden');
        return;
    }

    fs.readFile(filePath, (error, data) => {
        if (error) {
            sendText(res, 404, 'Not found');
            return;
        }

        const ext = path.extname(filePath).toLowerCase();
        res.writeHead(200, { 'Content-Type': contentTypes[ext] || 'application/octet-stream' });
        res.end(data);
    });
}

function parseJsonBody(req) {
    return new Promise((resolve, reject) => {
        let raw = '';

        req.on('data', (chunk) => {
            raw += chunk;

            if (raw.length > 1e6) {
                req.destroy();
                reject(new Error('Payload too large'));
            }
        });

        req.on('end', () => {
            if (!raw) {
                resolve({});
                return;
            }

            try {
                resolve(JSON.parse(raw));
            } catch (error) {
                reject(error);
            }
        });

        req.on('error', reject);
    }).catch(() => {
        return {};
    });
}

function readUsersDb() {
    ensureDataStore();
    return JSON.parse(fs.readFileSync(usersFile, 'utf8'));
}

function writeUsersDb(db) {
    fs.writeFileSync(usersFile, JSON.stringify(db, null, 2));
}

function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
    return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
    const [salt, originalHash] = storedHash.split(':');

    if (!salt || !originalHash) {
        return false;
    }

    const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
    return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(originalHash, 'hex'));
}

function sanitizeUser(user) {
    return {
        id: user.id,
        name: user.name,
        email: user.email,
        purchased: Boolean(user.purchased),
    };
}

function createSession(userId) {
    const sessionId = crypto.randomBytes(24).toString('hex');
    sessions.set(sessionId, { userId, createdAt: Date.now() });
    return sessionId;
}

function getSessionId(req) {
    const cookies = parseCookies(req.headers.cookie || '');
    return cookies.sessionId || null;
}

function getAuthenticatedUser(req) {
    const sessionId = getSessionId(req);

    if (!sessionId || !sessions.has(sessionId)) {
        return null;
    }

    const session = sessions.get(sessionId);
    const db = readUsersDb();
    return db.users.find((user) => user.id === session.userId) || null;
}

function parseCookies(cookieHeader) {
    return cookieHeader.split(';').reduce((cookies, part) => {
        const [key, ...value] = part.trim().split('=');

        if (!key) {
            return cookies;
        }

        cookies[key] = decodeURIComponent(value.join('='));
        return cookies;
    }, {});
}

function setSessionCookie(res, sessionId) {
    res.setHeader('Set-Cookie', `sessionId=${sessionId}; HttpOnly; Path=/; Max-Age=86400; SameSite=Lax`);
}

function clearSessionCookie(res) {
    res.setHeader('Set-Cookie', 'sessionId=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax');
}

function sendJson(res, statusCode, payload) {
    const body = JSON.stringify(payload);
    res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(body);
}

function sendText(res, statusCode, message) {
    res.writeHead(statusCode, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(message);
}

function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}
