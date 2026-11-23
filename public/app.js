'use strict';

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
        throw new Error(typeof result === 'string' ? result || 'Poziadavka zlyhala.' : result.sprava || 'Poziadavka zlyhala.');
    }
    return result;
}

function getCurrentUser() {
    try {
        const user = JSON.parse(sessionStorage.getItem('prihlasenyPouzivatel'));
        if (Number.isInteger(user?.id) && typeof user.meno === 'string' && typeof user.email === 'string') return user;
        sessionStorage.removeItem('prihlasenyPouzivatel');
    } catch {
        // Storage can be unavailable in private or restricted browser contexts.
    }
    return null;
}

function renderLoginStatus() {
    const user = getCurrentUser();
    const label = document.querySelector('#session-user');
    if (label) {
        label.hidden = !user;
        label.textContent = user ? `Prihlaseny: ${user.meno}` : '';
    }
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
