import { visibleExportClip } from './exporter-v1.mjs';

export function nextPreviewClip(clips, tracks, time) {
    const current = visibleExportClip(clips, tracks, time);
    const cuts = [...new Set(clips.flatMap(c => [Number(c.timelineStart) || 0, (Number(c.timelineStart) || 0) + Number(c.end) - Number(c.start || 0)]))].filter(t => t > time + .001).sort((a,b) => a-b);
    for (const cut of cuts) {
        const clip = visibleExportClip(clips, tracks, cut + .00001);
        if (clip && clip.id !== current?.id) return { clip, time: cut };
    }
    return null;
}

export function createPreviewPlayer({host, initialVideo, image, empty, onVideoChange}) {
    const entries = new Map();
    let displayed = initialVideo, lastShow = null;
    function entryFor(clip, asset, target) {
        let entry = entries.get(clip.id);
        if (entry && entry.url !== asset.url) { release(entry); entries.delete(clip.id); entry = null; }
        if (!entry) {
            const video = document.createElement('video');
            video.preload = 'auto'; video.playsInline = true; video.muted = true;
            video.dataset.previewClip = clip.id;
            video.style.cssText = 'display:none;position:absolute;inset:0;width:100%;height:100%;object-fit:contain';
            entry = {video, url:asset.url, target}; entries.set(clip.id, entry);
            video.addEventListener('loadedmetadata', () => align(entry));
            for (const event of ['loadeddata','seeked']) video.addEventListener(event, () => { if (lastShow && !lastShow[3]) player.show(...lastShow); });
            host.appendChild(video); video.src = asset.url; video.load();
        }
        entry.target = target; align(entry);
        return entry;
    }
    function align(entry) {
        const v = entry.video;
        if (v.readyState >= 1 && !v.seeking && Math.abs(v.currentTime - entry.target) > (v.paused ? .08 : .3)) v.currentTime = Math.max(0, Math.min(entry.target, v.duration - .001));
    }
    function release(entry) { entry.video.pause(); entry.video.removeAttribute('src'); entry.video.load(); entry.video.remove(); }
    function retain(ids) {
        for (const [id, entry] of entries) if (!ids.has(id) && entry.video !== displayed) { release(entry); entries.delete(id); }
    }
    const player = {
        show(clip, asset, target, autoplay, next) {
            lastShow = [clip,asset,target,autoplay,next];
            const wanted = new Set([clip?.id]);
            if (next?.asset?.type === 'video') {
                // Do not seek the outgoing visible frame while an overlay is loading.
                if (entries.get(next.clip.id)?.video !== displayed) entryFor(next.clip, next.asset, Number(next.clip.start || 0) + next.time - Number(next.clip.timelineStart || 0));
                wanted.add(next.clip.id);
            }
            if (!clip || !asset) {
                displayed.pause(); displayed.style.display = 'none'; image.style.display = 'none'; empty.style.display = 'flex'; retain(wanted); return true;
            }
            if (asset.type === 'image') {
                displayed.pause(); displayed.style.display = 'none';
                if (image.getAttribute('src') !== asset.url) image.src = asset.url;
                image.style.display = 'block'; empty.style.display = 'none'; retain(wanted); return true;
            }
            const entry = entryFor(clip, asset, target), v = entry.video;
            if (v.error) { displayed.pause(); retain(wanted); return true; }
            // Keep the outgoing decoded frame until the incoming frame is ready.
            if (v.readyState < 2 || v.seeking) { displayed.pause(); retain(wanted); return false; }
            if (displayed !== v) {
                displayed.pause(); displayed.style.display = 'none'; displayed.removeAttribute('id');
                v.id = 'preview-video'; displayed = v; onVideoChange(v);
            }
            image.style.display = 'none'; empty.style.display = 'none'; v.style.display = 'block'; v.muted = true;
            if (autoplay && v.paused) v.play().catch(() => {});
            retain(wanted); return true;
        },
        pause() { entries.forEach(entry => entry.video.pause()); displayed.pause(); },
        reset() {
            lastShow = null;
            entries.forEach(release); entries.clear(); initialVideo.id = 'preview-video';
            initialVideo.style.display = 'none'; displayed = initialVideo; onVideoChange(initialVideo);
            image.style.display = 'none'; empty.style.display = 'flex';
        },
    };
    return player;
}
