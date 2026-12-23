import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const origin = 'https://kreateia.com';
const topics = ['Empresas', 'Herramientas', 'Ciberseguridad', 'Audiovisual'];
const services = {
    '/servicios/': 'Servicios para empresas',
    '/agentes-ia/': 'Agentes de IA',
    '/integraciones-api/': 'Integraciones por API',
    '/software-a-medida/': 'Software a medida',
    '/produccion-audiovisual/': 'Producción audiovisual',
    '/cursos/': 'Cursos de IA',
};
const dateFormat = new Intl.DateTimeFormat('es-ES', {dateStyle:'medium', timeZone:'Europe/Madrid'});
const esc = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const href = p => '/blog/' + p.slug + '/';
const icon = name => `<i data-lucide="${name}"></i>`;
const text = s => typeof s === 'string' && s.trim().length > 0;
const media = file => /^\/assets\/(blog|inicio)\/[a-z0-9-]+\.(webp|jpg|mp4)$/.test(file) && existsSync('public' + file);

export function readPosts() {
    const titles = new Set();
    const covers = new Map();
    return readdirSync('editorial/posts').filter(name => name.endsWith('.json')).map(name => {
        const slug = name.slice(0, -5);
        const p = JSON.parse(readFileSync('editorial/posts/' + name, 'utf8'));
        const v = p.video;
        if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) || !topics.includes(p.category) ||
            !Object.hasOwn(services, p.service) || ![p.title, p.summary, p.alt].every(text) ||
            !media(p.image) || p.image.endsWith('.mp4') || !Number.isFinite(Date.parse(p.date)) ||
            !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(Z|[+-]\d\d:\d\d)$/.test(p.date) ||
            titles.has(p.title.toLowerCase()) ||
            !Array.isArray(p.sections) || p.sections.length < 2 ||
            !p.sections.every(s => Array.isArray(s) && s.length >= 2 && s.every(text)) ||
            !Array.isArray(p.sources) || (!p.sources.length && p.category !== 'Audiovisual') ||
            !p.sources.every(([label,url]) => text(label) && new URL(url).protocol === 'https:') ||
            (v && !(media(v.url) && v.url.endsWith('.mp4') && media(v.poster) && !v.poster.endsWith('.mp4') && text(v.transcript) && Number.isInteger(v.duration) && v.duration > 0))) {
            throw Error('Artículo incompleto o duplicado: ' + name);
        }
        // A video poster is also a cover in the archive and on the homepage.
        for (const file of [p.image, v?.poster].filter(Boolean)) {
            const hash = createHash('sha256').update(readFileSync('public' + file)).digest('hex');
            const previous = covers.get(hash);
            if (previous && previous !== name) throw Error(`Portada repetida en ${previous} y ${name}: ${file}`);
            covers.set(hash, name);
        }
        titles.add(p.title.toLowerCase());
        return {...p, slug};
    }).sort((a,b) => Date.parse(b.date) - Date.parse(a.date));
}

function meta(p) {
    return `<div class="byline"><b>${p.category}</b><time datetime="${p.date}">${dateFormat.format(new Date(p.date))}</time>
        ${p.video ? `<span>Vídeo · ${p.video.duration} s</span>` : ''}</div>`;
}

function card(p, featured = false) {
    return `<article data-category="${p.category}"${featured ? ' hidden' : ''}>
        <a href="${href(p)}"><div class="story-image${p.video ? ' portrait' : ''}"><img src="${p.video?.poster || p.image}" alt="${p.video ? '' : esc(p.alt)}" loading="lazy"></div>
        ${meta(p)}<h3>${esc(p.title)}</h3><p>${esc(p.summary)}</p></a>
    </article>`;
}

function collection(title, posts) {
    return `<section class="wrap journal collection">
        <div class="journal-row"><h2>${title}</h2><a href="/blog/">Ver blog ${icon('arrow-up-right')}</a></div>
        <div class="stories">${posts.map(p => card(p)).join('')}</div>
    </section>`;
}

function cover(posts) {
    const featured = posts.slice(0,3);
    return `<section class="spotlight" aria-label="Artículos destacados">
        ${featured.map((p,i)=>`<article ${i ? 'hidden' : ''}>
            <img class="cover-photo" src="${p.image}" alt="${esc(p.alt)}" ${i ? 'loading="lazy"' : 'fetchpriority="high"'}>
            <div class="wrap">
                ${meta(p)}
                <h2>${esc(p.title)}</h2>
                <a class="pill" href="${href(p)}">Leer artículo ${icon('arrow-up-right')}</a>
                ${p.video ? `<a class="watch" href="${href(p)}#video">${icon('play')} Ver vídeo</a>` : ''}
            </div>
        </article>`).join('')}
        <div class="cover-controls wrap" hidden>
            <button type="button" aria-label="Artículo anterior" title="Anterior">${icon('arrow-left')}</button>
            <span aria-live="polite" aria-atomic="true">1 / ${featured.length}</span>
            <button type="button" aria-label="Artículo siguiente" title="Siguiente">${icon('arrow-right')}</button>
        </div>
    </section>`;
}

function archive(posts, page, total) {
    const path = i => i === 1 ? '/blog/' : '/blog/pagina/' + i + '/';
    return `<main class="journal">
        ${page === 1 ? cover(posts) : ''}
        <section class="wrap archive">
            <div class="journal-row">
                <h1>Actualidad <em>IA</em></h1>
                <label class="find" hidden>${icon('search')}<input type="search" placeholder="Buscar artículos" aria-label="Buscar artículos"></label>
            </div>
            <div class="topics" hidden>${['Todo', ...topics, 'Vídeos'].map((topic,i)=>
                `<button type="button" aria-pressed="${!i}">${topic}</button>`).join('')}
            </div>
            <p class="search-status" role="status"></p>
            <div class="stories" id="results">${posts.map((p,i) => card(p, page === 1 && i === 0)).join('')}</div>
            <nav class="archive-pages" aria-label="Páginas del blog">
                ${page > 1 ? `<a href="${path(page-1)}" rel="prev">Anteriores</a>` : ''}
                ${page < total ? `<a href="${path(page+1)}" rel="next">Más artículos ${icon('arrow-right')}</a>` : ''}
            </nav>
        </section>
    </main>`;
}

function story(p, posts) {
    const v = p.video;
    const related = posts.filter(item=>item !== p).sort((a,b) => Number(b.category === p.category) - Number(a.category === p.category)).slice(0,3);
    return `<main class="journal">
        <article class="wrap story-page">
            <a class="back-blog" href="/blog/">${icon('arrow-left')} Actualidad IA</a>
            ${meta(p)}
            <h1>${esc(p.title)}</h1>
            <p class="intro">${esc(p.summary)}</p>
            <div class="story-layout">
            ${v ? `<div class="movie" id="video">
                <video src="${v.url}" controls playsinline preload="none" poster="${v.poster}" aria-label="${esc(p.title)}"></video>
                <details><summary>Transcripción del vídeo</summary><p>${esc(v.transcript)}</p></details>
            </div>` : `<img class="article-photo" src="${p.image}" alt="${esc(p.alt)}">`}
            <div class="prose">
                ${p.sections.map(([title,...pars])=>`<h2>${esc(title)}</h2>${pars.map(t=>`<p>${esc(t)}</p>`).join('')}`).join('')}
                ${p.sources.length ? `<h2>Fuentes</h2>${p.sources.map(([label,url])=>`<a class="source" href="${esc(url)}" rel="noopener noreferrer" target="_blank">${esc(label)} ${icon('arrow-up-right')}</a>`).join('')}` : ''}
                <p class="credit">KreateIA · Torre Pacheco, Murcia. Contenido elaborado con ayuda de IA.</p>
                <aside><h2>¿Lo aplicamos a tu negocio?</h2>
                <a href="${p.service}">${services[p.service]} ${icon('arrow-up-right')}</a>
                <a class="pill solid" href="/#contacto" data-open-assistant>Reserva tu cita</a></aside>
            </div></div>
        </article>
        ${collection('Sigue leyendo', related)}
    </main>`;
}

function documentHtml({url, title, summary, image, body, graph, article}) {
    return `<!doctype html>
<html lang="es" data-site="company">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(summary)}">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <link rel="canonical" href="${url}">
  <link rel="alternate" type="application/rss+xml" href="/blog/feed.xml" title="KreateIA Actualidad">
  <meta property="og:type" content="${article ? 'article' : 'website'}">
  <meta property="og:locale" content="es_ES">
  <meta property="og:site_name" content="KreateIA">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(summary)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${origin + image}">
  <meta name="twitter:card" content="summary_large_image">
  <script type="application/ld+json">${JSON.stringify({'@context':'https://schema.org','@graph':graph}).replaceAll('<','\\u003c')}</script>
  <link rel="icon" href="/assets/inicio/simbolo.webp">
  <link rel="stylesheet" href="/servicios/privacy.css">
  <link rel="stylesheet" href="/src/styles/company.css">
  <link rel="stylesheet" href="/src/styles/blog.css">
  <script src="/servicios/privacy.js" defer></script>
</head>
<body>
  <div id="company">
    <!-- company-header -->
    ${body}
    <!-- company-footer -->
  </div>
  <script type="module" src="/src/company.js"></script>
  <script type="module" src="/src/blog.js"></script>
</body>
</html>`;
}

export function buildMagazine() {
    const posts = readPosts();
    const pages = [];
    const site = origin + '/blog/';
    const publisher = {'@type':'Organization','@id':origin+'/#organization',name:'KreateIA',url:origin+'/'};
    const sitemap = [];
    // Vite processes these generated HTML entries with the same layout as the rest of the site.
    function emit(path, date, data) {
        const dir = path.slice(1);
        const file = dir + 'index.html';
        mkdirSync(dir, {recursive:true});
        const html = documentHtml({...data,url:origin+path});
        if (!existsSync(file) || readFileSync(file,'utf8') !== html) writeFileSync(file,html);
        pages.push(file);
        sitemap.push(`  <url><loc>${origin + path}</loc><lastmod>${date}</lastmod></url>`);
    }
    const size = 12;
    const total = Math.ceil(posts.length / size);
    for (let page=1; page<=total; page++) {
        const batch = posts.slice((page-1)*size, page*size);
        const path = page === 1 ? '/blog/' : '/blog/pagina/' + page + '/';
        const title = 'Blog de inteligencia artificial para empresas' + (page > 1 ? ' · Página '+page : '') + ' | KreateIA';
        emit(path, batch[0].date, {
            title, summary:'Noticias de inteligencia artificial, ciberseguridad, herramientas y guías prácticas para empresas. Artículos y vídeos de KreateIA.',
            image:batch[0].image, body:archive(batch,page,total),
            graph:[{'@type':'Blog',name:title,url:origin+path,publisher,inLanguage:'es-ES',
                blogPost:batch.map(p=>({'@type':'BlogPosting',headline:p.title,url:origin+href(p)}))}],
        });
    }
    for (const p of posts) {
        const url = origin + href(p);
        const article = {'@type':'BlogPosting',headline:p.title,url,mainEntityOfPage:url,
            datePublished:p.date,description:p.summary,image:origin+p.image,author:publisher,publisher,
            inLanguage:'es-ES',articleSection:p.category,citation:p.sources.map(s=>s[1])};
        if (p.video) article.video = {'@type':'VideoObject',name:p.title,description:p.summary,
            uploadDate:p.date,thumbnailUrl:origin+p.video.poster,contentUrl:origin+p.video.url,
            duration:'PT'+p.video.duration+'S',transcript:p.video.transcript};
        const crumbs = {'@type':'BreadcrumbList',itemListElement:[
            {'@type':'ListItem',position:1,name:'KreateIA',item:origin+'/'},
            {'@type':'ListItem',position:2,name:'Actualidad IA',item:site},
            {'@type':'ListItem',position:3,name:p.title,item:url},
        ]};
        emit(href(p),p.date,{...p, article:true,title:p.title+' | KreateIA',body:story(p,posts),graph:[article,crumbs]});
    }
    return {
        pages,
        home:collection('Actualidad IA',posts.slice(0,3)),
        feeds(dir) {
            writeFileSync(join(dir,'blog/archivo.json'), JSON.stringify(posts.map(p => card(p)).join('')));
            const base = readFileSync('public/sitemap.xml','utf8').replace(
                /(<loc>https:\/\/kreateia\.com\/<\/loc>\s*<lastmod>)([^<]+)/,
                (match, prefix, last) => Date.parse(posts[0].date) > Date.parse(last) ? prefix + posts[0].date : match
            );
            writeFileSync(join(dir,'sitemap.xml'),base.replace('</urlset>',sitemap.join('\n')+'\n</urlset>'));
            const items = posts.slice(0,30).map(p=>`<item><title>${esc(p.title)}</title><link>${origin + href(p)}</link>
                <guid>${origin + href(p)}</guid><pubDate>${new Date(p.date).toUTCString()}</pubDate>
                <description>${esc(p.summary)}</description></item>`).join('\n');
            writeFileSync(join(dir,'blog/feed.xml'),`<?xml version="1.0" encoding="UTF-8"?>
                <rss version="2.0"><channel><title>KreateIA Actualidad</title><link>${site}</link>
                <description>IA para empresas</description><language>es-ES</language>${items}</channel></rss>`);
        },
    };
}
