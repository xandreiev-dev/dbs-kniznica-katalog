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
const priceDialog = document.querySelector('#price-dialog');
const priceForm = document.querySelector('#price-form');
const currency = new Intl.NumberFormat('sk-SK', { style: 'currency', currency: 'EUR' });
let books = [];
let editingId = null;
let loading;
let searchTimer;

function renderBooks() {
    count.textContent = `Počet kníh: ${books.length}`;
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
        cell.colSpan = 6;
        cell.className = 'empty';
        cell.textContent = search.value.trim() ? 'Vyhľadávaniu nezodpovedá žiadna kniha.' : 'V katalógu zatiaľ nie sú knihy.';
        return;
    }

    for (const book of books) {
        const row = rows.insertRow();
        row.setAttribute('role', 'row');
        const values = [book.id, book.nazov, book.autor, book.rok ?? '—',
            book.cena == null ? '—' : currency.format(Number(book.cena))];
        for (const value of values) {
            const cell = row.insertCell();
            cell.setAttribute('role', 'cell');
            cell.textContent = value;
        }
        const edit = document.createElement('button');
        edit.type = 'button';
        edit.textContent = 'Upraviť';
        edit.setAttribute('aria-label', `Upraviť: ${book.nazov}`);
        edit.addEventListener('click', () => openBook(book));
        const action = row.insertCell();
        action.setAttribute('role', 'cell');
        action.append(edit);
    }
}

async function loadBooks(message = '') {
    clearTimeout(searchTimer);
    loading?.abort();
    const controller = new AbortController();
    loading = controller;
    status.textContent = 'Načítavam knihy…';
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
        status.textContent = message ? `${message} Zoznam sa nepodarilo obnoviť.` : error.message;
        status.classList.add('error');
        retry.hidden = false;
    }
}

function openBook(book) {
    editingId = book?.id ?? null;
    bookForm.reset();
    document.querySelector('#book-heading').textContent = book ? 'Upraviť knihu' : 'Pridať knihu';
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
        await requestCatalog(id === null ? '/api/knihy' : `/api/knihy/${id}`,
            id === null ? 'POST' : 'PUT', data);
        return id === null ? 'Kniha bola pridaná.' : 'Zmeny knihy boli uložené.';
    });
});

priceForm.addEventListener('submit', event => {
    event.preventDefault();
    const percento = Number(priceForm.elements.percento.value);
    save(priceForm, priceDialog, document.querySelector('#price-error'), async () => {
        const result = await requestCatalog('/api/knihy/zvysenie-ceny', 'PATCH', { percento });
        return `Zvýšenie o ${percento.toLocaleString('sk-SK')} % dokončené. Počet kníh: ${result.pocet}.`;
    });
});

for (const dialog of [bookDialog, priceDialog]) {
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

loadBooks();
