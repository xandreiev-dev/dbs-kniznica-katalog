'use strict';

const usersForm = document.querySelector('#registraciaForm');
const userMessage = document.querySelector('#sprava');
const usersRows = document.querySelector('#zoznamPouzivatelov');
const usersStatus = document.querySelector('#users-status');
const usersRetry = document.querySelector('#users-retry');
const deleteDialog = document.querySelector('#delete-dialog');
const deleteForm = document.querySelector('#delete-form');
let selectedUser;
let loadingUsers;

async function loadUsers(message = '') {
    if (!getCurrentUser()) return;
    loadingUsers?.abort();
    const controller = new AbortController();
    loadingUsers = controller;
    usersRetry.hidden = true;
    usersStatus.textContent = 'Nacitavam pouzivatelov…';
    usersStatus.classList.remove('error');
    try {
        const users = await requestCatalog('/api/pouzivatelia', 'GET', undefined, controller.signal);
        if (loadingUsers !== controller) return;
        document.querySelector('#users-count').textContent = `Pocet pouzivatelov: ${users.length}`;
        usersRows.replaceChildren();
        for (const user of users) {
            const row = usersRows.insertRow();
            row.setAttribute('role', 'row');
            for (const value of [user.id, user.meno, user.email]) {
                const cell = row.insertCell();
                cell.setAttribute('role', 'cell');
                cell.textContent = value;
            }
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'danger-outline';
            button.textContent = 'Vymazat';
            button.setAttribute('aria-label', `Vymazat: ${user.meno}`);
            button.addEventListener('click', () => {
                selectedUser = user;
                document.querySelector('#delete-description').textContent = `${user.meno} (${user.email}) bude natrvalo odstraneny zo zoznamu.`;
                document.querySelector('#delete-error').textContent = '';
                deleteDialog.showModal();
                document.querySelector('#cancel-delete').focus();
            });
            const action = row.insertCell();
            action.setAttribute('role', 'cell');
            action.append(button);
        }
        if (!users.length) {
            const row = usersRows.insertRow();
            row.setAttribute('role', 'row');
            const empty = row.insertCell();
            empty.setAttribute('role', 'cell');
            empty.colSpan = 4;
            empty.className = 'empty';
            empty.textContent = 'Zatial nie su zaregistrovani ziadni pouzivatelia.';
        }
        usersStatus.textContent = message;
    } catch (error) {
        if (error.name === 'AbortError' || loadingUsers !== controller) return;
        usersStatus.textContent = message ? `${message} Zoznam sa nepodarilo obnovit.` : error.message;
        usersStatus.classList.add('error');
        usersRetry.hidden = false;
    }
}

usersForm.addEventListener('submit', async event => {
    event.preventDefault();
    const submit = usersForm.querySelector('[type="submit"]');
    submit.disabled = true;
    submit.textContent = 'Registrujem…';
    userMessage.classList.remove('error', 'success');
    userMessage.textContent = '';
    try {
        const user = Object.fromEntries(new FormData(usersForm));
        userMessage.textContent = await requestCatalog('/api/pouzivatelia', 'POST', user);
        userMessage.classList.add('success');
        usersForm.reset();
        await loadUsers();
    } catch (error) {
        userMessage.textContent = error.message;
        userMessage.classList.add('error');
    } finally {
        submit.disabled = false;
        submit.textContent = 'Registrovat pouzivatela';
    }
});

deleteForm.addEventListener('submit', async event => {
    event.preventDefault();
    const user = selectedUser;
    if (!user) return;
    const buttons = [...deleteForm.querySelectorAll('button')];
    buttons.forEach(button => { button.disabled = true; });
    document.querySelector('#delete-error').textContent = '';
    try {
        const message = await requestCatalog(`/api/pouzivatelia/${user.id}`, 'DELETE');
        if (getCurrentUser()?.id === user.id) {
            setCurrentUser(null);
        }
        deleteDialog.close();
        await loadUsers(message);
    } catch (error) {
        document.querySelector('#delete-error').textContent = error.message;
    } finally {
        buttons.forEach(button => { button.disabled = false; });
    }
});

document.querySelector('#cancel-delete').addEventListener('click', () => deleteDialog.close());
deleteDialog.addEventListener('cancel', event => {
    if (deleteForm.querySelector('[type="submit"]').disabled) event.preventDefault();
});
usersRetry.addEventListener('click', () => loadUsers());
function updateUsersAccess() {
    const allowed = !!getCurrentUser();
    const wasAllowed = !document.querySelector('#users-content').hidden;
    document.querySelector('#users-content').hidden = !allowed;
    document.querySelector('#users-access-notice').hidden = allowed;
    if (allowed && !wasAllowed) loadUsers();
    else if (!allowed) {
        loadingUsers?.abort();
        usersRows.replaceChildren();
        deleteDialog.close();
    }
}

document.addEventListener('authchange', updateUsersAccess);
authenticationReady.then(updateUsersAccess);
