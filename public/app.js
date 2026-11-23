'use strict';

async function requestCatalog(url, method = 'GET', data, signal) {
    const options = { method, signal };
    if (data !== undefined) {
        options.headers = { 'Content-Type': 'application/json' };
        options.body = JSON.stringify(data);
    }
    const response = await fetch(url, options);
    if (!response.ok) {
        throw new Error((await response.text()) || 'Požiadavka zlyhala.');
    }
    return response.headers.get('Content-Type')?.includes('application/json')
        ? response.json()
        : response.text();
}
