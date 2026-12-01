import {fetchExportMedia,exportDecoderSlots} from './export-media-v1.mjs';
const startOf = clip => Math.max(0, Number(clip.timelineStart) || 0);
const lengthOf = clip => Math.max(0, Number(clip.end) - Number(clip.start || 0));
const activeAt = (clip, time) => time >= startOf(clip) && time < startOf(clip) + lengthOf(clip);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const cancelled = signal => { if (signal?.aborted) throw new DOMException('Exportación cancelada.', 'AbortError'); };

export function visibleExportClip(clips, tracks, time) {
    for (const track of tracks) {
        const clip = clips.filter(item => (item.trackId || 'track-1') === track.id && activeAt(item, time))
            .sort((a, b) => startOf(b) - startOf(a))[0];
        if (clip) return clip;
    }
    return null;
}

export function exportGain(clip, time) {
    if (clip.muted || !activeAt(clip, time)) return 0;
    const duration = lengthOf(clip), elapsed = time - startOf(clip);
    const fadeIn = clamp(Number(clip.fadeIn) || 0, 0, duration);
    const fadeOut = clamp(Number(clip.fadeOut) || 0, 0, duration);
    const volume = Number.isFinite(Number(clip.volume)) ? clamp(Number(clip.volume), 0, 1) : 1;
    return volume * Math.min(1, fadeIn ? elapsed / fadeIn : 1, fadeOut ? (duration - elapsed) / fadeOut : 1);
}

function waitFor(element, events, ready, signal, label, timeout = 20000) {
    cancelled(signal);
    if (ready()) return Promise.resolve();
    return new Promise((resolve, reject) => {
        const clean = () => { clearTimeout(timer); events.forEach(event => element.removeEventListener(event, check)); element.removeEventListener('error', fail); signal?.removeEventListener('abort', abort); };
        const finish = error => { clean(); error ? reject(error) : resolve(); };
        const check = () => { if (ready()) finish(); };
        const fail = () => finish(new Error(element.error?.code===3||element.error?.code===4 ? `El navegador no puede decodificar ${label} (código ${element.error.code}). ${element.error.message||'Formato o códec no compatible.'}` : `No se puede leer ${label} (código ${element.error?.code||'desconocido'}).`));
        const abort = () => finish(new DOMException('Exportación cancelada.', 'AbortError'));
        const timer = setTimeout(() => finish(new Error(`Se agotó el tiempo de carga de ${label}. Vuelve a intentarlo.`)), timeout);
        events.forEach(event => element.addEventListener(event, check));
        element.addEventListener('error', fail); signal?.addEventListener('abort', abort);
        if (element.error) fail(); else check();
    });
}

async function seek(media, target, signal, label) {
    if (Math.abs(media.currentTime - target) < .01) {
        await waitFor(media, ['loadeddata', 'canplay'], () => media.readyState >= 2, signal, label);
        return;
    }
    media.currentTime = target;
    await waitFor(media, ['seeked', 'canplay', 'loadeddata'], () => !media.seeking && media.readyState >= 2 && Math.abs(media.currentTime - target) < .1, signal, label);
}

export async function renderTimelineExport({ canvas, clips, audioTracks, tracks, assets, resolution = 720, fps = 30, ratio = '16:9', signal, onProgress = () => {} }) {
    if (!canvas.captureStream || typeof MediaRecorder === 'undefined') throw new Error('Este navegador no permite exportar vídeo. Usa una versión actual de Chrome, Edge o Safari.');
    if (!clips.length) throw new Error('Añade al menos un clip de vídeo o imagen.');
    const allClips = [...clips, ...audioTracks];
    const total = Math.max(0, ...allClips.map(clip => startOf(clip) + lengthOf(clip)));
    if (!Number.isFinite(total) || total <= 0) throw new Error('La duración del proyecto no es válida.');
    const ctx = canvas.getContext('2d');
    const dimensions = ratio === '9:16' ? [resolution, resolution * 16 / 9] : ratio === '1:1' ? [resolution, resolution] : [resolution * 16 / 9, resolution];
    [canvas.width, canvas.height] = dimensions.map(value => Math.round(value / 2) * 2);
    const mediaByClip = new Map(), sources = [], chunks = [], localUrls = new Map(), decoders = new Map();
    const slots = exportDecoderSlots(allClips, assets);
    const mediaHost = document.createElement('div');
    mediaHost.style.cssText = 'position:fixed;left:-10000px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
    mediaHost.setAttribute('aria-hidden', 'true'); document.body.appendChild(mediaHost);
    let audioContext, destination, stream, recorder, recordingError;
    const pauseMedia = () => mediaByClip.forEach(item => item.media?.pause());
    try {
        onProgress(0, 'Preparando archivos...');
        if (allClips.some(clip => !clip.muted && assets.find(asset => asset.id === clip.assetId)?.type !== 'image')) {
            const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
            if (!Audio) throw new Error('Este navegador no permite mezclar el audio del proyecto.');
            audioContext = new Audio();
            await Promise.race([audioContext.resume(), new Promise((_, reject) => setTimeout(() => reject(new Error('No se pudo activar el audio. Vuelve a pulsar Exportar y comprueba los permisos de sonido del navegador.')), 10000))]);
            destination = audioContext.createMediaStreamDestination();
        }
        for (const clip of allClips) {
            cancelled(signal);
            const asset = assets.find(item => item.id === clip.assetId);
            if (!asset?.url) throw new Error(`Falta el archivo de ${clip.name || 'un clip'}.`);
            const label = asset.name || clip.name || 'el archivo';
            if (!localUrls.has(asset.id)) {
                onProgress(0, `Descargando ${label}...`);
                const blob = await fetchExportMedia({...asset,name:label},signal);
                localUrls.set(asset.id,URL.createObjectURL(blob));
            }
            const localUrl=localUrls.get(asset.id);
            onProgress(0, `Abriendo ${label}...`);
            if (asset.type === 'image') {
                const image = new Image(); image.crossOrigin = 'anonymous';
                mediaByClip.set(clip.id, { image }); image.src = localUrl;
                await waitFor(image, ['load'], () => image.complete && image.naturalWidth > 0, signal, label);
            } else {
                const existing = decoders.get(slots.get(clip.id));
                if (existing) {
                    if (Number(clip.start||0)>=existing.media.duration) throw new Error(`El recorte de ${label} está fuera de su duración.`);
                    mediaByClip.set(clip.id,{...existing,clip}); continue;
                }
                const media = document.createElement(asset.type === 'audio' || clip.kind === 'audio' ? 'audio' : 'video');
                const item = { media, label, clip }; mediaByClip.set(clip.id, item);
                media.crossOrigin = 'anonymous'; media.preload = 'auto'; media.playsInline = true; media.volume = 1;
                mediaHost.appendChild(media);
                media.src = localUrl; media.load();
                await waitFor(media, ['loadedmetadata'], () => media.readyState >= 1, signal, label);
                if (!Number.isFinite(media.duration) || Number(clip.start || 0) >= media.duration) throw new Error(`El recorte de ${label} está fuera de su duración.`);
                await seek(media, Number(clip.start) || 0, signal, label);
                if (audioContext) {
                    const source = audioContext.createMediaElementSource(media), gain = audioContext.createGain();
                    gain.gain.value = 0; source.connect(gain).connect(destination);
                    item.gain = gain; sources.push(source, gain);
                } else media.muted = true;
                decoders.set(slots.get(clip.id),item);
            }
        }
        const paint = time => {
            ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height);
            const clip = visibleExportClip(clips, tracks, time), item = clip && mediaByClip.get(clip.id);
            const image = item?.image || item?.media;
            if (!image) return;
            const width = image.videoWidth || image.naturalWidth, height = image.videoHeight || image.naturalHeight;
            if (!width || !height) throw new Error(`No se puede dibujar ${clip.name || 'el vídeo'}.`);
            const scale = Math.min(canvas.width / width, canvas.height / height);
            ctx.drawImage(image, (canvas.width - width * scale) / 2, (canvas.height - height * scale) / 2, width * scale, height * scale);
        };
        paint(0);
        // Check CORS before starting a recording, rather than returning an empty file.
        try { ctx.getImageData(0, 0, 1, 1); } catch { throw new Error('Un archivo externo bloquea la exportación. Descárgalo e impórtalo de nuevo en el proyecto.'); }
        stream = canvas.captureStream(fps);
        destination?.stream.getAudioTracks().forEach(track => stream.addTrack(track));
        const mime = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'].find(type => MediaRecorder.isTypeSupported(type));
        if (!mime) throw new Error('El navegador no dispone de un formato de exportación compatible.');
        recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: resolution >= 1080 ? 8000000 : 5000000 });
        recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
        recorder.onerror = event => { recordingError = event.error || new Error('El navegador no pudo grabar el vídeo.'); };
        const stopped = new Promise(resolve => recorder.onstop = resolve);
        recorder.start(250);
        let time = 0, previousActive = '', previousTick = performance.now();
        while (time < total) {
            cancelled(signal);
            if (recordingError) throw recordingError;
            const active = allClips.filter(clip => activeAt(clip, time) && mediaByClip.get(clip.id)?.media);
            const activeKey = active.map(clip => clip.id).join('|');
            if (activeKey !== previousActive) {
                recorder.pause(); pauseMedia();
                for (const clip of active) {
                    const item = mediaByClip.get(clip.id);
                    const target = Math.min((Number(clip.start) || 0) + time - startOf(clip), Math.max(0, item.media.duration - .001));
                    await seek(item.media, target, signal, item.label);
                    if (item.gain) item.gain.gain.value = exportGain(clip, time);
                }
                await Promise.all(active.map(clip => mediaByClip.get(clip.id).media.play()));
                recorder.resume(); previousTick = performance.now(); previousActive = activeKey;
            }
            decoders.forEach(item => { if (item.gain) item.gain.gain.value = 0; });
            active.forEach(clip => { const item=mediaByClip.get(clip.id); if(item.gain)item.gain.gain.value=exportGain(clip,time); });
            paint(time);
            onProgress(time / total, 'Exportando montaje...');
            await new Promise(resolve => setTimeout(resolve, 1000 / fps));
            const now = performance.now(); time += (now - previousTick) / 1000; previousTick = now;
        }
        pauseMedia(); recorder.stop();
        await Promise.race([stopped, new Promise((_, reject) => setTimeout(() => reject(new Error('El navegador no pudo finalizar el archivo.')), 10000))]);
        cancelled(signal);
        if (recordingError) throw recordingError;
        const blob = new Blob(chunks, { type: recorder.mimeType || mime });
        if (!blob.size) throw new Error('La exportación no ha generado datos. Vuelve a intentarlo.');
        onProgress(1, 'Exportación completada');
        return { blob, extension: blob.type.includes('mp4') ? 'mp4' : 'webm' };
    } finally {
        pauseMedia();
        if (recorder && recorder.state !== 'inactive') recorder.stop();
        stream?.getTracks().forEach(track => track.stop());
        sources.forEach(source => source.disconnect());
        if (audioContext && audioContext.state !== 'closed') await audioContext.close();
        new Set([...mediaByClip.values()].map(item=>item.media).filter(Boolean)).forEach(media=>{media.removeAttribute('src');media.load()});
        mediaHost.remove();
        localUrls.forEach(url=>URL.revokeObjectURL(url));
    }
}
