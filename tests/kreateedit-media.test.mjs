import test from 'node:test';
import assert from 'node:assert/strict';
import {fetchExportMedia,exportDecoderSlots} from '../public/kreateedit/export-media-v1.mjs';

test('download retries transient failures and returns the full original bytes',async()=>{
    const original=globalThis.fetch;let calls=0;
    globalThis.fetch=async(_,options)=>{assert.equal(options.cache,'no-store');assert.equal(options.headers,undefined);return ++calls===1?new Response('failed',{status:503}):new Response('valid-media-bytes');};
    try {assert.equal(await (await fetchExportMedia({url:'https://test/file',name:'test.mp4'})).text(),'valid-media-bytes');assert.equal(calls,2);}finally{globalThis.fetch=original;}
});

test('missing files, partial bodies, HTML and empty responses are not recorded as media',async()=>{
    const original=globalThis.fetch;
    try{
        for(const [body,status] of [['gone',404],['partial',206],['<!doctype html>error',200],['',200]]){
            globalThis.fetch=async()=>new Response(body,{status});
            await assert.rejects(fetchExportMedia({url:'https://test/file',name:'example.mp4'}),/example.mp4/);
        }
        const abort=new AbortController();abort.abort();
        await assert.rejects(fetchExportMedia({url:'https://test/file',name:'test'},abort.signal),{name:'AbortError'});
    }finally{globalThis.fetch=original;}
});

test('sequential cuts share decoders, overlaps and audio extraction stay independent',()=>{
    const assets=[{id:'one',type:'video'},{id:'two',type:'video'}];
    const clip=(id,assetId,time,end=2,kind='video')=>({id,assetId,timelineStart:time,start:0,end,kind});
    const slots=exportDecoderSlots([clip('a','one',0),clip('b','one',2),clip('c','one',1),clip('d','two',0),clip('e','two',1),clip('audio','one',0,2,'audio')],assets);
    assert.equal(slots.get('a'),slots.get('b'));
    assert.notEqual(slots.get('a'),slots.get('c'));
    assert.notEqual(slots.get('c'),slots.get('e'));
    assert.notEqual(slots.get('audio'),slots.get('a'));
});
