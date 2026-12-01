import test from 'node:test';
import assert from 'node:assert/strict';
import {fetchExportMedia,exportDecoderSlots,editorMediaUrl} from '../public/kreateedit/export-media-v1.mjs';

test('editor media stays on the visible domain behind the Pages proxy',()=>{
    const path='/api/kreateedit/file/user/00000000-0000-4000-8000-000000000001';
    assert.equal(editorMediaUrl('https://academyv2-6ed.pages.dev'+path,'https://kreateia.com'),'https://kreateia.com'+path);
    assert.equal(editorMediaUrl('https://hash.academyv2.pages.dev'+path,'https://www.kreateia.com'),'https://www.kreateia.com'+path);
    assert.equal(editorMediaUrl(path,'https://kreateia.com'),'https://kreateia.com'+path);
    assert.equal(editorMediaUrl('https://external.example'+path,'https://kreateia.com'),'https://external.example'+path);
    assert.equal(editorMediaUrl('blob:https://kreateia.com/example','https://kreateia.com'),'blob:https://kreateia.com/example');
});

test('download retries transient failures and returns the full original bytes',async()=>{
    const original=globalThis.fetch;let calls=0;
    globalThis.fetch=async(_,options)=>{assert.equal(options.cache,'no-store');assert.equal(options.headers,undefined);return ++calls===1?new Response('failed',{status:503}):new Response('valid-media-bytes');};
    try {assert.equal(await (await fetchExportMedia({url:'https://test/file',name:'test.mp4'})).text(),'valid-media-bytes');assert.equal(calls,2);}finally{globalThis.fetch=original;}
});

test('full-range 206 media is accepted only when every byte is received',async()=>{
    const original=globalThis.fetch;
    try{
        globalThis.fetch=async()=>new Response('1234567890',{status:206,headers:{'Content-Range':'bytes 0-9/10'}});
        assert.equal((await fetchExportMedia({url:'https://test/file',name:'test.mp4'})).size,10);
        globalThis.fetch=async()=>new Response('12345',{status:206,headers:{'Content-Range':'bytes 0-9/10'}});
        await assert.rejects(fetchExportMedia({url:'https://test/file',name:'test.mp4'}),/incompleta/);
        globalThis.fetch=async()=>new Response('67890',{status:206,headers:{'Content-Range':'bytes 5-9/10'}});
        await assert.rejects(fetchExportMedia({url:'https://test/file',name:'test.mp4'}),/incompleta/);
    }finally{globalThis.fetch=original;}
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
