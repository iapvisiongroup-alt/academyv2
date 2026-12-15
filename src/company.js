import { createIcons, ArrowDown, Pause, ArrowUpRight, Mail, Menu, MessageCircle, Play, Sparkles, Trophy, X } from 'lucide';

createIcons({
    icons: { ArrowDown, Pause, ArrowUpRight, Mail, Menu, MessageCircle, Play, Sparkles, Trophy, X },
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
document.querySelector('.masthead').addEventListener('focusout', event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setMenu(false);
});

function updateLocation() {
    const path = location.pathname.replace(/index\.html$/, '');
    const destinations = {
        '/integraciones-api/': '/servicios/',
        '/cursos-ia/murcia/': '/cursos/',
    };
    const active = path === '/' && location.hash === '#quienes-somos'
        ? '/#quienes-somos'
        : destinations[path] || path;
    links.forEach(link => {
        if (link.getAttribute('href') === active) link.setAttribute('aria-current', 'page');
        else link.removeAttribute('aria-current');
    });
    setMenu(false);
}
window.addEventListener('hashchange', updateLocation);
window.addEventListener('pageshow', updateLocation);
updateLocation();

const reel = document.querySelector('.reel video');
if (reel) {
    const control = reel.nextElementSibling;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let wanted = !reduced.matches && !navigator.connection?.saveData;
    let visible = false;

    function syncVideo() {
        if (wanted && visible && !document.hidden) {
            reel.play().catch(() => { if (reel.paused) updateControl(); });
        } else {
            reel.pause();
        }
    }

    function updateControl() {
        control.classList.toggle('playing', !reel.paused);
        control.setAttribute('aria-label', reel.paused ? 'Reproducir vídeo' : 'Pausar vídeo');
    }

    reel.addEventListener('play', updateControl);
    reel.addEventListener('pause', updateControl);
    reel.addEventListener('error', () => {
        reel.hidden = true;
        control.hidden = true;
    });
    reel.muted = true;
    reel.poster = '/assets/inicio/molino.webp';
    reel.src = '/assets/inicio/pacheco.mp4';
    control.hidden = false;
    control.addEventListener('click', () => {
        wanted = reel.paused;
        syncVideo();
    });
    document.addEventListener('visibilitychange', syncVideo);
    reduced.addEventListener('change', () => {
        wanted = !reduced.matches;
        syncVideo();
    });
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
