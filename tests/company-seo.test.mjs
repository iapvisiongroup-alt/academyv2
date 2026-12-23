import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const origin = 'https://kreateia.com';
const sitemap = read('public/sitemap.xml');
const home = read('index.html');
const services = read('servicios/index.html');
const offers = ['/agentes-ia/', '/software-a-medida/', '/integraciones-api/', '/produccion-audiovisual/'];

test('Catalog lists the actual services and the commercial images have descriptions', () => {
    const graph = JSON.parse(services.match(/<script type="application\/ld\+json">([^]*?)<\/script>/)[1])['@graph'];
    const catalog = graph.find(node => node['@type'] === 'OfferCatalog');
    assert.ok(home.includes(catalog['@id']));
    for (const path of offers) {
        assert.ok(catalog.itemListElement.some(item => item.itemOffered['@id'] === origin + path + '#service'));
    }
    for (const path of ['/', '/servicios/', ...offers]) {
        const html = read(path.slice(1) + 'index.html');
        for (const image of html.match(/<img\b[^>]+>/g) || []) assert.match(image, /alt="[^"]+"/);
    }
});

test('AI referrals are opt-in, limited to a known name and cleared on opt-out or a new campaign', () => {
    const data = new Map();
    const sessionStorage = {
        setItem: (key, value) => data.set(key, value),
        removeItem: key => data.delete(key),
        getItem: key => data.get(key),
    };
    let optional = false;
    const visit = (referrer, search = '') => {
        const window = {};
        runInNewContext(read('public/servicios/privacy.js'), {
            window, sessionStorage, location: { origin, search }, URL, URLSearchParams,
            localStorage: { getItem: () => JSON.stringify({ version: 2, optional }) },
            document: { referrer, addEventListener() {}, querySelector: () => ({}) },
        });
        return window.kreateiaAssistantReferral;
    };
    const first = visit('https://chatgpt.com/c/private');
    assert.equal(first(), '');
    assert.equal(data.size, 0);
    optional = true;
    assert.equal(first(), 'ChatGPT');
    assert.deepEqual([...data.values()], ['ChatGPT']);
    const next = visit(origin + '/servicios/');
    assert.equal(next(), 'ChatGPT');
    optional = false;
    assert.equal(next(), '');
    assert.equal(data.size, 0);
    optional = true;
    assert.equal(visit('https://www.perplexity.ai/')(), 'Perplexity');
    assert.equal(visit('https://chatgpt.com.example.com/')(), '');
    assert.equal(visit('', '?utm_source=chatgpt.com')(), 'ChatGPT');
    assert.equal(visit('https://chatgpt.com/', '?utm_medium=cpc')(), '');
    assert.equal(visit('https://gemini.google.com/', '?gclid=test')(), '');
    assert.equal(data.size, 0);
});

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

test('Video game course has its own offer, image and direct links from the course catalog', () => {
    const path = '/cursos/videojuegos-ia/';
    const detail = read('cursos/videojuegos-ia/index.html');
    const catalog = read('cursos/index.html');
    const graph = JSON.parse(detail.match(/<script type="application\/ld\+json">([^]*?)<\/script>/)[1])['@graph'];
    const course = graph.find(node => node['@type'] === 'Course');
    assert.equal(course.url, origin + path);
    assert.equal(course.offers.priceCurrency, 'EUR');
    assert.equal(course.offers.price, '690');
    assert.equal(course.hasCourseInstance.location.address.addressLocality, 'Torre Pacheco');
    assert.ok(read('public' + new URL(course.image).pathname).length);
    assert.ok(read('cursos-ia/murcia/index.html').includes('href="' + path + '"'));
    const feature = catalog.split('id="videojuegos-ia"')[1].split('</section>')[0];
    assert.ok(feature.includes('href="' + path + '"'));
    for (const html of [feature, detail]) {
        assert.match(html, /690 €/);
        assert.match(html, /8 clases/);
        assert.match(html, /No incluido en el programa anual/);
        assert.ok(html.includes('https://wa.me/34614403913?text='));
    }
});

test('Commercial and training pages have distinct, canonical metadata before JS loads', () => {
    const titles = new Set();
    const descriptions = new Set();
    for (const path of ['/', '/servicios/', ...offers, '/cursos/', '/cursos-ia/murcia/', '/cursos/videojuegos-ia/']) {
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
