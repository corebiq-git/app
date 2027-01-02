import test from 'node:test';
import assert from 'node:assert/strict';
import { careExitDelta } from '../js/care-exit.mjs';
const base='https://app.corebiq.com/p1/';
test('fresh PWA and browser release the synthetic guard even with only two entries',()=>{
    assert.equal(careExitDelta(undefined,2,base,true),-1);
    assert.equal(careExitDelta(undefined,2,base,false),-1);
});
test('browser history can leave the app; standalone avoids reopening internal login',()=>{
    assert.equal(careExitDelta(undefined,4,base,false),-2);
    assert.equal(careExitDelta(undefined,4,base,true),-1);
    const nav={currentEntry:{index:3},entries:()=>[{url:'https://app.corebiq.com/'},{url:base+'login.html'},{url:base+'index.html'},{url:base+'index.html'}]};
    assert.equal(careExitDelta(nav,4,base,false),-3);
    const internal={currentEntry:{index:2},entries:()=>[{url:base+'login.html'},{url:base+'index.html'},{url:base+'index.html'}]};
    assert.equal(careExitDelta(internal,3,base,true),-1);
});
test('no earlier history does not request an invalid traversal',()=>{
    assert.equal(careExitDelta(undefined,1,base,false),0);
});
