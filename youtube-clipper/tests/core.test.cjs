const test=require('node:test'), assert=require('node:assert/strict');
const c=require('../extension/core.js');
test('time codes round-trip and carry minutes',()=>{for(const t of [0,.1,59.95,60,123.4,3600,7234.5])assert.ok(Math.abs(c.parse(c.format(t))-t)<.051);assert.equal(c.format(59.96),'00:59.960');});
test('malformed and non-finite time input rejected',()=>{for(const t of ['-2','1:99','hello','1:2:3:4','Infinity'])assert.ok(Number.isNaN(c.parse(t)));assert.equal(c.parse('1:02:03.4'),3723.4);});
test('range limits prevent crossing, overruns and excessive downloads',()=>{assert.ok(c.range(3,3.1,10));for(const args of [[-1,2,4],[3,2,4],[0,11,10],[0,601,700],[NaN,3,4]])assert.equal(c.range(...args),false);});
test('watch route detection handles YouTube navigation',()=>{assert.equal(c.videoId('https://www.youtube.com/watch?v=aqz-KE-bpKQ&t=20'),'aqz-KE-bpKQ');assert.equal(c.videoId('https://www.youtube.com/shorts/aqz-KE-bpKQ'),null);});
