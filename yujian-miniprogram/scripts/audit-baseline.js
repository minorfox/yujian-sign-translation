// Original six baseline scenarios, with post-fix acceptance expectations.
// No network, media, or real WeChat storage.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert/strict');
const root = path.resolve(__dirname, '..');
function harness(config, response) {
  const store = { yujian_runtime_config_v1: config };
  const events = { uploads: 0, requests: 0, notices: [] };
  const wx = {
    getStorageSync: k => store[k], setStorageSync: (k,v) => { store[k]=v; },
    showToast: o => events.notices.push(o.title), vibrateShort() {},
    uploadFile: o => { events.uploads++; if (response === 'offline') o.fail({errMsg:'test offline'}); else o.success(response); },
    request: () => { events.requests++; }
  };
  const cache = {};
  function load(file) {
    if (cache[file]) return cache[file];
    const module = {exports:{}};
    vm.runInNewContext(fs.readFileSync(file,'utf8'), {
      module, exports: module.exports, wx,
      require: p => load(path.resolve(path.dirname(file),p+'.js')),
      console: {log(){},warn(){},error(){}},
    }, {filename:file});
    return cache[file] = module.exports;
  }
  let page;
  const file = path.join(root,'pages/analysis_result/analysis_result.js');
  vm.runInNewContext(fs.readFileSync(file,'utf8'), {
    Page: p => {page=p;}, wx, setTimeout: f => f(),
    require: p => load(path.resolve(path.dirname(file),p+'.js')),
    console: {log(){},warn(){},error(){}}
  }, {filename:file});
  page.data = {...page.data};
  page.data.videoPath = 'synthetic.mp4';
  page.setData = values => Object.assign(page.data,values);
  return {page,events,load};
}
const findings = [];
function probe(name, fn) { fn(); findings.push(name); }
probe('DEMO: different synthetic paths produce identical text; zero network calls', () => {
  const outputs = ['synthetic-a.mp4','synthetic-b.mp4'].map(videoPath => {
    const h=harness({demoMode:true}); h.page.data.videoPath=videoPath;
    h.page.callSignLanguageTranslation();
    assert.equal(h.events.uploads+h.events.requests,0);
    return h.page.data.chatTexts;
  });
  assert.ok(outputs[0]); assert.equal(outputs[0],outputs[1]);
});
probe('Missing service: explicit error, no demo fallback; processing ends', () => {
  const h=harness({demoMode:false}); h.page.callSignLanguageTranslation();
  assert.equal(h.events.uploads,0); assert.equal(h.page.data.chatTexts,'');
  assert.ok(h.events.notices.length); assert.equal(h.page.data.progress,0);
  assert.equal(h.page.data.recognitionState,'error');
});
probe('Network failure: explicit notice, no demo fallback', () => {
  const h=harness({demoMode:false,apiBase:'https://service.invalid'},'offline');
  h.page.callSignLanguageTranslation(); assert.equal(h.events.uploads,1);
  assert.equal(h.page.data.chatTexts,''); assert.ok(h.events.notices.length);
});
probe('Invalid JSON: explicit notice, no demo fallback', () => {
  const h=harness({demoMode:false,apiBase:'https://service.invalid'},{statusCode:200,data:'not json'});
  h.page.callSignLanguageTranslation(); assert.equal(h.page.data.chatTexts,'');
  assert.ok(h.events.notices.length);
});
probe('FIX verified: HTTP 500 success-shaped body rejected without TTS', () => {
  const h=harness({demoMode:false,apiBase:'https://service.invalid'}, {statusCode:500,data:JSON.stringify({success:true,text:'synthetic result'})});
  h.page.callSignLanguageTranslation(); assert.equal(h.page.data.chatTexts,'');
  assert.equal(h.page.data.recognitionState,'error');
  assert.equal(h.events.requests,0);
});
probe('FIX verified: non-HTTPS service mode rejected by config storage', () => {
  const h=harness({}); const runtime=h.load(path.join(root,'utils/runtime-config.js'));
  assert.throws(()=>runtime.saveConfig({demoMode:false,apiBase:'http://service.invalid',smplBase:'http://service.invalid'}));
});
console.log(JSON.stringify({scope:'Isolated JS baseline, not device/model validation',probes:findings.length,findings},null,2));
