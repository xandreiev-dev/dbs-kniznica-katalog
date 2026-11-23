'use strict';

const loginForm = document.querySelector('#prihlasenieForm');
const loginResult = document.querySelector('#vysledok');
const loginMessage = document.querySelector('#login-message');
loginForm.querySelector('[type="submit"]').disabled = true;

function showLoginState() {
    const user = getCurrentUser();
    loginForm.hidden = !!user;
    loginResult.hidden = !user;
    document.querySelector('#login-name').textContent = user?.meno || '';
    document.querySelector('#login-email').textContent = user?.email || '';
    renderLoginStatus();
}

loginForm.addEventListener('submit', async event => {
    event.preventDefault();
    const button = loginForm.querySelector('[type="submit"]');
    button.disabled = true;
    button.textContent = 'Overujem…';
    loginMessage.classList.remove('error', 'success');
    loginMessage.textContent = '';
    try {
        const credentials = Object.fromEntries(new FormData(loginForm));
        const result = await requestCatalog('/api/prihlasenie', 'POST', credentials);
        setCurrentUser(result.pouzivatel);
        loginForm.reset();
        showLoginState();
        loginMessage.textContent = result.sprava;
        loginMessage.classList.add('success');
        document.querySelector('#odhlasitBtn').focus();
    } catch (error) {
        loginMessage.textContent = error.message;
        loginMessage.classList.add('error');
    } finally {
        button.disabled = false;
        button.textContent = 'Prihlasit sa';
    }
});

document.querySelector('#odhlasitBtn').addEventListener('click', async () => {
    const button = document.querySelector('#odhlasitBtn');
    button.disabled = true;
    try {
        const result = await requestCatalog('/api/odhlasenie', 'POST');
        setCurrentUser(null);
        showLoginState();
        loginMessage.classList.remove('error');
        loginMessage.classList.add('success');
        loginMessage.textContent = result.sprava;
        document.querySelector('#email').focus();
    } catch (error) {
        loginMessage.classList.add('error');
        loginMessage.textContent = error.message;
    } finally {
        button.disabled = false;
    }
});

document.addEventListener('authchange', showLoginState);
authenticationReady.then(() => {
    showLoginState();
    loginForm.querySelector('[type="submit"]').disabled = false;
});
