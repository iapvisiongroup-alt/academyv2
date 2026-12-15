import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const origin = 'https://kreateia.com';
const sitemap = read('public/sitemap.xml');
const home = read('index.html');
const services = read('servicios/index.html');
const offers = ['/agentes-ia/', '/software-a-medida/', '/integraciones-api/'];

test('Company footer and LocalBusiness point to the same verified location', () => {
    const footer = read('src/partials/company-footer.html');
    const graph = JSON.parse(home.match(/<script type="application\/ld\+json">([^]*?)<\/script>/)[1])['@graph'];
    const business = graph.find(node => node['@type'] === 'LocalBusiness');
    assert.equal(business.address.streetAddress, 'Calle Lino León Martínez, 6B');
    assert.match(footer, /Lino León Martínez, 6B · Torre Pacheco<\/a>/);
    assert.ok(footer.includes('href="' + business.hasMap + '"'));
    assert.equal(new URL(business.hasMap).hostname, 'www.google.com');
    assert.ok(business.hasMap.includes('!3d' + business.geo.latitude + '!4d' + business.geo.longitude + '!'));
});

test('Commercial and training pages have distinct, canonical metadata before JS loads', () => {
    const titles = new Set();
    const descriptions = new Set();
    for (const path of ['/', '/servicios/', ...offers, '/cursos/', '/cursos-ia/murcia/']) {
        const url = origin + path;
        const html = read(path.slice(1) + 'index.html');
        assert.equal(sitemap.split('<loc>' + url + '</loc>').length, 2, path);
        assert.equal(html.match(/<h1\b/g)?.length, 1, path);
        assert.equal(html.match(/rel="canonical" href="([^"]+)"/)?.[1], url);
        assert.equal(html.match(/property="og:url" content="([^"]+)"/)?.[1], url);
        const title = html.match(/<title>(.+?)<\/title>/)?.[1];
        const description = html.match(/name="description"\s+content="([^"]+)"/)?.[1];
        assert.ok(title && !titles.has(title), path);
        assert.ok(description && !descriptions.has(description), path);
        titles.add(title);
        descriptions.add(description);
        const graph = JSON.parse(html.match(/<script type="application\/ld\+json">([^]*?)<\/script>/)[1])['@graph'];
        assert.equal(graph.find(node => node.url === url && node['@type'] === 'WebPage')?.name, title);
        if (offers.includes(path)) {
            const service = graph.find(node => node['@type'] === 'Service');
            assert.equal(service.url, url);
            assert.equal(service.provider['@id'], origin + '/#organization');
            for (const source of [home, services]) assert.ok(source.includes('href="' + path + '"'), path);
            assert.ok(html.includes('id="contacto"') && html.includes('https://wa.me/34614403913'), path);
        }
    }
});
