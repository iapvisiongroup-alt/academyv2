export function editorMediaUrl(value, origin = globalThis.location?.origin) {
    if (!origin || !value) return value;
    const url = new URL(value, origin);
    const internal = /^\/api\/kreateedit\/file\/[^/]+\/[a-f0-9-]{36}$/i.test(url.pathname);
    const ownedHost = /(^|\.)(academyv2|academyv2-6ed)\.pages\.dev$/i.test(url.hostname) || ['kreateia.com','www.kreateia.com'].includes(url.hostname);
    return internal && (ownedHost || url.origin === origin) ? new URL(url.pathname + url.search, origin).href : value;
}

export async function fetchExportMedia(asset, signal) {
    let lastError;
    for (let attempt = 0; attempt < 2; attempt++) {
        const controller = new AbortController();
        const abort = () => controller.abort(signal.reason);
        signal?.addEventListener('abort', abort, {once:true});
        const timeout = setTimeout(() => controller.abort(), 60000);
        try {
            if (signal?.aborted) throw new DOMException('Exportación cancelada.', 'AbortError');
            const response = await fetch(editorMediaUrl(asset.url), {signal:controller.signal, cache:'no-store', credentials:'same-origin'});
            if (!response.ok) throw new Error(`No se puede descargar ${asset.name}: HTTP ${response.status}.`);
            const range=response.headers.get('Content-Range')?.match(/^bytes\s+0-(\d+)\/(\d+)$/i);
            if (response.status === 206 && (!range || Number(range[1])+1!==Number(range[2]))) throw new Error(`La descarga de ${asset.name} llegó incompleta.`);
            const blob = await response.blob();
            if (response.status===206 && blob.size!==Number(range[2])) throw new Error(`La descarga de ${asset.name} llegó incompleta.`);
            if (!blob.size) throw new Error(`${asset.name} está vacío.`);
            const prefix = new TextDecoder().decode(await blob.slice(0,128).arrayBuffer()).trimStart();
            if (/^(<!doctype|<html|<\?xml|<Error|\{\s*"error")/i.test(prefix)) throw new Error(`El servidor devolvió un error en lugar de ${asset.name}.`);
            return blob;
        } catch (error) {
            if (signal?.aborted) throw new DOMException('Exportación cancelada.', 'AbortError');
            lastError = error.name === 'AbortError' ? new Error(`Se agotó el tiempo de descarga de ${asset.name}.`) : error;
        } finally {
            clearTimeout(timeout); signal?.removeEventListener('abort', abort);
        }
    }
    throw lastError;
}

export function exportDecoderSlots(clips, assets) {
    const groups = new Map(), result = new Map();
    for (const clip of [...clips].sort((a,b) => (Number(a.timelineStart)||0)-(Number(b.timelineStart)||0))) {
        const asset = assets.find(a=>a.id===clip.assetId);
        if (!asset || asset.type==='image') continue;
        const key = `${asset.id}:${asset.type==='audio'||clip.kind==='audio'?'audio':'video'}`;
        const slots = groups.get(key)||[];
        const start = Number(clip.timelineStart)||0, end = start+Number(clip.end)-Number(clip.start||0);
        let slot = slots.find(s=>s.end<=start);
        if (!slot) { slot={id:`${key}:${slots.length}`,end}; slots.push(slot); }
        slot.end=end; groups.set(key,slots); result.set(clip.id,slot.id);
    }
    return result;
}
