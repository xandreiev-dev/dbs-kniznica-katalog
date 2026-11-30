'use strict';

const infoEl = document.getElementById('vystupInfo');
const theadEl = document.getElementById('vystupHead');
const tbodyEl = document.getElementById('vystupBody');
const actionEl = document.getElementById('vystupAkcia');
const reportButtons = [...document.querySelectorAll('#vystupyTlacidla button')];
const clearHistory = document.getElementById('vymazatVrateneBtn');
const clearDialog = document.getElementById('vymazatVrateneDialog');
const clearForm = document.getElementById('vymazatVrateneForm');
let selectedReport;
let reportLoading;

async function nacitajVystup(typ, nazovZostavy) {
    const button = reportButtons.find(item => item.dataset.typ === typ);
    if (!button) return;
    selectedReport = { typ, nazovZostavy: button.textContent.trim() };
    try { localStorage.setItem('poslednyVystup', JSON.stringify(selectedReport)); }
    catch { /* Reports remain usable if browser storage is blocked. */ }
    reportLoading?.abort();
    const controller = new AbortController();
    reportLoading = controller;
    reportButtons.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    infoEl.textContent = 'Nacitavam zostavu...';
    infoEl.classList.remove('error');
    theadEl.replaceChildren();
    tbodyEl.replaceChildren();
    clearHistory.hidden = true;
    try {
        const odpoved = await fetch('/api/vystupy/' + typ, { signal: controller.signal });
        if (!odpoved.ok) throw new Error(await odpoved.text() || 'Zostavu sa nepodarilo nacitat.');
        const data = await odpoved.json();
        if (reportLoading !== controller) return;
        if (typ === 'moje-vypozicky' && !getCurrentUser()) return;
        infoEl.textContent = `Zostava: ${selectedReport.nazovZostavy} | Pocet zaznamov: ${data.length}`;
        clearHistory.hidden = typ !== 'moje-vypozicky' || !data.some(row => row.vratena);
        if (!data.length) {
            infoEl.textContent += ' | Zostava neobsahuje ziadne zaznamy.';
            return;
        }
        const stlpce = Object.keys(data[0]);
        const header = document.createElement('tr');
        for (const stlpec of stlpce) {
            const th = document.createElement('th');
            th.scope = 'col';
            th.textContent = stlpec;
            header.append(th);
        }
        if (typ === 'moje-vypozicky') {
            const th = document.createElement('th');
            th.scope = 'col';
            th.textContent = 'Akcia';
            header.append(th);
        }
        theadEl.append(header);
        for (const riadok of data) {
            const row = document.createElement('tr');
            for (const stlpec of stlpce) {
                const td = document.createElement('td');
                td.textContent = riadok[stlpec] === null ? 'NULL' : riadok[stlpec];
                row.append(td);
            }
            if (typ === 'moje-vypozicky') {
                const action = document.createElement('td');
                if (!riadok.vratena) {
                    const vratitBtn = document.createElement('button');
                    vratitBtn.type = 'button';
                    vratitBtn.textContent = 'Vratit';
                    vratitBtn.setAttribute('aria-label', `Vratit: ${riadok.nazov} (${riadok.vypozicka_id})`);
                    vratitBtn.addEventListener('click', async () => {
                        vratitBtn.disabled = true;
                        try {
                            const response = await fetch(`/api/vypozicky/${riadok.vypozicka_id}/vratit`, { method: 'PATCH' });
                            const text = await response.text();
                            if (!response.ok) throw new Error(text || 'Vratenie sa nepodarilo.');
                            actionEl.textContent = text;
                            actionEl.classList.remove('error');
                            await nacitajVystup(typ, nazovZostavy);
                        } catch (error) {
                            actionEl.textContent = error.message;
                            actionEl.classList.add('error');
                            vratitBtn.disabled = false;
                        }
                    });
                    action.append(vratitBtn);
                } else action.textContent = 'Vratena';
                row.append(action);
            }
            tbodyEl.append(row);
        }
    } catch (error) {
        if (error.name === 'AbortError' || reportLoading !== controller) return;
        infoEl.textContent = error.message;
        infoEl.classList.add('error');
        theadEl.replaceChildren();
        tbodyEl.replaceChildren();
    }
}

reportButtons.forEach(button => button.addEventListener('click', () => {
    actionEl.textContent = '';
    nacitajVystup(button.dataset.typ, button.textContent.trim());
}));
clearHistory.addEventListener('click', () => {
    document.getElementById('clear-history-error').textContent = '';
    clearDialog.showModal();
    document.getElementById('clear-history-cancel').focus();
});
document.getElementById('clear-history-cancel').addEventListener('click', () => clearDialog.close());
clearForm.addEventListener('submit', async event => {
    event.preventDefault();
    const buttons = [...clearForm.querySelectorAll('button')];
    buttons.forEach(button => { button.disabled = true; });
    try {
        const odpoved = await fetch('/api/vypozicky/vratene', { method: 'DELETE' });
        const text = await odpoved.text();
        if (!odpoved.ok) throw new Error(text || 'Vymazanie sa nepodarilo.');
        clearDialog.close();
        actionEl.textContent = text;
        actionEl.classList.remove('error');
        await nacitajVystup('moje-vypozicky', 'Moje vypozicky');
    } catch (error) {
        document.getElementById('clear-history-error').textContent = error.message;
    } finally { buttons.forEach(button => { button.disabled = false; }); }
});
clearDialog.addEventListener('cancel', event => {
    if (clearForm.querySelector('[type="submit"]').disabled) event.preventDefault();
});
document.addEventListener('authchange', () => {
    clearDialog.close();
    if (selectedReport?.typ === 'moje-vypozicky') nacitajVystup(selectedReport.typ, selectedReport.nazovZostavy);
});
authenticationReady.then(() => {
    try {
        const report = JSON.parse(localStorage.getItem('poslednyVystup'));
        if (report && typeof report.typ === 'string') nacitajVystup(report.typ, report.nazovZostavy);
    } catch { /* Ignore invalid preferences rather than preventing report selection. */ }
});
