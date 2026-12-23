import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { readFileSync } from 'node:fs';
import { buildMagazine } from './editorial/magazine.mjs';

const magazine = buildMagazine();

const companyPages = [
    'servicios', 'agentes-ia', 'software-a-medida', 'cursos', 'integraciones-api', 'cursos-ia/murcia',
    'produccion-audiovisual', 'cursos/videojuegos-ia', 'aviso-legal', 'privacidad', 'cookies',
];

// Keep the public navigation in the delivered HTML, before JavaScript runs.
function companyLayout() {
    const partial = name => readFileSync(new URL(`./src/partials/company-${name}.html`, import.meta.url), 'utf8');
    return {
        name: 'kreateia-company-layout',
        transformIndexHtml: {
            order: 'pre',
            handler(html) {
                if (!html.includes('<!-- company-header -->')) return;
                const contact = html.includes('id="contacto"') ? '#contacto' : '/#contacto';
                return html
                    .replace('<!-- latest-blog -->', magazine.home)
                    .replace('<!-- company-header -->', partial('header').replaceAll('{{contact}}', contact))
                    .replace('<!-- company-footer -->', partial('footer'))
                    .replace('</head>', '<link rel="stylesheet" href="/servicios/chat.css?v=3"></head>')
                    .replace('</body>', partial('chat') + '</body>');
            },
        },
    };
}

export default defineConfig({
    base: '/',
    build: {
        rollupOptions: {
            input: ['index.html', ...companyPages.map(path => `${path}/index.html`), ...magazine.pages],
        },
    },
    plugins: [
        companyLayout(),
        {
            name: 'kreateia-blog-feeds',
            writeBundle({ dir }) { magazine.feeds(dir); },
        },
        tailwindcss(),
        {
            name: 'kreateia-stylesheet-compatibility',
            enforce: 'post',
            transformIndexHtml: {
                order: 'post',
                handler(html) {
                    return html.replace(
                        /<link rel="stylesheet" crossorigin href="([^"]+)">/g,
                        '<link rel="stylesheet" href="$1">'
                    );
                },
            },
        },
    ],
    server: {
        proxy: {
            '/api': {
                target: 'https://api.muapi.ai',
                changeOrigin: true,
                secure: false
            }
        }
    }
});
