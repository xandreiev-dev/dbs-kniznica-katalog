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
        if (response.status === 401 && url !== '/api/prihlasenie') setCurrentUser(null);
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
        if (user) sessionStorage.setItem('prihlasenyPouzivatel', JSON.stringify(user));
        else sessionStorage.removeItem('prihlasenyPouzivatel');
    } catch {
        // Storage can be unavailable in private or restricted browser contexts.
    }
    renderLoginStatus();
    if (changed) document.dispatchEvent(new Event('authchange'));
}

async function refreshCurrentUser() {
    const revision = ++authRevision;
    try {
        const result = await requestCatalog('/api/prihlasenie');
        if (revision === authRevision) setCurrentUser(result.pouzivatel);
    } catch {
        if (revision === authRevision) setCurrentUser(null);
    }
    return getCurrentUser();
}

function renderLoginStatus() {
    const user = getCurrentUser();
    const label = document.querySelector('#session-user');
    if (label) {
        label.hidden = !user;
        label.textContent = user ? `Prihlaseny: ${user.meno}` : '';
    }
    document.querySelectorAll('[data-members-only]').forEach(link => { link.hidden = !user; });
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
        renderLoginStatus();
    } catch {
        // Keep the fallback links when the shared navigation cannot be fetched.
    }
}

loadTopbar();
const authenticationReady = refreshCurrentUser();
window.addEventListener('focus', () => refreshCurrentUser());
window.addEventListener('pageshow', event => { if (event.persisted) refreshCurrentUser(); });
