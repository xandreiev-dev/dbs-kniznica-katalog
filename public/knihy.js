'use strict';

const rows = document.querySelector('#book-rows');
const search = document.querySelector('#hladatInput');
const sortColumn = document.querySelector('#zoraditSelect');
const sortDirection = document.querySelector('#smerSelect');
const count = document.querySelector('#book-count');
const status = document.querySelector('#status');
const retry = document.querySelector('#retry');
const addBook = document.querySelector('#add-book');
const raisePrice = document.querySelector('#raise-price');
const bookDialog = document.querySelector('#book-dialog');
const bookForm = document.querySelector('#book-form');
const bookPriceDialog = document.querySelector('#book-price-dialog');
const bookPriceForm = document.querySelector('#book-price-form');
const priceDialog = document.querySelector('#price-dialog');
const priceForm = document.querySelector('#price-form');
const currency = new Intl.NumberFormat('sk-SK', { style: 'currency', currency: 'EUR' });
let books = [];
let editingId = null;
let pricingId = null;
let loading;
let searchTimer;

function renderBooks() {
    count.textContent = `Pocet knih: ${books.length}`;
    const headers = document.querySelectorAll('.book-table th');
    const sortedIndex = ['id', 'nazov', 'autor', 'rok', 'cena'].indexOf(sortColumn.value);
    headers.forEach((header, index) => {
        if (index === sortedIndex) header.setAttribute('aria-sort', sortDirection.value === 'DESC' ? 'descending' : 'ascending');
        else header.removeAttribute('aria-sort');
    });
    rows.replaceChildren();

    if (!books.length) {
        const row = rows.insertRow();
        row.setAttribute('role', 'row');
        const cell = row.insertCell();
        cell.setAttribute('role', 'cell');
        cell.colSpan = getCurrentUser() ? 8 : 7;
        cell.className = 'empty';
        cell.textContent = search.value.trim() ? 'Vyhladavaniu nezodpoveda ziadna kniha.' : 'V katalogu zatial nie su knihy.';
        return;
    }

    for (const kniha of books) {
        const row = rows.insertRow();
        row.setAttribute('role', 'row');
        const values = [kniha.id, kniha.nazov, kniha.autor, kniha.rok ?? '—'];
        for (const value of values) {
            const cell = row.insertCell();
            cell.setAttribute('role', 'cell');
            cell.textContent = value;
        }
        const price = row.insertCell();
        price.setAttribute('role', 'cell');
        price.textContent = kniha.cena == null ? '—' : currency.format(Number(kniha.cena));
        for (const value of [kniha.pocet_kusov, kniha.kategoria]) {
            const cell = row.insertCell();
            cell.setAttribute('role', 'cell');
            cell.textContent = value;
        }
        if (!getCurrentUser()) continue;
        const edit = document.createElement('button');
        edit.type = 'button';
        edit.textContent = 'Upravit';
        edit.setAttribute('aria-label', `Upravit: ${kniha.nazov}`);
        edit.addEventListener('click', () => openBook(kniha));
        const changePrice = document.createElement('button');
        changePrice.type = 'button';
        changePrice.textContent = 'Zmenit cenu';
        changePrice.setAttribute('aria-label', `Zmenit cenu: ${kniha.nazov}`);
        changePrice.addEventListener('click', () => openBookPrice(kniha));
        const pozicatBtn = document.createElement('button');
        pozicatBtn.type = 'button';
        pozicatBtn.textContent = 'Pozicat';
        pozicatBtn.disabled = kniha.pocet_kusov <= 0;
        pozicatBtn.setAttribute('aria-label', `Pozicat: ${kniha.nazov}`);
        pozicatBtn.addEventListener('click', async () => {
            pozicatBtn.disabled = true;
            try {
                const odpoved = await fetch('/api/vypozicky', {
                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ kniha_id: kniha.id }),
                });
                const message = await odpoved.text();
                if (!odpoved.ok) throw new Error(message || 'Vypozicka sa nepodarila.');
                await loadBooks(message);
            } catch (error) {
                status.textContent = error.message;
                status.classList.add('error');
                pozicatBtn.disabled = kniha.pocet_kusov <= 0;
            }
        });
        const action = row.insertCell();
        action.setAttribute('role', 'cell');
        action.className = 'book-actions';
        const buttons = document.createElement('div');
        buttons.className = 'row-actions';
        buttons.append(edit, changePrice, pozicatBtn);
        action.append(buttons);
    }
}

async function loadBooks(message = '') {
    try { localStorage.setItem('poslednyFilter', JSON.stringify({ hladat: search.value, zoradit: sortColumn.value, smer: sortDirection.value })); }
    catch { /* Filtering does not require localStorage. */ }
    clearTimeout(searchTimer);
    loading?.abort();
    const controller = new AbortController();
    loading = controller;
    status.textContent = 'Nacitavam knihy…';
    status.classList.remove('error');
    retry.hidden = true;
    addBook.disabled = true;
    raisePrice.disabled = true;
    try {
        const params = new URLSearchParams({ hladat: search.value, zoradit: sortColumn.value, smer: sortDirection.value });
        const result = await requestCatalog(`/api/knihy?${params}`, 'GET', undefined, controller.signal);
        if (loading !== controller) return;
        books = result;
        renderBooks();
        addBook.disabled = false;
        raisePrice.disabled = false;
        status.textContent = message;
    } catch (error) {
        if (error.name === 'AbortError' || loading !== controller) return;
        status.textContent = message ? `${message} Zoznam sa nepodarilo obnovit.` : error.message;
        status.classList.add('error');
        retry.hidden = false;
    }
}

function openBook(book) {
    if (!getCurrentUser()) return;
    editingId = book?.id ?? null;
    bookForm.reset();
    document.querySelector('#book-heading').textContent = book ? 'Upravit knihu' : 'Pridat knihu';
    document.querySelector('#book-error').textContent = '';
    const authors = document.querySelector('#authors');
    authors.replaceChildren(...[...new Set(books.map(item => item.autor))].filter(Boolean).sort().map(name => {
        const option = document.createElement('option');
        option.value = name;
        return option;
    }));
    if (book) {
        for (const field of ['nazov', 'autor', 'rok', 'cena']) {
            bookForm.elements[field].value = book[field] ?? '';
        }
    }
    bookDialog.showModal();
}

function openBookPrice(kniha) {
    if (!getCurrentUser()) return;
    pricingId = kniha.id;
    bookPriceForm.reset();
    document.querySelector('#book-price-title').textContent = kniha.nazov;
    document.querySelector('#cena').value = kniha.cena ?? '';
    document.querySelector('#book-price-error').textContent = '';
    bookPriceDialog.showModal();
    document.querySelector('#cena').select();
}

async function save(form, dialog, errorElement, submit) {
    const buttons = [...form.querySelectorAll('button')];
    buttons.forEach(button => { button.disabled = true; });
    errorElement.textContent = '';
    try {
        const message = await submit();
        dialog.close();
        await loadBooks(message);
    } catch (error) {
        errorElement.textContent = error.message;
    } finally {
        buttons.forEach(button => { button.disabled = false; });
    }
}

bookForm.addEventListener('submit', event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(bookForm));
    data.rok = Number(data.rok);
    data.cena = data.cena === '' ? null : Number(data.cena);
    const id = editingId;
    save(bookForm, bookDialog, document.querySelector('#book-error'), async () => {
        if (id === null) await requestCatalog('/api/knihy', 'POST', data);
        else await requestCatalog(`/api/knihy/${id}`, 'PUT', data);
        return id === null ? 'Kniha bola pridana.' : 'Zmeny knihy boli ulozene.';
    });
});

bookPriceForm.addEventListener('submit', event => {
    event.preventDefault();
    const id = pricingId;
    const cena = Number(document.querySelector('#cena').value);
    save(bookPriceForm, bookPriceDialog, document.querySelector('#book-price-error'), async () => {
        await requestCatalog(`/api/knihy/${id}/cena`, 'PATCH', { cena });
        return 'Cena knihy bola zmenena.';
    });
});

priceForm.addEventListener('submit', event => {
    event.preventDefault();
    const percento = Number(priceForm.elements.percento.value);
    save(priceForm, priceDialog, document.querySelector('#price-error'), async () => {
        const result = await requestCatalog('/api/knihy/zvysenie-ceny', 'PATCH', { percento });
        return `Zvysenie o ${percento.toLocaleString('sk-SK')} % dokoncene. Pocet knih: ${result.pocet}.`;
    });
});

for (const dialog of [bookDialog, bookPriceDialog, priceDialog]) {
    dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('cancel', event => {
        if (dialog.querySelector('button[type="submit"]').disabled) event.preventDefault();
    });
}

search.addEventListener('input', () => {
    clearTimeout(searchTimer);
    loading?.abort();
    searchTimer = setTimeout(() => loadBooks(), 180);
});
sortColumn.addEventListener('change', () => loadBooks());
sortDirection.addEventListener('change', () => loadBooks());
document.querySelector('#resetFilterBtn').addEventListener('click', () => {
    search.value = '';
    sortColumn.value = 'id';
    sortDirection.value = 'ASC';
    loadBooks();
});
retry.addEventListener('click', () => loadBooks());
addBook.addEventListener('click', () => openBook());
raisePrice.addEventListener('click', () => {
    priceForm.reset();
    document.querySelector('#price-error').textContent = '';
    priceDialog.showModal();
});

function updateBookAccess() {
    const canEdit = !!getCurrentUser();
    addBook.hidden = !canEdit;
    raisePrice.hidden = !canEdit;
    document.querySelector('#book-actions-heading').hidden = !canEdit;
    document.querySelector('#guest-notice').hidden = canEdit;
    document.querySelector('#editor-description').hidden = !canEdit;
    if (!canEdit) {
        for (const dialog of [bookDialog, bookPriceDialog, priceDialog]) dialog.close();
    }
    renderBooks();
}

document.addEventListener('authchange', updateBookAccess);
try {
    const filter = JSON.parse(localStorage.getItem('poslednyFilter'));
    if (filter && typeof filter.hladat === 'string' && filter.hladat.length <= 255) {
        search.value = filter.hladat;
        if (['id', 'nazov', 'autor', 'rok', 'cena'].includes(filter.zoradit)) sortColumn.value = filter.zoradit;
        if (['ASC', 'DESC'].includes(filter.smer)) sortDirection.value = filter.smer;
    }
} catch { /* Ignore incomplete or invalid saved filters. */ }
updateBookAccess();
loadBooks();
