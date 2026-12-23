import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildMagazine, readPosts } from '../editorial/magazine.mjs';

const read = path => readFileSync(path, 'utf8');
const posts = readPosts();
const blog = buildMagazine();

test('blog: la portada destacada no se repite en el listado visible', () => {
    const html = read('blog/index.html');
    const visible = [...html.matchAll(/<article([^>]*)>\s*<a href="([^"]+)"><div class="story-image/g)]
        .filter(([,attrs]) => !attrs.includes('hidden'))
        .map(([, ,url]) => url);
    assert.deepEqual(visible, posts.slice(1,12).map(p => '/blog/' + p.slug + '/'));
    assert.ok(html.includes('class="pill" href="/blog/' + posts[0].slug + '/"'));
    assert.ok(!blog.home.includes(' hidden'));
});

test('blog: artículos estáticos y metadatos coinciden con el contenido', () => {
    assert.ok(posts.length > 0);
    const urls = new Set();
    for (const file of blog.pages) {
        const html = read(file);
        const url = 'https://kreateia.com/' + file.replace(/index\.html$/, '');
        assert.ok(!urls.has(url));
        urls.add(url);
        assert.ok(html.includes('<link rel="canonical" href="' + url + '">'));
        assert.equal(html.match(/<h1>/g)?.length, 1);
        const graph = JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1])['@graph'];
        assert.equal(graph[0].url, url);
        if (graph[0]['@type'] === 'Blog') continue;
        const post = posts.find(p => file === 'blog/' + p.slug + '/index.html');
        assert.equal(graph[0]['@type'], 'BlogPosting');
        assert.equal(graph[0].headline, post.title);
        assert.equal(graph[0].datePublished, post.date);
        assert.equal(graph[0].image, 'https://kreateia.com' + post.image);
        assert.equal(html.includes('<video '), Boolean(post.video));
        assert.doesNotMatch(html, /<video[^>]*autoplay/);
        if (post.video) {
            assert.equal(graph[0].video.contentUrl, 'https://kreateia.com' + post.video.url);
            assert.ok(html.includes('preload="none"'));
        }
    }
    for (const post of posts) assert.ok(urls.has('https://kreateia.com/blog/' + post.slug + '/'));
});

test('blog: sitemap, RSS, índice de búsqueda y portada actualizados', t => {
    const dir = mkdtempSync(join(tmpdir(), 'kreateia-blog-'));
    t.after(() => rmSync(dir, {recursive:true, force:true}));
    mkdirSync(join(dir,'blog'));
    blog.feeds(dir);
    const sitemap = read(join(dir, 'sitemap.xml'));
    const feed = read(join(dir,'blog/feed.xml'));
    const archive = JSON.parse(read(join(dir,'blog/archivo.json')));
    assert.ok(!archive.includes(' hidden'));
    for (const entry of read('public/sitemap.xml').matchAll(/<loc>[^<]+<\/loc>/g)) {
        assert.ok(sitemap.includes(entry[0]));
    }
    assert.ok(sitemap.includes('<loc>https://kreateia.com/blog/</loc>'));
    posts.forEach((post, index) => {
        const path = '/blog/' + post.slug + '/';
        assert.equal(sitemap.split('<loc>https://kreateia.com' + path + '</loc>').length, 2);
        assert.ok(archive.includes('href="' + path + '"'));
        assert.equal(feed.includes('<guid>https://kreateia.com' + path + '</guid>'), index < 30);
        assert.equal(blog.home.includes('href="' + path + '"'), index < 3);
    });
});
