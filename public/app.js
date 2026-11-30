'use strict';

let authenticatedUser = null;
let authRevision = 0;

async function requestCatalog(url, method = 'GET', data, signal) {
    const options = { method, signal };
    if (data !== undefined) {
        options.headers = { 'Content-Type': 'application/json' };
        options.body = JSON.stringify(data);
    }
    const response = await fetch(url, options);
    const result = response.headers.get('Content-Type')?.includes('application/json')
        ? await response.json() : await response.text();
    if (!response.ok) {
        if (response.status === 401 && !['/api/prihlasenie', '/api/me'].includes(url)) setCurrentUser(null);
        throw new Error(typeof result === 'string' ? result || 'Poziadavka zlyhala.' : result.sprava || 'Poziadavka zlyhala.');
    }
    return result;
}

function getCurrentUser() {
    return authenticatedUser;
}

function setCurrentUser(user) {
    authRevision++;
    const changed = authenticatedUser?.id !== user?.id || authenticatedUser?.meno !== user?.meno || authenticatedUser?.email !== user?.email;
    authenticatedUser = user;
    try {
        if (!user) sessionStorage.removeItem('prihlasenyPouzivatel');
    } catch {
        // Storage can be unavailable in private or restricted browser contexts.
    }
    renderLoginStatus();
    if (changed) document.dispatchEvent(new Event('authchange'));
}

async function refreshCurrentUser() {
    const revision = ++authRevision;
    try {
        const result = await requestCatalog('/api/me');
        if (revision === authRevision) setCurrentUser(result.prihlaseny ? result.pouzivatel : null);
    } catch {
        if (revision === authRevision) setCurrentUser(null);
    }
    return getCurrentUser();
}

function renderLoginStatus() {
    const user = getCurrentUser();
    const label = document.querySelector('#stavPrihlasenia');
    if (label) {
        const state = user ? `${user.id}:${user.meno}` : 'guest';
        if (label.dataset.state === state) return;
        label.dataset.state = state;
        label.replaceChildren();
        if (user) {
            const name = document.createElement('span');
            name.textContent = `Prihlaseny: ${user.meno}`;
            const logout = document.createElement('button');
            logout.type = 'button';
            logout.id = 'topbar-logout';
            logout.textContent = 'Odhlasit';
            logout.addEventListener('click', async () => {
                logout.disabled = true;
                try {
                    await requestCatalog('/api/odhlasenie', 'POST');
                    setCurrentUser(null);
                    location.reload();
                } catch (error) {
                    const message = document.createElement('span');
                    message.setAttribute('role', 'alert');
                    message.textContent = error.message;
                    label.append(message);
                    logout.disabled = false;
                }
            });
            label.append(name, logout);
        } else {
            const login = document.createElement('a');
            login.href = '/prihlasenie.html';
            login.textContent = 'Neprihlaseny';
            label.append(login);
        }
    }
}

function applyTheme(tema) {
    const dark = tema === 'dark';
    document.body.classList.toggle('dark-mode', dark);
    const button = document.querySelector('#temaBtn');
    if (button) {
        button.textContent = dark ? 'Svetly rezim' : 'Tmavy rezim';
        button.setAttribute('aria-pressed', String(dark));
    }
}

function inicializujStav() {
    try { applyTheme(localStorage.getItem('tema')); } catch { applyTheme('light'); }
    const temaBtn = document.querySelector('#temaBtn');
    if (temaBtn) temaBtn.onclick = () => {
        const tema = document.body.classList.contains('dark-mode') ? 'light' : 'dark';
        applyTheme(tema);
        try { localStorage.setItem('tema', tema); } catch { /* Theme still works without persistence. */ }
    };
    renderLoginStatus();
}

async function loadTopbar() {
    const header = document.querySelector('#topbar');
    if (!header) return;
    try {
        const response = await fetch('/topbar.html');
        if (!response.ok) throw new Error('Navigacia sa nenacitala.');
        const template = document.createElement('template');
        template.innerHTML = await response.text();
        header.replaceChildren(template.content);
        const currentPath = location.pathname === '/' ? '/knihy.html' : location.pathname;
        for (const link of header.querySelectorAll('nav a')) {
            if (link.pathname === currentPath) link.setAttribute('aria-current', 'page');
        }
        inicializujStav();
    } catch {
        // Keep the fallback links when the shared navigation cannot be fetched.
    }
}

inicializujStav();
loadTopbar();
const authenticationReady = refreshCurrentUser();
window.addEventListener('focus', () => refreshCurrentUser());
window.addEventListener('pageshow', event => { if (event.persisted) refreshCurrentUser(); });
