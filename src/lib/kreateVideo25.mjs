// MuAPI Seedance 2.5, 480p. Prices verified 2026-12-01.
export const VIDEO25_ROUTES = {
    text: 'generate/video/v25-text',
    image: 'generate/video/v25-image',
    reference: 'generate/video/v25-reference',
    edit: 'generate/video/v25-edit',
};
export const VIDEO25_FLASH_ROUTES = {
    text: 'generate/video/v25-flash-text',
    image: 'generate/video/v25-flash-image',
    reference: 'generate/video/v25-flash-reference',
    edit: 'generate/video/v25-flash-edit',
};
// MuAPI Flash 480p: $0.114/s, verified 2026-12-01. Same 2x markup as standard.
// ECB reference via Frankfurter, 2026-11-30.
export const VIDEO25_FLASH_USD_EUR = 0.91794;
// Both variants use the same verified exchange rate.
// Use the cheapest credit package so bulk buyers still pay >= 2x provider cost,
// before payment fees and tax. Reprice when FX or package prices change.
export const VIDEO25_USD_EUR = VIDEO25_FLASH_USD_EUR;
export const VIDEO25_EUR_PER_CREDIT = 69.99 / 10000;

export function video25ReferenceLimits(variant = 'standard', editing = false) {
    const flash = variant === 'flash';
    return { image: flash ? 10 : 30, video: editing ? 1 : flash ? 5 : 10, audio: flash ? 5 : 10 };
}

export function video25EditCredits(sourceSeconds, variant = 'standard') {
    if (!['standard', 'flash'].includes(variant) || !Number.isFinite(sourceSeconds) || sourceSeconds < 4 || sourceSeconds > 30) {
        throw new Error('Para editar, sube un vídeo de entre 4 y 30 segundos.');
    }
    const rate = variant === 'flash' ? 0.114 : 0.17;
    return Math.ceil(rate * 0.65 * sourceSeconds * 2 * VIDEO25_USD_EUR * 2 / VIDEO25_EUR_PER_CREDIT - 1e-9);
}

export function video25Credits(duration, referenceSeconds = 0, hasVideo = false, variant = 'standard') {
    const flash = variant === 'flash';
    if (!['standard', 'flash'].includes(variant)) throw new Error('Variante de vídeo no válida.');
    if (!Number.isInteger(duration) || duration < (flash ? 4 : 5) || duration > 30) {
        throw new Error(`Selecciona una duración de ${flash ? 4 : 5} a 30 segundos.`);
    }
    if (!Number.isFinite(referenceSeconds) || referenceSeconds < 0 || (hasVideo && referenceSeconds <= 0)) {
        throw new Error('No se pudo verificar la duración de las referencias.');
    }
    const rate = flash ? 0.114 : 0.17;
    // Flash reference pricing is output-only; its edit endpoint is billed separately.
    const usd = hasVideo && !flash ? rate * 0.65 * (duration + referenceSeconds) : rate * duration;
    return Math.ceil(usd * (flash ? VIDEO25_FLASH_USD_EUR : VIDEO25_USD_EUR) * 2 / VIDEO25_EUR_PER_CREDIT - 1e-9);
}

export function normalizeVideo25(route, body) {
    const flash = Object.values(VIDEO25_FLASH_ROUTES).includes(route);
    const routes = flash ? VIDEO25_FLASH_ROUTES : VIDEO25_ROUTES;
    if (!Object.values(routes).includes(route)) return null;
    const editing = route === routes.edit;
    const duration = Number(body.duration ?? 5);
    if (!editing) video25Credits(duration, 0, false, flash ? 'flash' : 'standard');
    const prompt = String(body.prompt || '').trim();
    if (!prompt || prompt.length > 10000) throw new Error('Escribe un prompt de hasta 10.000 caracteres.');
    const list = (key, max) => {
        const value = body[key] ?? [];
        if (!Array.isArray(value) || value.length > max) throw new Error('Demasiadas referencias.');
        return value.map(url => {
            if (typeof url !== 'string' || !url.startsWith('https://')) throw new Error('Referencia no válida.');
            return url;
        });
    };
    const result = flash
        ? { prompt: prompt.replace(/@(image|video|audio)(\d+)\b/gi, (_, kind, index) => `@${kind[0].toUpperCase()}${kind.slice(1).toLowerCase()}${index}`), duration, resolution: '480p', generate_audio: true, seed: -1 }
        : { prompt, duration, resolution: '480p', high_bitrate: false, draft: false };
    if (editing) {
        const limits = video25ReferenceLimits(flash ? 'flash' : 'standard', true);
        const videos = list('videos_list', limits.video);
        if (videos.length !== 1) throw new Error('Añade un único vídeo original para editar.');
        result.images_list = list('images_list', limits.image);
        result.audios_list = list('audios_list', limits.audio);
        result.prompt = 'Edit the input video. ' + result.prompt;
        if (flash) {
            result.video_url = videos[0];
            delete result.duration;
            delete result.seed;
        } else {
            result.videos_list = videos;
            result.duration = -1;
            result.aspect_ratio = 'adaptive';
            result.omni_reference_task_type = 'edit';
        }
        return result;
    }
    const ratios = ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9', '9:21'];
    const ratio = body.aspect_ratio || '16:9';
    if (!ratios.includes(ratio) || (flash && ratio === '9:21')) throw new Error('Formato de vídeo no válido.');
    if (route === routes.image) {
        const images = list('images_list', 1);
        result.image_url = body.image_url || images[0];
        if (typeof result.image_url !== 'string' || !result.image_url.startsWith('https://')) throw new Error('Añade una imagen.');
    } else {
        result.aspect_ratio = ratio;
        if (route === routes.reference) {
            result.images_list = list('images_list', flash ? 10 : 30);
            result.videos_list = list('videos_list', flash ? 5 : 10);
            result.audios_list = list('audios_list', flash ? 5 : 10);
            if (!result.images_list.length && !result.videos_list.length && !result.audios_list.length) throw new Error('Añade una referencia.');
            if (!flash) result.omni_reference_task_type = 'reference';
        }
    }
    return result;
}

// Read the MP4/MOV movie header; the browser's claimed duration is never trusted.
export function mp4Duration(bytes) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const ascii = (p) => String.fromCharCode(...bytes.subarray(p, p + 4));
    function scan(start, end) {
        let longest = 0;
        for (let p = start; p + 8 <= end;) {
            let size = view.getUint32(p); let header = 8;
            const type = ascii(p + 4);
            if (size === 1) {
                if (p + 16 > end) return null;
                size = Number(view.getBigUint64(p + 8)); header = 16;
            }
            if (size === 0) size = end - p;
            if (!Number.isSafeInteger(size) || size < header || p + size > end) return null;
            if (['moov', 'trak', 'mdia'].includes(type)) {
                const found = scan(p + header, p + size);
                if (found) longest = Math.max(longest, found);
            }
            if (type === 'mvhd' || type === 'mdhd') {
                const b = p + header;
                const version = bytes[b];
                if (version > 1 || b + (version === 1 ? 32 : 20) > p + size) return null;
                const timescale = view.getUint32(b + (version === 1 ? 20 : 12));
                const duration = version === 1 ? Number(view.getBigUint64(b + 24)) : view.getUint32(b + 16);
                const seconds = duration / timescale;
                if (!Number.isFinite(seconds) || seconds <= 0 || seconds >= 86400) return null;
                longest = Math.max(longest, seconds);
            }
            p += size;
        }
        return longest || null;
    }
    return scan(0, bytes.byteLength);
}
