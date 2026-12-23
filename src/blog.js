const results = document.querySelector('#results');
if (results) {
    const find = document.querySelector('.find');
    const input = find.querySelector('input');
    const topics = document.querySelector('.topics');
    const status = document.querySelector('.search-status');
    const pagination = document.querySelector('.archive-pages');
    const buttons = [...topics.querySelectorAll('button')];
    const original = [...results.children];
    const spotlight = document.querySelector('.spotlight');
    let position = 0;
    if (spotlight) {
        const slides = [...spotlight.querySelectorAll('article')];
        const controls = spotlight.querySelector('.cover-controls');
        controls.hidden = slides.length < 2;
        controls.querySelectorAll('button').forEach((button, index) => {
            button.onclick = () => {
                slides[position].hidden = true;
                original[position].hidden = false;
                position = (position + (index ? 1 : -1) + slides.length) % slides.length;
                slides[position].hidden = false;
                original[position].hidden = true;
                controls.querySelector('span').textContent = (position + 1) + ' / ' + slides.length;
            };
        });
    }
    let all;
    let active = 0;
    let revision = 0;
    const normalize = value => value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

    // Search older archive pages only on demand; ordinary reading needs no additional requests.
    async function getArchive() {
        if (!pagination.childElementCount) return original;
        const response = await fetch('/blog/archivo.json');
        if (!response.ok) throw Error();
        const template = document.createElement('template');
        template.innerHTML = await response.json();
        const cards = [...template.content.querySelectorAll('article[data-category]')];
        if (!cards.length) throw Error();
        return cards;
    }

    async function search() {
        const id = ++revision;
        const words = normalize(input.value.trim()).split(/\s+/);
        const filtering = active !== 0 || words[0] !== '';
        const toggleCover = spotlight && spotlight.hidden !== filtering;
        if (toggleCover) {
            spotlight.hidden = filtering;
            original[position].hidden = !filtering;
            if (filtering) window.scrollTo({top: 0, behavior: 'instant'});
        }
        pagination.hidden = filtering;
        status.textContent = '';
        if (!filtering) {
            results.replaceChildren(...original);
            if (toggleCover) results.closest('.archive').scrollIntoView({block: 'start', behavior: 'instant'});
            return;
        }
        try {
            status.textContent = 'Buscando…';
            all ??= getArchive();
            const cards = await all;
            if (id !== revision) return;
            const topic = buttons[active].textContent;
            const matches = cards.filter(card => {
                const fits = !active || (topic === 'Vídeos' ? card.querySelector('.byline span') : card.dataset.category === topic);
                return fits && words.every(word => normalize(card.textContent).includes(word));
            });
            results.replaceChildren(...matches);
            status.textContent = matches.length ? matches.length + (matches.length === 1 ? ' artículo' : ' artículos') : 'No hay resultados. Prueba otro término o categoría.';
        } catch {
            all = null;
            if (id !== revision) return;
            results.replaceChildren(...original);
            pagination.hidden = false;
            status.textContent = 'No se pudo consultar el archivo. Se muestra la página actual.';
        }
    }
    find.hidden = topics.hidden = false;
    input.addEventListener('input', search);
    buttons.forEach((button,i) => {
        button.onclick = () => {
            active = i;
            buttons.forEach(b => b.setAttribute('aria-pressed', String(b === button)));
            search();
        };
    });
}

const video = document.querySelector('#video video');
if (video && location.hash === '#video') video.focus({preventScroll:true});
