import { createIcons, ArrowLeft, ArrowRight, ArrowDown, Gamepad2, Search, CalendarDays, ArrowUpRight, Mail, Menu, MessageCircle, Play, Sparkles, Trophy, X } from 'lucide';

createIcons({
    icons: { ArrowLeft, ArrowRight, ArrowDown, Gamepad2, Search, CalendarDays, ArrowUpRight, Mail, Menu, MessageCircle, Play, Sparkles, Trophy, X },
    attrs: { 'aria-hidden': 'true' },
});

const menu = document.querySelector('.masthead .menu');
const nav = document.getElementById('company-nav');
const links = [...nav.querySelectorAll('a:not(.studio-link)')];

function setMenu(open) {
    menu.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('open', open);
}

menu.addEventListener('click', () => {
    setMenu(!nav.classList.contains('open'));
    if (nav.classList.contains('open')) links[0].focus({ preventScroll: true });
});
document.addEventListener('click', event => {
    if (!menu.contains(event.target)) setMenu(false);
});
document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && nav.classList.contains('open')) {
        setMenu(false);
        menu.focus();
    }
});
// Safari can blur a link with no relatedTarget before a tap becomes a click.
document.addEventListener('focusin', event => {
    if (nav.classList.contains('open') && !event.target.closest('.masthead')) setMenu(false);
});

function updateLocation() {
    const path = location.pathname.replace(/index\.html$/, '');
    const destinations = {
        '/agentes-ia/': '/servicios/',
        '/software-a-medida/': '/servicios/',
        '/integraciones-api/': '/servicios/',
        '/produccion-audiovisual/': '/servicios/',
        '/cursos-ia/murcia/': '/cursos/',
        '/cursos/videojuegos-ia/': '/cursos/',
    };
    const active = path === '/' && location.hash === '#quienes-somos'
        ? '/#quienes-somos'
        : path.startsWith('/blog/') ? '/blog/' : destinations[path] || path;
    links.forEach(link => {
        if (link.getAttribute('href') === active) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    });
    setMenu(false);
}
window.addEventListener('hashchange', updateLocation);
window.addEventListener('pageshow', updateLocation);
updateLocation();

document.querySelectorAll('.mobile-book, [data-open-assistant]').forEach(trigger => {
    trigger.addEventListener('click', event => {
        if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
        const launcher = document.querySelector('[data-kia-chat-launcher]');
        if (launcher?.getAttribute('aria-expanded') === 'false') launcher.click();
        // Keep the contact link as a fallback if the chat script failed to load.
        if (launcher?.getAttribute('aria-expanded') === 'true') event.preventDefault();
    });
});

// The standard links also work without JavaScript and in a new tab.
document.querySelectorAll('.film-preview').forEach(link => {
    link.addEventListener('click', event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
        event.preventDefault();
        const params = new URL(link.href).searchParams;
        const player = new URL('https://www.youtube-nocookie.com/embed/' + params.get('v'));
        player.search = 'autoplay=1&playsinline=1&rel=0';
        if (params.has('t')) player.searchParams.set('start', parseInt(params.get('t'), 10));
        const frame = document.createElement('iframe');
        frame.title = link.closest('article').querySelector('h2').textContent;
        frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
        frame.allowFullscreen = true;
        frame.referrerPolicy = 'strict-origin-when-cross-origin';
        frame.src = player.href;
        link.replaceWith(frame);
        frame.focus({ preventScroll: true });
    });
});

const reel = document.querySelector('.reel video');
if (reel) {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const compact = matchMedia('(max-width: 760px), (pointer: coarse)').matches || navigator.connection?.saveData;
    const source = compact ? '/assets/inicio/pacheco-movil.mp4' : '/assets/inicio/pacheco.mp4';
    let visible = reel.getBoundingClientRect().top < innerHeight && reel.getBoundingClientRect().bottom > 0;
    let motion = !reduced.matches && !navigator.connection?.saveData;
    let retryUrl;

    reel.defaultMuted = true;
    reel.muted = true;
    reel.playsInline = true;
    reel.poster = '/assets/inicio/molino.webp';

    function syncVideo() {
        reel.autoplay = motion && visible && !document.hidden;
        if (!reel.autoplay) {
            reel.pause();
            return;
        }
        if (!reel.src) reel.src = source;
        if (reel.paused) reel.play().catch(() => {
            // Some mobile browsers require a physical interaction before playback.
            if (reel.autoplay && reel.paused) {
                document.addEventListener('touchend', retryPlay, { passive: true });
                document.addEventListener('click', retryPlay);
            }
        });
    }

    function retryPlay() {
        if (reel.paused && visible) syncVideo();
    }
    reel.addEventListener('playing', () => {
        document.removeEventListener('touchend', retryPlay);
        document.removeEventListener('click', retryPlay);
    });
    reel.addEventListener('click', () => {
        if (reel.paused) {
            motion = true;
            syncVideo();
        }
    });
    // Safari can reject an MP4 served without byte ranges. A local blob supports seeking.
    reel.addEventListener('error', async () => {
        if (retryUrl) return;
        try {
            const response = await fetch('/assets/inicio/pacheco-movil.mp4');
            if (!response.ok || !response.headers.get('Content-Type')?.startsWith('video/mp4')) return;
            retryUrl = URL.createObjectURL(await response.blob());
            reel.src = retryUrl;
            syncVideo();
        } catch {
            // Keep the poster visible offline.
        }
    });
    window.addEventListener('pagehide', event => {
        if (!event.persisted && retryUrl) URL.revokeObjectURL(retryUrl);
    });
    window.addEventListener('pageshow', syncVideo);
    document.addEventListener('visibilitychange', syncVideo);
    reduced.addEventListener('change', () => {
        motion = !reduced.matches && !navigator.connection?.saveData;
        syncVideo();
    });
    syncVideo();
    new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        syncVideo();
    }).observe(reel);
}

document.querySelectorAll('#company [data-track]').forEach(link => {
    link.addEventListener('click', () => window.gtag?.('event', link.dataset.track, {
        page_location: location.href,
        transport_type: 'beacon',
    }));
});
