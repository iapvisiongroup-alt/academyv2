import test from 'node:test';
import assert from 'node:assert/strict';
import { visibleExportClip, exportGain } from '../public/kreateedit/exporter-v1.mjs';

const clips = [
    { id: 'upper', trackId: 'v1', timelineStart: 0, start: 0, end: 1 },
    { id: 'lower', trackId: 'v2', timelineStart: 0, start: 2, end: 5 },
    { id: 'later', trackId: 'v1', timelineStart: 4, start: 0, end: 1 },
];
test('export follows track priority, clip positions and empty gaps', () => {
    const tracks = [{ id: 'v1' }, { id: 'v2' }];
    assert.equal(visibleExportClip(clips, tracks, .5).id, 'upper');
    assert.equal(visibleExportClip(clips, tracks, 1.5).id, 'lower');
    assert.equal(visibleExportClip(clips, tracks, 3.5), null);
    assert.equal(visibleExportClip(clips, tracks, 4.5).id, 'later');
});
test('audio is mixed only during its timeline interval with volume and fades', () => {
    const clip = { timelineStart: 2, start: 1, end: 5, volume: .8, fadeIn: 1, fadeOut: 1 };
    assert.equal(exportGain(clip, 1), 0);
    assert.equal(exportGain(clip, 2), 0);
    assert.equal(exportGain(clip, 2.5), .4);
    assert.equal(exportGain(clip, 4), .8);
    assert.equal(exportGain(clip, 5.5), .4);
    assert.equal(exportGain(clip, 6), 0);
    assert.equal(exportGain({ ...clip, muted: true }, 4), 0);
});
