import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequest} from '../functions/api/kreateedit/[[path]].js';
const id='00000000-0000-4000-8000-000000000001';
function serve(object,headers={}) {
    return onRequest({params:{path:['file','qa',id]},env:{KREATEEDIT_MEDIA:{get:async()=>object}},request:new Request(`https://test/api/kreateedit/file/qa/${id}`,{headers})});
}
const metadata={size:10,httpEtag:'"same"',writeHttpMetadata:headers=>headers.set('Content-Type','video/mp4')};
test('R2 conditional cache hits never become successful empty video files',async()=>{
    const response=await serve(metadata,{'If-None-Match':'"same"'});
    assert.equal(response.status,304);assert.equal(await response.text(),'');assert.equal(response.headers.get('ETag'),'"same"');
    assert.equal((await serve(metadata,{'If-Match':'"different"'})).status,412);
});
test('full and ranged media responses expose their actual byte length',async()=>{
    let response=await serve({...metadata,body:'0123456789'});
    assert.equal(response.status,200);assert.equal(response.headers.get('Content-Length'),'10');assert.equal(await response.text(),'0123456789');
    response=await serve({...metadata,body:'234',range:{offset:2,length:3}});
    assert.equal(response.status,206);assert.equal(response.headers.get('Content-Range'),'bytes 2-4/10');assert.equal(response.headers.get('Content-Length'),'3');
    response=await serve({...metadata,body:'789',range:{suffix:3}});
    assert.equal(response.headers.get('Content-Range'),'bytes 7-9/10');
    assert.equal((await serve(null)).status,404);
});
