import test from 'node:test';
import assert from 'node:assert/strict';
import {nextPreviewClip} from '../public/kreateedit/preview-player-v1.mjs';

test('preload respects layer priority and prepares the underlying clip at its resumed time', () => {
    const tracks=[{id:'upper'},{id:'lower'}];
    const clips=[{id:'base',trackId:'lower',timelineStart:0,start:3,end:9},{id:'overlay',trackId:'upper',timelineStart:2,start:0,end:2}];
    assert.deepEqual(nextPreviewClip(clips,tracks,0),{clip:clips[1],time:2});
    assert.deepEqual(nextPreviewClip(clips,tracks,2.1),{clip:clips[0],time:4});
    assert.equal(nextPreviewClip(clips,tracks,4.1),null);
});

test('preload skips hidden cuts and keeps genuine gaps in the montage', () => {
    const tracks=[{id:'upper'},{id:'lower'}];
    const clips=[{id:'a',trackId:'upper',timelineStart:0,start:0,end:4},{id:'hidden',trackId:'lower',timelineStart:1,start:0,end:1},{id:'b',trackId:'lower',timelineStart:6,start:0,end:2}];
    assert.deepEqual(nextPreviewClip(clips,tracks,0),{clip:clips[2],time:6});
});
