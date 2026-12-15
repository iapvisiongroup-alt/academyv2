import { createIcons, ArrowLeft, ArrowRight, ArrowUpRight, Mail, Menu, MessageCircle, Play, Sparkles, Trophy, X } from 'lucide';

createIcons({
    icons: { ArrowLeft, ArrowRight, ArrowUpRight, Mail, Menu, MessageCircle, Play, Sparkles, Trophy, X },
    attrs: { 'aria-hidden': 'true' },
});

const menu = document.querySelector('.masthead .menu');
const nav = document.getElementById('company-nav');
const links = [...nav.querySelectorAll('a[href^="#"]')];
const sections = links.map(link => document.querySelector(link.hash));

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
    const active = sections.findLastIndex(section => section.getBoundingClientRect().top <= innerHeight * 0.35);
    links.forEach((link, index) => {
        if (index === active) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
    });
}
window.addEventListener('scroll', updateLocation, { passive: true });
updateLocation();

const slides = [...document.querySelectorAll('#inicio .slide')];
const tools = document.querySelector('.slider-tools');
let current = 0;
tools.querySelectorAll('button').forEach((button, index) => {
    button.addEventListener('click', () => {
        slides[current].hidden = true;
        current = (current + (index ? 1 : -1) + slides.length) % slides.length;
        slides[current].hidden = false;
        tools.querySelector('.number').textContent = String(current + 1).padStart(2, '0');
        tools.style.setProperty('--slide', current);
    });
});

document.querySelectorAll('#company [data-track]').forEach(link => {
    link.addEventListener('click', () => window.gtag?.('event', link.dataset.track, {
        page_location: location.href,
        transport_type: 'beacon',
    }));
});
