import { AuthModal } from './AuthModal.js';
import { video25Credits, video25EditCredits, video25ReferenceLimits } from '../lib/kreateVideo25.mjs';
import { generationHistoryRecord, recentVideoHistory } from '../lib/generationHistory.mjs';
import { createUploadPicker } from './UploadPicker.js';
import { createControlBtn, createDropdownSystem } from './dropdowns.js';
import { auth, db, APP_ID } from '../lib/firebase.js';
import {
    collection, addDoc, query, orderBy, limit, getDocs,
    serverTimestamp, doc, updateDoc, setDoc, onSnapshot
} from 'firebase/firestore';
// saveGenerationTask inline — sin imports dinámicos
async function saveGenerationTask({ type, endpoint, requestId, prompt, userId, settings }) {
    try {
        return addDoc(
            collection(db, 'artifacts', APP_ID, 'public', 'data', 'users', userId, 'generation_tasks'),
            {
                type,
                endpoint,
                request_id: requestId || null,
                prompt: (prompt || '').slice(0, 10000),
                settings: settings || {},
                status: 'running',
                result_url: null,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
            }
        );
    } catch(e) {
        console.warn('saveGenerationTask failed:', e.message);
        return null;
    }
}
import { onAuthStateChanged } from 'firebase/auth';

const V_MODELS = [
    { uiId: 'kreate-25', name: 'Kreate Video 2.5', desc: '480p · Texto, foto, vídeo y audio' },
    { uiId: 'kreate-25-flash', name: 'Kreate Video 2.5 Flash', desc: '480p · Menor coste · Texto y referencias' },
    { uiId: 'kreate-2',        name: 'KreateVideo 2',         desc: 'Texto, imagen y vídeo a vídeo' },
    { uiId: 'kreate-2-extend', name: 'KreateVideo 2 Extend',  desc: 'Alarga el último vídeo generado' },
    { uiId: 'veo-fast',        name: 'KreateVideo Fast',       desc: 'Generación ultrarrápida' },
    { uiId: 'veo-i2v',         name: 'KreateVideo Fast I2V',   desc: 'Imagen a vídeo rápido' },
    { uiId: 'kling-mc',        name: 'KreateMotion Control',   desc: 'Control avanzado de cámara' }
];
const isVideo25 = id => id === 'kreate-25' || id === 'kreate-25-flash';

const getApiId = (uiId, mode) => {
    if (uiId === 'kreate-25-flash') {
        if (mode === 'edit') return 'seedance-2.5-flash-video-edit';
        if (mode === 'omni') return 'seedance-2.5-flash-reference-to-video';
        if (mode === 'i2v') return 'seedance-2.5-flash-image-to-video';
        return 'seedance-2.5-flash-text-to-video';
    }
    if (uiId === 'kreate-25') {
        if (mode === 'edit') return 'seedance-2.5-video-edit';
        if (mode === 'omni') return 'seedance-2.5-omni-reference';
        if (mode === 'i2v') return 'seedance-2.5-image-to-video';
        return 'seedance-2.5-text-to-video';
    }
    if (uiId === 'kreate-2-extend') return 'sd-2-vip-extend';
    if (uiId === 'veo-fast')        return 'veo3.1-fast-text-to-video';
    if (uiId === 'veo-i2v')         return 'veo3.1-lite-image-to-video';
    if (uiId === 'kling-mc')        return 'kling-v3.0-std-motion-control';
    if (uiId === 'kreate-2') {
        if (mode === 'i2v') return 'seedance-2-vip-image-to-video-fast';
        if (mode === 'v2v') return 'seedance-2.0-omni-reference-480p';
        return 'seedance-v2.0-t2v';
    }
    return 'seedance-v2.0-t2v';
};

// Mapa de apiId a ruta opaca del backend
const API_TO_ROUTE = {
    'seedance-2.5-video-edit': 'generate/video/v25-edit',
    'seedance-2.5-flash-video-edit': 'generate/video/v25-flash-edit',
    'seedance-2.5-flash-text-to-video': 'generate/video/v25-flash-text',
    'seedance-2.5-flash-image-to-video': 'generate/video/v25-flash-image',
    'seedance-2.5-flash-reference-to-video': 'generate/video/v25-flash-reference',
    'seedance-2.5-text-to-video': 'generate/video/v25-text',
    'seedance-2.5-image-to-video': 'generate/video/v25-image',
    'seedance-2.5-omni-reference': 'generate/video/v25-reference',
    'seedance-v2.0-t2v':                  'generate/video/standard',
    'seedance-2-vip-image-to-video-fast': 'generate/video/i2v',
    'seedance-2.0-omni-reference-480p':   'generate/video/v2v',
    'sd-2-vip-extend':                    'generate/video/extend',
    'veo3.1-fast-text-to-video':          'generate/video/fast',
    'veo3.1-lite-image-to-video':         'generate/video/fast-i2v',
    'kling-v3.0-std-motion-control':      'generate/video/motion',
};

const getVideoCost = (apiId, duration, quality = 'basic', refs = []) => {
    if (apiId.startsWith('seedance-2.5-')) {
        const videos = refs.filter(ref => ref.kind === 'video');
        if (apiId.endsWith('-video-edit')) return videos.length === 1 && videos[0].duration >= 4 ? video25EditCredits(videos[0].duration, apiId.includes('-flash-') ? 'flash' : 'standard') : 0;
        return video25Credits(Number(duration), videos.reduce((sum, ref) => sum + ref.duration, 0), videos.length > 0, apiId.includes('-flash-') ? 'flash' : 'standard');
    }
    const costPer5s = {
        'seedance-v2.0-t2v':                     0.75,
        'seedance-2-vip-image-to-video-fast':     1.05,
        'seedance-2.0-omni-reference-480p':       1.44,
        'sd-2-vip-extend':                        1.05,
        'veo3.1-fast-text-to-video':              0.40,
        'veo3.1-lite-image-to-video':             0.30,
        'kling-v3.0-std-motion-control':          1.63,
    };
    const secs        = parseInt(duration) || 5;
    const base5s      = costPer5s[apiId] || 0.75;
    const qualityMult = quality === 'high' ? 1.75 : 1;
    return Math.ceil((base5s / 5) * secs * 1.35 * 100 * qualityMult);
};

const AR_LABELS = {
    '16:9': 'Landscape', '9:16': 'Vertical', '4:3': 'Clásico',
    '3:4': 'Retrato', '1:1': 'Cuadrado', '21:9': 'Cine'
};

const normalizeReferenceAlias = (value, fallback) => {
    const raw = String(value || '').trim().replace(/^@+/, '');
    const cleaned = raw
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 32);

    return cleaned || fallback;
};

const resolveImageReferencePrompt = (promptText, imageReferences) => {
    const refs = Array.isArray(imageReferences) ? imageReferences : [];
    let prompt = promptText || 'Animate this image';

    refs.forEach((ref, index) => {
        const canonical = '@image' + (index + 1);
        const alias = '@' + normalizeReferenceAlias(ref.alias, 'image' + (index + 1));

        if (alias !== canonical) {
            prompt = prompt.replace(new RegExp(alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), canonical);
        }
    });

    if (refs.length && !/@image\d+/i.test(prompt)) {
        prompt = '@image1 ' + prompt;
    }

    return prompt;
};

const buildVideoParams = ({ finalApiId, promptText, selectedAr, selectedDuration, selectedQuality, uploadedImageUrl, imageReferences, uploadedVideoUrl, lastGenerationId, references25 = [] }) => {
    const duration = parseInt(selectedDuration) || 5;
    const quality  = selectedQuality || 'basic';
    if (finalApiId.startsWith('seedance-2.5-')) {
        const refs = kind => references25.filter(ref => ref.kind === kind).map(ref => ref.url);
        return { prompt: promptText, duration, aspect_ratio: selectedAr, resolution: '480p',
            images_list: refs('image'), videos_list: refs('video'), audios_list: refs('audio') };
    }
    if (['seedance-v2.0-t2v','veo3.1-fast-text-to-video','kling-v3.0-std-motion-control'].includes(finalApiId))
        return { prompt: promptText, aspect_ratio: selectedAr, duration, quality };
    if (finalApiId === 'seedance-2-vip-image-to-video-fast') {
        const refs = Array.isArray(imageReferences) && imageReferences.length
            ? imageReferences
            : (uploadedImageUrl ? [{ url: uploadedImageUrl, alias: 'image1' }] : []);
        const p = resolveImageReferencePrompt(promptText, refs);
        return { prompt: p, images_list: refs.map(ref => ref.url), aspect_ratio: selectedAr, duration, quality };
    }
    if (finalApiId === 'veo3.1-lite-image-to-video') {
        let p = promptText || 'Animate this image smoothly';
        if (!p.includes('@image1')) p = `@image1 ${p}`;
        return { prompt: p, images_list: [uploadedImageUrl], aspect_ratio: selectedAr, duration, quality };
    }
    if (finalApiId === 'seedance-2.0-omni-reference-480p') {
        let p = promptText || 'Create a cinematic video';
        if (!p.includes('@video1')) p = `@video1 ${p}`;
        return { prompt: p, video_files: [uploadedVideoUrl], aspect_ratio: selectedAr, duration, quality };
    }
    if (finalApiId === 'sd-2-vip-extend') {
        if (!lastGenerationId) throw new Error('No hay request_id para extender.');
        const p = { request_id: lastGenerationId, duration, quality };
        if (promptText) p.prompt = promptText;
        if (selectedAr)  p.aspect_ratio = selectedAr;
        return p;
    }
    return { prompt: promptText, aspect_ratio: selectedAr, duration, quality };
};

const extractVideoUrl = (d) => {
    if (!d) return null;
    if (d.output?.outputs?.length) return d.output.outputs[0];
    if (d.outputs?.length)         return d.outputs[0];
    if (d.url)                     return d.url;
    if (d.video_url)               return d.video_url;
    if (d.output?.url)             return d.output.url;
    return null;
};

export function VideoStudio() {
    const container = document.createElement('div');
    container.dataset.build = 'kreatevideo-recovery-1';
    container.className = 'w-full h-full flex flex-col items-center bg-[#050505] relative p-2 md:p-6 pb-24 overflow-y-auto custom-scrollbar overflow-x-hidden';

    let selectedUiId      = 'kreate-25';
    let selectedModelName = 'Kreate Video 2.5';
    let selectedAr        = '16:9';
    let selectedDuration  = 5;
    let selectedQuality   = 'basic';
    let uploadedImageUrl  = null;
    let imageReferences   = [];
    let uploadedVideoUrl  = null;
    let lastGenerationId  = null;
    let references25 = [];
    let uploading25 = false;
    let video25Task = 'create';

    const dd = createDropdownSystem();

    const getCurrentMode = () => {
        if (isVideo25(selectedUiId)) {
            if (video25Task === 'edit') return 'edit';
            if (references25.some(ref => ref.kind !== 'image') || references25.length > 1) return 'omni';
            return references25.length ? 'i2v' : 't2v';
        }
        if (selectedUiId === 'kreate-2-extend') return 'extend';
        if (uploadedVideoUrl) return 'v2v';
        if (uploadedImageUrl || imageReferences.length) return 'i2v';
        return 't2v';
    };

    const updateLabel = (id, text) => {
        const el = container.querySelector('#' + id);
        if (el) el.textContent = text;
    };

    // HERO
    const hero = document.createElement('div');
    hero.className = 'flex flex-col items-center mb-6 md:mb-16 mt-4 md:mt-0 animate-fade-in-up shrink-0';
    hero.innerHTML = `
        <div class="mb-6 md:mb-10 relative group">
            <div class="absolute inset-0 bg-[#FFB000]/20 blur-[60px] md:blur-[100px] rounded-full opacity-40 group-hover:opacity-70 transition-opacity duration-1000"></div>
            <div class="relative w-16 h-16 md:w-32 md:h-32 bg-[#111] rounded-2xl md:rounded-3xl flex items-center justify-center border border-white/5 overflow-hidden">
                <div class="w-10 h-10 md:w-16 md:h-16 bg-[#FFB000]/10 rounded-xl flex items-center justify-center border border-[#FFB000]/20 relative z-10">
                    <svg width="50%" height="50%" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" class="text-[#FFB000]"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>
                </div>
            </div>
        </div>
        <h1 class="text-xl sm:text-4xl md:text-7xl font-black text-white tracking-widest uppercase mb-2 md:mb-4 text-center px-4">Estudio de Vídeo</h1>
        <p class="text-white/40 text-[10px] md:text-sm font-medium text-center px-4">Anima imágenes y crea vídeos increíbles con IA</p>
    `;
    container.appendChild(hero);

    // PROMPT BAR
    const promptWrapper = document.createElement('div');
    promptWrapper.className = 'w-full max-w-4xl relative z-40 shrink-0 px-2 md:px-0';

    const bar = document.createElement('div');
    bar.style.cssText = 'background:#111;border:1px solid #2a2a2a;border-radius:24px;padding:16px 20px;display:flex;flex-direction:column;gap:14px';

    const topRow = document.createElement('div');
    topRow.style.cssText = 'display:flex;align-items:flex-start;gap:12px';

    const textarea = document.createElement('textarea');
    textarea.placeholder = 'Describe el vídeo que quieres crear...';
    textarea.style.cssText = 'flex:1;background:transparent;border:none;color:#fff;font-size:15px;resize:none;outline:none;padding-top:4px;line-height:1.5;min-height:40px;max-height:200px;overflow-y:auto;font-family:inherit';
    textarea.rows = 1;
    textarea.oninput = () => {
        textarea.style.height = 'auto';
        textarea.style.height = Math.min(textarea.scrollHeight, window.innerWidth < 768 ? 120 : 200) + 'px';
    };

    // GENERATE BTN
    const generateBtn = document.createElement('button');
    generateBtn.type = 'button';
    generateBtn.className = 'w-full sm:w-auto justify-center';
    generateBtn.style.cssText = 'display:flex;align-items:center;gap:8px;padding:11px 22px;background:#f59e0b;border:none;border-radius:100px;cursor:pointer;font-size:13px;font-weight:700;color:#000;transition:background .15s;white-space:nowrap;flex-shrink:0;-webkit-tap-highlight-color:transparent';
    generateBtn.addEventListener('mouseenter', () => generateBtn.style.background = '#fbbf24');
    generateBtn.addEventListener('mouseleave', () => generateBtn.style.background = '#f59e0b');

    textarea.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleGenerate(); }
    });

    const referencesPanel = document.createElement('div');
    referencesPanel.style.cssText = 'display:none;border:1px solid #2a2a2a;background:#0b0b0b;border-radius:16px;padding:10px 12px;gap:10px;flex-direction:column';

    function syncImageReferenceFallback() {
        uploadedImageUrl = imageReferences[0]?.url || null;
    }

    function updateImageReferencePlaceholder() {
        if (!imageReferences.length) {
            textarea.placeholder = 'Describe el vídeo que quieres crear...';
            return;
        }

        textarea.placeholder = imageReferences.length > 1
            ? 'Ejemplo: @image1 empieza la escena y @image2 marca el estilo final...'
            : 'Describe el movimiento de @image1...';
    }

    function renderImageReferences() {
        syncImageReferenceFallback();

        if (!imageReferences.length) {
            referencesPanel.style.display = 'none';
            referencesPanel.innerHTML = '';
            return;
        }

        referencesPanel.style.display = 'flex';
        referencesPanel.innerHTML = `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
                <div>
                    <div style="color:#fff;font-size:11px;font-weight:900;text-transform:uppercase;letter-spacing:.08em">Referencias KreateVideo 2</div>
                    <div style="color:#666;font-size:10px;margin-top:3px">Renombra y usa @ en el prompt. El orden visible es el orden enviado.</div>
                </div>
                <button type="button" data-clear-video-images style="background:#ffffff0d;border:1px solid #ffffff12;color:#888;border-radius:999px;padding:6px 10px;font-size:10px;font-weight:800;cursor:pointer">Limpiar</button>
            </div>
            <div style="display:grid;gap:8px">
                ${imageReferences.map((ref, index) => `
                    <div data-ref-row="${index}" style="display:grid;grid-template-columns:44px 1fr auto;gap:9px;align-items:center;background:#111;border:1px solid #222;border-radius:12px;padding:7px">
                        <img src="${ref.thumbnail || ref.url}" alt="" style="width:44px;height:44px;border-radius:9px;object-fit:cover;background:#050505">
                        <label style="display:grid;gap:4px;min-width:0">
                            <span style="color:#555;font-size:9px;font-weight:900;text-transform:uppercase">Referencia ${index + 1}</span>
                            <input data-ref-alias="${index}" value="@${normalizeReferenceAlias(ref.alias, 'image' + (index + 1))}" style="width:100%;background:#050505;border:1px solid #252525;border-radius:9px;color:#f59e0b;padding:8px 10px;font-size:12px;font-weight:900;outline:none">
                        </label>
                        <div style="display:flex;gap:5px">
                            <button type="button" data-move-ref="${index}" data-dir="-1" ${index === 0 ? 'disabled' : ''} style="width:28px;height:28px;border-radius:8px;border:1px solid #252525;background:#080808;color:#777;cursor:pointer;opacity:${index === 0 ? '.35' : '1'}">↑</button>
                            <button type="button" data-move-ref="${index}" data-dir="1" ${index === imageReferences.length - 1 ? 'disabled' : ''} style="width:28px;height:28px;border-radius:8px;border:1px solid #252525;background:#080808;color:#777;cursor:pointer;opacity:${index === imageReferences.length - 1 ? '.35' : '1'}">↓</button>
                            <button type="button" data-remove-ref="${index}" style="width:28px;height:28px;border-radius:8px;border:1px solid #3b1717;background:#180909;color:#f87171;cursor:pointer">×</button>
                        </div>
                    </div>
                `).join('')}
            </div>
        `;

        referencesPanel.querySelectorAll('[data-ref-alias]').forEach(input => {
            input.addEventListener('input', () => {
                const index = Number(input.dataset.refAlias);
                if (!imageReferences[index]) return;
                imageReferences[index].alias = normalizeReferenceAlias(input.value, 'image' + (index + 1));
                input.value = '@' + imageReferences[index].alias;
                updateControlsForModel();
            });
            input.addEventListener('focus', () => input.select());
        });

        referencesPanel.querySelectorAll('[data-remove-ref]').forEach(btn => {
            btn.addEventListener('click', () => {
                const index = Number(btn.dataset.removeRef);
                imageReferences.splice(index, 1);
                imageReferences = imageReferences.map((ref, idx) => ({ ...ref, alias: ref.alias || 'image' + (idx + 1) }));
                updateImageReferencePlaceholder();
                renderImageReferences();
                updateControlsForModel();
            });
        });

        referencesPanel.querySelectorAll('[data-move-ref]').forEach(btn => {
            btn.addEventListener('click', () => {
                const index = Number(btn.dataset.moveRef);
                const dir = Number(btn.dataset.dir);
                const next = index + dir;
                if (next < 0 || next >= imageReferences.length) return;
                const copy = [...imageReferences];
                const [item] = copy.splice(index, 1);
                copy.splice(next, 0, item);
                imageReferences = copy;
                renderImageReferences();
                updateControlsForModel();
            });
        });

        const clearBtn = referencesPanel.querySelector('[data-clear-video-images]');
        if (clearBtn) {
            clearBtn.addEventListener('click', () => {
                imageReferences = [];
                uploadedImageUrl = null;
                updateImageReferencePlaceholder();
                picker.reset();
                renderImageReferences();
                updateControlsForModel();
            });
        }
    }

    // UPLOAD IMAGEN
    let showVideoIcon;
    const picker = createUploadPicker({
        anchorContainer: container,
        maxImages: 4,
        onSelect: ({ url, urls, thumbnail }) => {
            const selectedUrls = Array.isArray(urls) && urls.length ? urls : [url].filter(Boolean);
            imageReferences = selectedUrls.map((itemUrl, index) => {
                const existing = imageReferences.find(ref => ref.url === itemUrl);
                return {
                    url: itemUrl,
                    thumbnail: existing?.thumbnail || (index === 0 ? thumbnail : itemUrl),
                    alias: existing?.alias || 'image' + (index + 1),
                };
            });
            uploadedImageUrl = imageReferences[0]?.url || null;
            uploadedVideoUrl = null; lastGenerationId = null;
            if (showVideoIcon) showVideoIcon();
            selectedUiId = 'kreate-2'; selectedModelName = 'KreateVideo 2';
            updateImageReferencePlaceholder();
            renderImageReferences();
            updateControlsForModel();
        },
        onClear: () => {
            imageReferences = [];
            uploadedImageUrl = null;
            updateImageReferencePlaceholder();
            renderImageReferences();
            updateControlsForModel();
        }
    });
    topRow.appendChild(picker.trigger);
    container.appendChild(picker.panel);

    // UPLOAD VIDEO
    const videoFileInput = document.createElement('input');
    videoFileInput.type = 'file'; videoFileInput.accept = 'video/*'; videoFileInput.className = 'hidden';

    const videoPickerBtn = document.createElement('button');
    videoPickerBtn.type = 'button';
    videoPickerBtn.title = 'Subir vídeo de referencia';
    videoPickerBtn.style.cssText = 'width:40px;height:40px;flex-shrink:0;border-radius:12px;border:1px solid #2a2a2a;background:#1a1a1a;display:flex;align-items:center;justify-content:center;cursor:pointer;transition:all .15s;margin-top:2px;-webkit-tap-highlight-color:transparent';

    const videoIconEl = document.createElement('div');
    videoIconEl.style.cssText = 'display:flex;align-items:center;justify-content:center;width:100%;height:100%';
    videoIconEl.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#666" stroke-width="2"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>`;

    const videoSpinnerEl = document.createElement('div');
    videoSpinnerEl.style.cssText = 'display:none;align-items:center;justify-content:center;width:100%;height:100%';
    videoSpinnerEl.innerHTML = `<div style="width:14px;height:14px;border:2px solid #f59e0b33;border-top-color:#f59e0b;border-radius:50%;animation:spin 1s linear infinite"></div>`;

    const videoReadyEl = document.createElement('div');
    videoReadyEl.style.cssText = 'display:none;align-items:center;justify-content:center;width:100%;height:100%';
    videoReadyEl.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>`;

    videoPickerBtn.appendChild(videoFileInput);
    videoPickerBtn.appendChild(videoIconEl);
    videoPickerBtn.appendChild(videoSpinnerEl);
    videoPickerBtn.appendChild(videoReadyEl);

    showVideoIcon = () => {
        videoIconEl.style.display = 'flex'; videoSpinnerEl.style.display = 'none'; videoReadyEl.style.display = 'none';
        videoPickerBtn.style.borderColor = '#2a2a2a'; videoPickerBtn.style.background = '#1a1a1a';
    };
    const showVideoSpinner = () => {
        videoIconEl.style.display = 'none'; videoSpinnerEl.style.display = 'flex'; videoReadyEl.style.display = 'none';
    };
    const showVideoReady = () => {
        videoIconEl.style.display = 'none'; videoSpinnerEl.style.display = 'none'; videoReadyEl.style.display = 'flex';
        videoPickerBtn.style.borderColor = '#f59e0b66'; videoPickerBtn.style.background = '#f59e0b11';
    };

    videoPickerBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (uploadedVideoUrl) { uploadedVideoUrl = null; showVideoIcon(); textarea.placeholder = 'Describe el vídeo que quieres crear...'; updateControlsForModel(); }
        else videoFileInput.click();
    });

    videoFileInput.onchange = async (e) => {
        const file = e.target.files[0]; if (!file) return;
        if (!auth?.currentUser) { if (typeof AuthModal === 'function') return AuthModal(() => videoFileInput.click()); return alert('Inicia sesión.'); }
        showVideoSpinner();
        try {
            const token = await auth.currentUser.getIdToken();
            const fd = new FormData(); fd.append('file', file);
            const resp = await fetch('/api/v1/upload_file', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd });
            if (!resp.ok) throw new Error(`Error subiendo: ${resp.status}`);
            const data = await resp.json();
            const url  = data.url || data.file_url || data.data?.url;
            if (!url) throw new Error('No se recibió URL.');
            uploadedVideoUrl = url; uploadedImageUrl = null; imageReferences = []; lastGenerationId = null;
            selectedUiId = 'kreate-2'; selectedModelName = 'KreateVideo 2';
            showVideoReady(); textarea.placeholder = 'Vídeo cargado — describe qué quieres generar...'; renderImageReferences(); updateControlsForModel();
        } catch (err) { showVideoIcon(); alert(`Error al subir vídeo: ${err.message}`); }
        videoFileInput.value = '';
    };

    topRow.appendChild(videoPickerBtn);
    const reference25Input = document.createElement('input');
    reference25Input.type = 'file';
    reference25Input.multiple = true;
    reference25Input.accept = 'image/jpeg,image/png,image/webp,video/mp4,video/quicktime,audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/x-m4a,audio/ogg';
    reference25Input.hidden = true;
    const reference25Btn = document.createElement('button');
    reference25Btn.type = 'button';
    reference25Btn.title = 'Añadir referencias de foto, vídeo o audio';
    reference25Btn.setAttribute('aria-label', reference25Btn.title);
    reference25Btn.textContent = '+';
    reference25Btn.style.cssText = 'width:40px;height:40px;flex-shrink:0;border:1px solid #444;border-radius:8px;background:#191919;color:#fff;font-size:24px';
    reference25Btn.onclick = () => reference25Input.click();
    topRow.append(reference25Btn, reference25Input);
    topRow.appendChild(textarea);
    bar.appendChild(topRow);
    bar.appendChild(referencesPanel);
    const references25Panel = document.createElement('div');
    references25Panel.style.cssText = 'display:none;gap:8px;flex-direction:column;max-height:264px;overflow-y:auto';
    bar.appendChild(references25Panel);

    function renderReferences25() {
        references25Panel.replaceChildren();
        references25Panel.style.display = isVideo25(selectedUiId) ? 'flex' : 'none';
        const limits = video25ReferenceLimits(selectedUiId === 'kreate-25-flash' ? 'flash' : 'standard', video25Task === 'edit');
        const totals = document.createElement('div');
        totals.style.cssText = 'font-size:11px;color:#999;line-height:1.5';
        totals.textContent = `Imágenes ${references25.filter(ref => ref.kind === 'image').length}/${limits.image} · Vídeos ${references25.filter(ref => ref.kind === 'video').length}/${limits.video} · Audios ${references25.filter(ref => ref.kind === 'audio').length}/${limits.audio}`;
        references25Panel.appendChild(totals);
        const counts = { image: 0, video: 0, audio: 0 };
        references25.forEach((ref, index) => {
            const row = document.createElement('div');
            row.style.cssText = 'display:flex;align-items:center;gap:10px;padding:8px;border:1px solid #333;border-radius:8px;color:#ddd;min-width:0';
            const label = document.createElement('span');
            label.textContent = `@${ref.kind}${++counts[ref.kind]} · ${ref.name}${ref.kind === 'video' ? ' · ' + ref.duration.toFixed(1) + ' s' : ''}`;
            label.style.cssText = 'flex:1;overflow-wrap:anywhere;font-size:12px';
            const remove = document.createElement('button');
            remove.type = 'button'; remove.textContent = '×'; remove.title = 'Eliminar referencia';
            remove.style.cssText = 'color:#fff;padding:4px 10px;background:#333;border:0;border-radius:4px';
            remove.onclick = () => { references25.splice(index, 1); renderReferences25(); updateControlsForModel(); };
            row.append(label, remove); references25Panel.appendChild(row);
        });
    }

    async function addReferences25(fileList) {
        if (uploading25) return;
        if (!auth.currentUser) return alert('Inicia sesión para subir referencias.');
        uploading25 = true;
        reference25Btn.disabled = true;
        updateControlsForModel();
        try {
            for (const file of Array.from(fileList || [])) {
                const kind = file.type.split('/')[0];
                const maximum = video25ReferenceLimits(selectedUiId === 'kreate-25-flash' ? 'flash' : 'standard', video25Task === 'edit')[kind];
                if (!['image', 'video', 'audio'].includes(kind)) throw new Error('Formato de referencia no admitido.');
                if (references25.filter(ref => ref.kind === kind).length >= maximum) throw new Error(`Máximo ${maximum} referencias de ${kind}.`);
                reference25Btn.textContent = '…';
                reference25Btn.title = 'Subiendo ' + file.name;
                const token = await auth.currentUser.getIdToken();
                const form = new FormData(); form.append('file', file);
                const response = await fetch('/api/v1/upload_file', {
                    method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form,
                    signal: AbortSignal.timeout(60000),
                });
                const data = await response.json().catch(() => ({}));
                if (!response.ok || !data.url) throw new Error(data.error || 'No se pudo subir la referencia.');
                const duration = Number(data.duration_seconds);
                if (kind === 'video' && (!Number.isFinite(duration) || duration <= 0 || duration > 30)) throw new Error('Usa vídeos MP4 o MOV de hasta 30 segundos.');
                references25.push({ kind, url: data.url, name: file.name, duration });
                renderReferences25();
            }
        } catch (error) { alert(error.message || 'No se pudo subir la referencia.'); }
        finally {
            uploading25 = false; reference25Btn.disabled = false; reference25Btn.textContent = '+';
            reference25Input.value = ''; reference25Btn.title = 'Añadir referencias de foto, vídeo o audio';
            updateControlsForModel();
        }
    }
    reference25Input.onchange = () => addReferences25(reference25Input.files);

    async function uploadVideoReferenceImage(file) {
        if (!auth.currentUser) {
            throw new Error('Debes iniciar sesión para subir imágenes.');
        }

        const token = await auth.currentUser.getIdToken();
        const fd = new FormData();
        fd.append('file', file);

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 45000);

        let resp;

        try {
            resp = await fetch('/api/v1/upload_file', {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${token}`,
                },
                body: fd,
                signal: controller.signal,
            });
        } finally {
            clearTimeout(timeout);
        }

        const data = await resp.json().catch(() => ({}));

        if (!resp.ok) {
            throw new Error(data.error || data.message || 'Error subiendo imagen: ' + resp.status);
        }

        const url = data.url
            || data.file_url
            || data.image_url
            || data.data?.url
            || data.output?.url
            || data.outputs?.[0];

        if (!url) throw new Error('No se recibió URL de la imagen.');

        return url;
    }

    async function handleDroppedVideoImages(fileList) {
        const files = Array.from(fileList || []).filter(file => file.type.startsWith('image/'));
        if (!files.length) return;

        const remainingSlots = Math.max(0, 4 - imageReferences.length);
        if (!remainingSlots) return alert('Puedes usar hasta 4 imágenes de referencia.');

        const selectedFiles = files.slice(0, remainingSlots);
        const oldBorder = bar.style.border;
        const oldBackground = bar.style.background;

        bar.style.border = '1px solid #f59e0b';
        bar.style.background = '#171006';
        textarea.placeholder = 'Subiendo ' + selectedFiles.length + ' referencia(s)...';

        try {
            for (const file of selectedFiles) {
                const url = await uploadVideoReferenceImage(file);
                imageReferences.push({
                    url,
                    thumbnail: URL.createObjectURL(file),
                    alias: 'image' + (imageReferences.length + 1),
                });
            }

            uploadedImageUrl = imageReferences[0]?.url || null;
            uploadedVideoUrl = null;
            lastGenerationId = null;
            selectedUiId = 'kreate-2';
            selectedModelName = 'KreateVideo 2';
            showVideoIcon();
            picker.reset();
            updateImageReferencePlaceholder();
            renderImageReferences();
            updateControlsForModel();
        } catch (err) {
            updateImageReferencePlaceholder();
            alert(err.name === 'AbortError'
                ? 'La subida tardó demasiado. Prueba con una imagen más ligera.'
                : (err.message || 'Error subiendo imágenes.'));
        } finally {
            bar.style.border = oldBorder;
            bar.style.background = oldBackground;
            updateImageReferencePlaceholder();
        }
    }

    ['dragenter', 'dragover'].forEach(eventName => {
        bar.addEventListener(eventName, (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!Array.from(e.dataTransfer?.items || []).some(item => String(item.type || '').startsWith('image/'))) return;
            bar.style.border = '1px solid #f59e0b';
            bar.style.background = '#171006';
        });
    });

    ['dragleave', 'drop'].forEach(eventName => {
        bar.addEventListener(eventName, (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (eventName === 'drop') {
                if (isVideo25(selectedUiId)) {
                    bar.style.border = '1px solid #2a2a2a'; bar.style.background = '#111';
                    addReferences25(e.dataTransfer?.files);
                    return;
                }
                handleDroppedVideoImages(e.dataTransfer?.files);
                return;
            }
            bar.style.border = '1px solid #2a2a2a';
            bar.style.background = '#111';
        });
    });

    // EXTEND BANNER
    const extendBanner = document.createElement('div');
    extendBanner.style.cssText = 'display:none;align-items:center;justify-content:space-between;gap:8px;padding:10px 14px;background:#3b82f611;border:1px solid #3b82f633;border-radius:12px;font-size:12px;color:#60a5fa';
    extendBanner.innerHTML = `
        <div style="display:flex;align-items:center;gap:6px">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
            <span>Extendiendo vídeo anterior. Prompt opcional.</span>
        </div>
        <button id="cancel-extend" style="background:none;border:none;cursor:pointer;color:#60a5fa;opacity:.6;padding:2px">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M18 6L6 18M6 6l12 12"/></svg>
        </button>
    `;
    bar.appendChild(extendBanner);
    extendBanner.querySelector('#cancel-extend').addEventListener('click', () => {
        lastGenerationId = null; selectedUiId = 'kreate-2'; selectedModelName = 'KreateVideo 2';
        textarea.placeholder = 'Describe el vídeo que quieres crear...'; updateControlsForModel();
    });

    // CONTROLS ROW
    const bottomRow = document.createElement('div');
    bottomRow.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding-top:12px;border-top:1px solid #1f1f1f';

    const controlsLeft = document.createElement('div');
    controlsLeft.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;flex:1;min-width:0';

    const modelBtn    = createControlBtn(`<div style="width:16px;height:16px;background:#f59e0b;border-radius:4px;display:flex;align-items:center;justify-content:center;font-size:9px;font-weight:900;color:#000;flex-shrink:0">K</div>`, selectedModelName, 'v-model-btn');
    const arBtn       = createControlBtn(`<svg style="opacity:.5;flex-shrink:0" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="3" y="3" width="18" height="18" rx="2"/></svg>`, selectedAr, 'v-ar-btn');
    const durationBtn = createControlBtn(`<svg style="opacity:.5;flex-shrink:0" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`, `${selectedDuration}s`, 'v-duration-btn');
    const qualityBtn  = createControlBtn(`<svg style="opacity:.5;flex-shrink:0" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 2l3 7h7l-5.5 4.5L18.5 21 12 16.8 5.5 21l2-7.5L2 9h7z"/></svg>`, 'Básica', 'v-quality-btn');
    const task25Btn = createControlBtn('', 'Crear vídeo', 'v-task-btn');

    controlsLeft.appendChild(modelBtn);
    controlsLeft.appendChild(task25Btn);
    controlsLeft.appendChild(arBtn);
    controlsLeft.appendChild(durationBtn);
    controlsLeft.appendChild(qualityBtn);
    bottomRow.appendChild(controlsLeft);
    bottomRow.appendChild(generateBtn);
    bar.appendChild(bottomRow);
    promptWrapper.appendChild(bar);
    container.appendChild(promptWrapper);

    container.appendChild(Object.assign(document.createElement('div'), {
        style: 'text-align:center;padding:8px 16px',
        innerHTML: '<p style="color:#333;font-size:11px">Puedes lanzar varios vídeos a la vez sin esperar</p>'
    }));

    // UPDATE UI
    function updateControlsForModel() {
        const mode       = getCurrentMode();
        const finalApiId = getApiId(selectedUiId, mode);
        const cost       = getVideoCost(finalApiId, selectedDuration, selectedQuality, references25);
        const is25 = isVideo25(selectedUiId);
        const editing = is25 && video25Task === 'edit';
        const source = references25.find(ref => ref.kind === 'video');
        task25Btn.style.display = is25 ? 'flex' : 'none';
        updateLabel('v-task-btn-label', editing ? 'Editar vídeo' : 'Crear vídeo');
        arBtn.disabled = editing;
        durationBtn.disabled = editing;
        reference25Btn.style.display = is25 ? 'block' : 'none';
        picker.trigger.style.display = is25 ? 'none' : '';
        videoPickerBtn.style.display = is25 ? 'none' : 'flex';
        qualityBtn.disabled = is25;
        const invalidEdit = editing && (references25.filter(ref => ref.kind === 'video').length !== 1 || !source || source.duration < 4);
        generateBtn.disabled = uploading25 || invalidEdit;
        generateBtn.title = invalidEdit ? 'Añade un único vídeo original de entre 4 y 30 segundos' : '';
        generateBtn.style.opacity = generateBtn.disabled ? '.5' : '1';
        if (is25) referencesPanel.style.display = 'none';
        renderReferences25();

        updateLabel('v-model-btn-label',    selectedModelName);
        updateLabel('v-ar-btn-label', editing ? 'Original' : selectedAr);
        updateLabel('v-duration-btn-label', editing ? source ? `${source.duration.toFixed(1)}s` : 'Original' : `${selectedDuration}s`);
        updateLabel('v-quality-btn-label', is25 ? '480p' : selectedQuality === 'high' ? 'Alta' : 'Básica');

        extendBanner.style.display = selectedUiId === 'kreate-2-extend' ? 'flex' : 'none';

        generateBtn.innerHTML = `Generar ✨ <span style="background:rgba(0,0,0,.25);padding:2px 8px;border-radius:100px;font-size:11px;font-family:monospace">${invalidEdit ? '—' : cost} 🪙</span>`;
    }

    task25Btn.addEventListener('click', e => {
        e.stopPropagation();
        dd.openList('Modo de vídeo', [{id:'create',name:'Crear vídeo'},{id:'edit',name:'Editar vídeo'}], video25Task, task25Btn, value => {
            video25Task = value;
            textarea.placeholder = value === 'edit' ? 'Describe los cambios: fondo, iluminación, estilo...' : 'Describe el vídeo que quieres crear...';
            updateControlsForModel();
        });
    });

    // DROPDOWN HANDLERS
    const AR_ITEMS_BASIC    = ['16:9','9:16','4:3','3:4'].map(v => ({ id: v, name: v, sub: AR_LABELS[v] }));
    const AR_ITEMS_EXTENDED = ['21:9','16:9','4:3','1:1','3:4','9:16'].map(v => ({ id: v, name: v, sub: AR_LABELS[v] }));
    const DURATION_ITEMS    = [5,10,15].map(v => ({ id: String(v), name: `${v} segundos` }));
    const QUALITY_ITEMS     = [{ id: 'basic', name: 'Básica' }, { id: 'high', name: 'Alta' }];

    // Modelos con uiId como id para el dropdown
    const V_MODELS_DD = V_MODELS.map(m => ({ ...m, id: m.uiId }));

    modelBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        dd.openModels(V_MODELS_DD, selectedUiId, modelBtn, (id) => {
            const m = V_MODELS.find(x => x.uiId === id);
            if (!m) return;
            selectedUiId = m.uiId; selectedModelName = m.name;
            if (!isVideo25(m.uiId) && selectedDuration > 15) selectedDuration = 15;
            if (m.uiId !== 'kreate-25-flash' && selectedDuration < 5) selectedDuration = 5;
            if (m.uiId !== 'kreate-2-extend') lastGenerationId = null;
            if (!isVideo25(m.uiId)) renderImageReferences();
            updateControlsForModel();
        });
    });

    arBtn.addEventListener('click', (e) => {
        if (isVideo25(selectedUiId) && video25Task === 'edit') return;
        e.stopPropagation();
        const finalApiId = getApiId(selectedUiId, getCurrentMode());
        const items = isVideo25(selectedUiId) || ['sd-2-vip-extend','seedance-2.0-omni-reference-480p'].includes(finalApiId) ? AR_ITEMS_EXTENDED : AR_ITEMS_BASIC;
        dd.openList('Relación de aspecto', items, selectedAr, arBtn, (val) => {
            selectedAr = val; updateControlsForModel();
        });
    });

    durationBtn.addEventListener('click', (e) => {
        if (isVideo25(selectedUiId) && video25Task === 'edit') return;
        e.stopPropagation();
        const items = isVideo25(selectedUiId) ? (selectedUiId === 'kreate-25-flash' ? [4,5,10,15,20,25,30] : [5,10,15,20,25,30]).map(v => ({ id: String(v), name: `${v} segundos` })) : DURATION_ITEMS;
        dd.openList('Duración', items, String(selectedDuration), durationBtn, (val) => {
            selectedDuration = parseInt(val); updateControlsForModel();
        });
    });

    qualityBtn.addEventListener('click', (e) => {
        if (isVideo25(selectedUiId)) return;
        e.stopPropagation();
        dd.openList('Calidad', QUALITY_ITEMS, selectedQuality, qualityBtn, (val) => {
            selectedQuality = val; updateControlsForModel();
        });
    });

    // GALERÍA
    const galleryWrapper = document.createElement('div');
    galleryWrapper.className = 'w-full max-w-6xl mt-4 md:mt-8 flex-1 flex flex-col shrink-0 px-2 md:px-0';
    const galleryHeader = document.createElement('h3');
    galleryHeader.className = 'text-[10px] md:text-xs font-bold text-white/40 uppercase tracking-widest mb-3 md:mb-4 px-2 hidden';
    galleryHeader.textContent = 'Tus Creaciones';
    const galleryGrid = document.createElement('div');
    galleryGrid.className = 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 md:gap-5 w-full';
    galleryWrapper.appendChild(galleryHeader);
    galleryWrapper.appendChild(galleryGrid);
    container.appendChild(galleryWrapper);

    const downloadFile = async (url, filename) => {
        try {
            const parsed = new URL(url, window.location.origin);

            if (parsed.origin === window.location.origin && parsed.pathname.includes('/api/v1/media/')) {
                parsed.searchParams.set('download', '1');
                const a = Object.assign(document.createElement('a'), {
                    href: parsed.toString(),
                    download: filename,
                    target: '_blank',
                    rel: 'noopener noreferrer',
                });
                document.body.appendChild(a);
                a.click();
                a.remove();
                return;
            }

            const response = await fetch(url);
            if (!response.ok) throw new Error('No se pudo descargar el vídeo.');
            const blobUrl = URL.createObjectURL(await response.blob());
            const a = Object.assign(document.createElement('a'), { href: blobUrl, download: filename });
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
        } catch {
            window.open(url, '_blank', 'noopener,noreferrer');
        }
    };

    const renderCard = (entry, isPrepend = false) => {
        if (container.querySelector(`[id="card-${CSS.escape(entry.id)}"]`)) return;
        galleryHeader.classList.remove('hidden');
        const card = document.createElement('div');
        card.id = `card-${entry.id}`;
        card.className = 'rounded-xl md:rounded-2xl overflow-hidden bg-[#0d0d0d] border border-white/10 animate-fade-in-up flex flex-col';
        card.innerHTML = `
            <div class="relative aspect-video bg-black">
                <video controls muted playsinline preload="metadata" class="generated-video w-full h-full object-contain"></video>
            </div>
            <div class="p-3 md:p-4 border-t border-white/10">
                <p class="generated-video-prompt text-white/85 text-[11px] md:text-xs font-medium line-clamp-2 mb-3 leading-tight"></p>
                <div class="flex items-center justify-between">
                    <div class="flex items-center gap-1.5">
                        <span class="text-[8px] md:text-[10px] text-white/70 bg-black/60 px-1.5 py-0.5 rounded-md border border-white/10">${entry.duration || 5}s</span>
                        <span class="text-[8px] md:text-[10px] text-[#FFB000] font-bold bg-[#FFB000]/10 px-1.5 py-0.5 rounded-md border border-[#FFB000]/20">${entry.quality === 'high' ? 'Alta' : 'Básica'}</span>
                    </div>
                    <div class="flex items-center gap-1.5 md:gap-2">
                        <button type="button" class="kreateedit-video-btn min-h-8 px-2 bg-[#172554] hover:bg-[#1e3a8a] text-[#bfdbfe] rounded-lg transition-all border border-[#3b82f6]/35 text-[10px] font-black flex items-center gap-1" title="Editar en KreateEdit" aria-label="Editar en KreateEdit">
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><path d="M3 6h18M7 12h10M10 18h4"/></svg>
                            Editar
                        </button>
                        <button type="button" class="reuse-prompt-btn min-h-8 px-2 bg-white/10 hover:bg-white/20 text-white rounded-lg transition-all border border-white/15 text-[10px] font-black flex items-center gap-1" title="Reutilizar prompt" aria-label="Reutilizar prompt">
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><path d="M3 12a9 9 0 109-9 9.75 9.75 0 00-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
                            Prompt
                        </button>
                        <button type="button" class="extend-btn p-1.5 md:p-2 bg-[#3B82F6]/20 hover:bg-[#3B82F6] text-[#3B82F6] hover:text-white rounded-lg transition-all border border-[#3B82F6]/30" title="Extender">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
                        </button>
                        <button type="button" class="open-video-btn p-1.5 md:p-2 bg-white/20 hover:bg-white/35 text-white rounded-lg transition-all border border-white/20" title="Abrir vídeo" aria-label="Abrir vídeo">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v7a1 1 0 01-1 1H4a1 1 0 01-1-1V7a1 1 0 011-1h7"/></svg>
                        </button>
                        <button type="button" class="download-btn p-1.5 md:p-2 bg-[#FFB000]/20 hover:bg-[#FFB000] hover:text-black text-[#FFB000] rounded-lg transition-all border border-[#FFB000]/30" title="Descargar vídeo" aria-label="Descargar vídeo">
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>
                        </button>
                    </div>
                </div>
            </div>
        `;
        const video = card.querySelector('.generated-video');
        video.src = entry.url;
        card.querySelector('.generated-video-prompt').textContent = entry.prompt || 'Vídeo generado';
        card.querySelector('.reuse-prompt-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            textarea.value = entry.prompt || '';
            textarea.dispatchEvent(new Event('input'));
            container.scrollTo({ top: 0, behavior: 'smooth' });
            setTimeout(() => textarea.focus(), 350);
        });
        card.querySelector('.kreateedit-video-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            const params = new URLSearchParams({ import: entry.url, type: 'video', name: 'KreateVideo.mp4' });
            window.open(`/?page=kreateedit&${params.toString()}`, '_blank', 'noopener,noreferrer');
        });
        const rid = entry.request_id || entry.muapi_request_id || null;
        const extendBtn = card.querySelector('.extend-btn');
        if (!rid) { extendBtn.style.display = 'none'; } else {
            extendBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                lastGenerationId = rid; selectedUiId = 'kreate-2-extend'; selectedModelName = 'KreateVideo 2 Extend';
                uploadedImageUrl = null; imageReferences = []; uploadedVideoUrl = null; showVideoIcon(); renderImageReferences();
                textarea.placeholder = 'Opcional: describe cómo continuar este vídeo...';
                updateControlsForModel(); container.scrollTo({ top: 0, behavior: 'smooth' }); textarea.focus();
            });
        }
        card.querySelector('.open-video-btn').addEventListener('click', (e) => {
            e.stopPropagation();
            window.open(entry.url, '_blank', 'noopener,noreferrer');
        });
        card.querySelector('.download-btn').addEventListener('click', (e) => { e.stopPropagation(); downloadFile(entry.url, `KreateVideo-${Date.now()}.mp4`); });
        if (isPrepend) galleryGrid.prepend(card); else galleryGrid.appendChild(card);
    };

    let historyUnsubscribe = null;
    let historyUser = '';
    let legacyHistory = [];
    let currentHistory = [];
    const renderHistory = () => {
        if (!auth.currentUser || auth.currentUser.uid !== historyUser) return;
        container.querySelectorAll('[id^="card-"]').forEach(card => card.remove());
        recentVideoHistory([...legacyHistory, ...currentHistory]).forEach(entry => renderCard(entry));
    };
    const authUnsubscribe = onAuthStateChanged(auth, (user) => {
        historyUnsubscribe?.();
        historyUser = user?.uid || '';
        legacyHistory = []; currentHistory = [];
        container.querySelectorAll('[id^="card-"]').forEach(card => card.remove());
        if (!user) return;
        const base = ['artifacts', APP_ID, 'public', 'data', 'users', user.uid];
        // Use the owner's existing media collection; old video-only records remain readable.
        historyUnsubscribe = onSnapshot(query(collection(db, ...base, 'generations'), orderBy('createdAt', 'desc'), limit(100)), snap => {
            if (historyUser !== user.uid) return;
            currentHistory = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            renderHistory();
        }, err => console.error('[VideoStudio] Historial:', err));
        getDocs(query(collection(db, ...base, 'video_generations'), orderBy('createdAt', 'desc'), limit(20))).then(snap => {
            if (historyUser !== user.uid) return;
            legacyHistory = snap.docs.map(d => ({ id: d.id, ...d.data(), type: 'video' }));
            renderHistory();
        }).catch(err => { if (err.code !== 'permission-denied') console.warn('[VideoStudio] Historial anterior:', err); });
    });
    let mounted = false;
    const historyObserver = new MutationObserver(() => {
        if (container.isConnected) mounted = true;
        else if (mounted) { historyUnsubscribe?.(); authUnsubscribe(); historyObserver.disconnect(); }
    });
    historyObserver.observe(document.body, { childList: true, subtree: true });

    // GENERACIÓN
    async function handleGenerate() {
        if (uploading25) return;
        let generationTaskRef = null;
        let initialRequestId  = null;
        const promptText  = textarea.value.trim();
        const currentMode = getCurrentMode();
        const finalApiId  = getApiId(selectedUiId, currentMode);
        const cost        = getVideoCost(finalApiId, selectedDuration, selectedQuality, references25);
        const generationSettings = {
            duration: currentMode === 'edit' ? references25.find(ref => ref.kind === 'video')?.duration : selectedDuration,
            quality: isVideo25(selectedUiId) ? '480p' : selectedQuality,
            aspect_ratio: currentMode === 'edit' ? 'adaptive' : selectedAr,
            model: selectedModelName,
        };

        if (!auth?.currentUser) {
            if (typeof AuthModal === 'function') return AuthModal(() => handleGenerate());
            return alert('Debes iniciar sesión.');
        }
        const generationUser = auth.currentUser;
        if (isVideo25(selectedUiId) && !promptText) return alert('Escribe un prompt para generar el vídeo.');
        if (isVideo25(selectedUiId)) {
            const limits = video25ReferenceLimits(selectedUiId === 'kreate-25-flash' ? 'flash' : 'standard', currentMode === 'edit');
            if (Object.entries(limits).some(([kind, maximum]) => references25.filter(ref => ref.kind === kind).length > maximum)) return alert('Demasiadas referencias para este modelo o modo. Elimina las sobrantes antes de generar.');
            if (currentMode === 'edit' && references25.filter(ref => ref.kind === 'video').length !== 1) return alert('Añade un único vídeo original para editar.');
            if (currentMode === 'edit' && references25.find(ref => ref.kind === 'video').duration < 4) return alert('Para editar, usa un vídeo de entre 4 y 30 segundos.');
        }
        if (['seedance-v2.0-t2v','veo3.1-fast-text-to-video','kling-v3.0-std-motion-control'].includes(finalApiId) && !promptText)
            return alert('Escribe un prompt para generar el vídeo.');
        if (finalApiId === 'seedance-2-vip-image-to-video-fast' && !imageReferences.length && !uploadedImageUrl)
            return alert('Sube una o varias imágenes de referencia primero.');
        if (finalApiId === 'veo3.1-lite-image-to-video' && !uploadedImageUrl)
            return alert('Sube una imagen de referencia para KreateVideo Fast I2V.');
        if (finalApiId === 'seedance-2.0-omni-reference-480p' && !uploadedVideoUrl)
            return alert('Sube un vídeo de referencia primero.');
        if (finalApiId === 'sd-2-vip-extend' && !lastGenerationId)
            return alert('No hay vídeo anterior para extender.');

        // Saldo verificado por el backend

        galleryHeader.classList.remove('hidden');
        const params      = buildVideoParams({ finalApiId, promptText, selectedAr, selectedDuration, selectedQuality, uploadedImageUrl, imageReferences, uploadedVideoUrl, lastGenerationId, references25 });
        const cleanPrompt = isVideo25(selectedUiId) ? String(params.prompt || promptText || '').trim() : String(params.prompt || promptText || '').replace(/@image\d/g,'').replace(/@video\d/g,'').trim();

        const loadingCard = document.createElement('div');
        loadingCard.className = 'relative aspect-video rounded-xl md:rounded-2xl overflow-hidden bg-white/5 border border-white/10 flex flex-col items-center justify-center';
        loadingCard.innerHTML = `
            <style>@keyframes spin{to{transform:rotate(360deg)}}</style>
            <div class="absolute inset-0 animate-pulse" style="background:linear-gradient(135deg,#3b82f608,#f59e0b08)"></div>
            <div class="z-10 flex flex-col items-center gap-3">
                <div style="width:36px;height:36px;border:3px solid #f59e0b33;border-top-color:#f59e0b;border-radius:50%;animation:spin 1s linear infinite"></div>
                <span class="status-text" style="font-size:12px;font-weight:700;color:#f59e0b">Enviando petición...</span>
            </div>
            <div class="absolute bottom-3 left-3 right-3" style="font-size:9px;text-align:center;color:#444;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical">${cleanPrompt || 'Procesando...'}</div>
        `;
        galleryGrid.prepend(loadingCard);
        const statusText = loadingCard.querySelector('.status-text');
        textarea.value = ''; textarea.style.height = 'auto';

        try {
            const token     = await generationUser.getIdToken();
            const videoRoute = API_TO_ROUTE[finalApiId] || `generate/video/standard`;
            const req        = await fetch(`/api/v1/${videoRoute}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify(params)
            });
            if (!req.ok) { const t = await req.text(); throw new Error(`Error (${req.status}): ${t.slice(0,200)}`); }

            let res = await req.json();

            // Guardar task en cola global
            initialRequestId = res.request_id || res.id || res.output?.id || null;
            if (initialRequestId && auth.currentUser) {
                generationTaskRef = await saveGenerationTask({
                    type:      'video',
                    endpoint:  videoRoute,
                    requestId: initialRequestId,
                    prompt:    cleanPrompt,
                    userId:    generationUser.uid,
                    settings:  generationSettings,
                }).catch(() => null);
            }

            const pollRequestId = initialRequestId;
            if (pollRequestId && !extractVideoUrl(res)) {
                statusText.textContent = 'Renderizando (1-3 min)...';
                let attempts = 0;
                while (attempts < 150) {
                    await new Promise(r => setTimeout(r, 2000));
                    attempts++;
                    try {
                        if (auth.currentUser?.uid !== generationUser.uid) throw new Error('La sesión ha cambiado. La generación se recuperará en tu cuenta.');
                        const pollToken = await generationUser.getIdToken();
                        const poll = await fetch(`/api/v1/predictions/${pollRequestId}/result`, { headers: { 'Authorization': `Bearer ${pollToken}` } });
                        if (!poll.ok) { if (poll.status >= 500) continue; throw new Error(`Poll ${poll.status}`); }
                        const p = await poll.json();
                        if (extractVideoUrl(p)) { res = p; break; }
                        const st = (p.status || p.output?.status || '').toLowerCase();
                        if (st === 'failed' || st === 'error') throw new Error(p.error || 'La generación falló.');
                    } catch (pe) { if (attempts >= 150) throw pe; }
                    const e = attempts * 2;
                    statusText.textContent = `Renderizando... ${Math.floor(e/60)}min ${e%60}s`;
                }
            }

            const finalUrl = extractVideoUrl(res);
            if (!finalUrl) throw new Error('No se recibió URL del vídeo.');

            // Créditos descontados por el backend

            const rid = initialRequestId || res.request_id || res.output?.id || res.id || null;
            const entryData = { url: finalUrl, prompt: cleanPrompt || 'Vídeo generado', ...generationSettings, type: 'video', request_id: rid, muapi_request_id: rid, createdAt: serverTimestamp() };
            const record = generationHistoryRecord({ id: generationTaskRef?.id || rid || String(Date.now()), type: 'video', request_id: rid, prompt: cleanPrompt, settings: generationSettings }, finalUrl);
            const realId = record.id;
            if (auth.currentUser?.uid !== generationUser.uid) throw new Error('La sesión ha cambiado. Vuelve a tu cuenta para recuperar el vídeo.');
            await setDoc(doc(db,'artifacts',APP_ID,'public','data','users',generationUser.uid,'generations',realId), { ...record.data, createdAt: serverTimestamp() }, { merge: true });
            if (generationTaskRef) await updateDoc(generationTaskRef, { status: 'completed', result_url: finalUrl, generation_id: realId, updatedAt: serverTimestamp() });

            loadingCard.remove();
            renderCard({ id: realId, ...entryData }, true);
            if (finalApiId === 'sd-2-vip-extend') { lastGenerationId = null; selectedUiId = 'kreate-2'; selectedModelName = 'KreateVideo 2'; }

        } catch (err) {
            console.error('[VideoStudio] Error:', err);
            loadingCard.innerHTML = `
                <div class="absolute inset-0" style="background:#ef444411"></div>
                <div class="z-10 flex flex-col items-center gap-2 p-4 text-center">
                    <span style="font-size:20px">⚠️</span>
                    <span style="font-size:10px;font-weight:700;color:#f87171">Error al generar</span>
                    <span style="font-size:8px;color:#666;word-break:break-word;max-width:100%">${String(err.message||'').slice(0,120)}</span>
                    <button onclick="this.closest('[id^=card]').remove()" style="margin-top:4px;background:#ffffff11;border:1px solid #ffffff22;border-radius:8px;padding:4px 10px;font-size:9px;color:#fff;cursor:pointer">Cerrar</button>
                </div>
            `;
        }
        updateControlsForModel();
    }

    generateBtn.addEventListener('click', (e) => { e.stopPropagation(); handleGenerate(); });

    // Añadir keyframes spin al documento
    if (!document.querySelector('#kreate-spin-style')) {
        const s = document.createElement('style');
        s.id = 'kreate-spin-style';
        s.textContent = '@keyframes spin{to{transform:rotate(360deg)}}';
        document.head.appendChild(s);
    }

    try {
        const transferRaw = sessionStorage.getItem('kreateia:video-reference');
        sessionStorage.removeItem('kreateia:video-reference');

        if (transferRaw) {
            const transfer = JSON.parse(transferRaw);
            const isRecent = Date.now() - Number(transfer.createdAt || 0) < 5 * 60 * 1000;

            if (isRecent && transfer.url) {
                references25.push({kind:'image',url:transfer.url,name:'Imagen de tus creaciones',duration:0});
                textarea.placeholder = 'Describe cómo quieres animar @image1...';
            }
        }
    } catch (error) {
        console.warn('[KreateVideo] No se pudo cargar la imagen transferida:', error.message);
    }

    updateControlsForModel();
    return container;
}
