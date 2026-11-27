// Behavioral regression tests. All media paths, storage and network responses are synthetic.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert/strict');
const root = path.resolve(__dirname, '..');
const validConfig = { demoMode: false, apiBase: 'https://service.invalid', smplBase: 'https://sign.invalid' };
const good = { statusCode: 200, data: JSON.stringify({ success: true, text: ' synthetic result ' }) };
let count = 0;
function test(name, run) { run(); count++; console.log('PASS ' + name); }
function harness(pageName, config = validConfig, platform = 'ios') {
  const store = { yujian_runtime_config_v1: { ...config } };
  const events = { uploads: [], requests: [], notices: [], timers: [], states: [], loading: false };
  const app = { globalData: { gifList: [] } };
  const wx = {
    getWindowInfo: () => ({statusBarHeight: 24}),
    getDeviceInfo: () => ({ platform }),
    getStorageSync: k => store[k], setStorageSync: (k, v) => { store[k] = v; },
    removeStorageSync: k => { delete store[k]; },
    showToast: o => events.notices.push(o.title), vibrateShort() {},
    showLoading: () => { events.loading = true; }, hideLoading: () => { events.loading = false; },
    uploadFile: o => { events.uploads.push(o); }, request: o => { events.requests.push(o); }
  };
  const cache = {};
  function load(file) {
    if (file.endsWith(path.join('i18n','index.js'))) return {i18n:{},t: x=>x};
    if (file.endsWith('settings-manager.js')) return {};
    if (cache[file]) return cache[file];
    const module = {exports:{}};
    vm.runInNewContext(fs.readFileSync(file,'utf8'), {
      module, exports: module.exports, wx,
      require: p => load(path.resolve(path.dirname(file), p+'.js')),
      console: {log(){},warn(){},error(){}}
    }, {filename:file});
    return cache[file] = module.exports;
  }
  let page;
  const file = path.join(root, 'pages', pageName, pageName+'.js');
  vm.runInNewContext(fs.readFileSync(file,'utf8'), {
    Page: p => {page=p;}, wx, getApp: () => app,
    setTimeout: f => { events.timers.push(f); return events.timers.length; }, clearTimeout(){},
    require: p => load(path.resolve(path.dirname(file),p+'.js')),
    console: {log(){},warn(){},error(){}}
  }, {filename:file});
  page.data = {...page.data};
  page.setData = values => { Object.assign(page.data,values); if(values.recognitionState) events.states.push(values.recognitionState); };
  const field = pageName === 'home' ? 'currentOutput' : 'chatTexts';
  function start(video='synthetic.mp4') {
    if(pageName === 'home') page.recognizeSignLanguage(video);
    else {page.data.videoPath=video;page.callSignLanguageTranslation();}
  }
  return {page,events,store,load,start,field,flush:()=>{while(events.timers.length)events.timers.shift()();}};
}
for (const mediaPath of ['http://usr/test.mp4', 'http://usr/视频 & 100%.mp4', 'http://usr/literal%20.mp4']) {
  test('result decodes navigation path once: '+mediaPath,()=>{
    const h=harness('analysis_result');
    h.page.onLoad({videoPath:encodeURIComponent(mediaPath)});
    assert.equal(h.events.uploads[0].filePath,mediaPath);
  });
}
for (const pageName of ['home','analysis_result']) {
  function failure(h) {
    assert.equal(h.page.data.recognitionState,'error');
    assert.equal(h.page.data[h.field],'');
    assert.equal(h.events.requests.length,0);
    assert.equal(h.events.loading,false);
    assert.ok(h.events.notices.length);
    assert.ok(!h.events.notices.join(' ').includes('PRIVATE'));
    assert.equal(h.store.deafOutputHistory,undefined);
    if(pageName === 'analysis_result') assert.equal(h.page.data.progress,0);
  }
  for(const code of [400,401,403,404,500,502,503]) test(pageName+': rejects HTTP '+code,()=>{
    const h=harness(pageName);h.start();h.events.uploads[0].success({...good,statusCode:code});failure(h);
  });
  const payloads = ['not json','null','[]','false','123',JSON.stringify({success:false,message:'PRIVATE'}),
    JSON.stringify({success:true}),JSON.stringify({success:true,text:123}),
    JSON.stringify({success:true,text:'  '}),JSON.stringify({success:'true',text:'PRIVATE'})];
  for(let i=0;i<payloads.length;i++) test(pageName+': rejects invalid payload '+i,()=>{
    const h=harness(pageName);h.start();h.events.uploads[0].success({statusCode:200,data:payloads[i]});failure(h);
  });
  for(const error of ['offline','timeout','service unavailable']) test(pageName+': '+error,()=>{
    const h=harness(pageName);h.start();h.events.uploads[0].fail({errMsg:error+' PRIVATE'});failure(h);
  });
  for(const url of ['', 'http://service.invalid','ftp://service.invalid','https://','https://bad host',
    'https://user:secret@service.invalid','https://service.invalid?secret=x','https://service.invalid:99999']) {
    test(pageName+': blocks invalid stored URL '+url.replace(/secret/g,'redacted'),()=>{
      const h=harness(pageName,{...validConfig,apiBase:url});h.start();assert.equal(h.events.uploads.length,0);failure(h);
    });
  }
  test(pageName+': missing video blocked',()=>{const h=harness(pageName);h.start('');assert.equal(h.events.uploads.length,0);failure(h);});
  test(pageName+': retry clears stale output and recovers',()=>{
    const h=harness(pageName); h.page.data[h.field]='old demo result'; h.start();
    assert.equal(h.page.data[h.field],'');h.events.uploads[0].fail({});failure(h);
    h.start();assert.equal(h.page.data.recognitionState,'processing');h.events.uploads[1].success(good);
    assert.equal(h.page.data.recognitionState,'success');assert.equal(h.page.data[h.field],'synthetic result');
    assert.equal(h.events.loading,false);
    if(pageName==='analysis_result'){assert.equal(h.page.data.progress,100);assert.equal(h.events.requests.length,2);}
  });
  test(pageName+': demo preserves identity and has no network',()=>{
    const h=harness(pageName,{demoMode:true});h.start('a.mp4');h.flush();const first=h.page.data[h.field];
    h.start('b.mp4');h.flush();assert.equal(h.page.data[h.field],first);assert.ok(first);
    assert.equal(h.page.data.recognitionState,'demo');assert.equal(h.events.uploads.length+h.events.requests.length,0);
  });
  test(pageName+': late response cannot overwrite latest request',()=>{
    const h=harness(pageName);h.start();h.start();h.events.uploads[1].fail({});failure(h);
    h.events.uploads[0].success(good);failure(h);
  });
  test(pageName+': delayed demo cannot overwrite service failure',()=>{
    const h=harness(pageName,{demoMode:true});h.start();h.store.yujian_runtime_config_v1={...validConfig};
    h.start();h.events.uploads[0].fail({});h.flush();assert.equal(h.page.data.recognitionState,'error');assert.equal(h.page.data[h.field],'');
  });
  test(pageName+': unload invalidates response',()=>{
    const h=harness(pageName);h.start();h.page.onUnload();h.events.uploads[0].success(good);
    assert.equal(h.page.data[h.field],'');assert.equal(h.events.requests.length,0);
  });
}
const h = harness('analysis_result');
const runtime = h.load(path.join(root,'utils/runtime-config.js'));
for(const url of ['http://service.invalid','','javascript:alert(1)','https://bad host','https://a..b',
  'https://-bad.invalid','https://service.invalid:0','https://service.invalid#fragment','https://service.invalid/%zz']) {
  test('config rejects invalid service URL '+url,()=>{
    const old=h.store.yujian_runtime_config_v1;
    assert.throws(()=>runtime.saveConfig({...validConfig,apiBase:url}));assert.equal(h.store.yujian_runtime_config_v1,old);
  });
}
test('config normalizes valid HTTPS and retains mode',()=>{
  const result=runtime.saveConfig({...validConfig,apiBase:' https://service.invalid:443/api/ '});
  assert.equal(result.apiBase,'https://service.invalid:443/api');assert.equal(result.demoMode,false);
});
test('legacy invalid service can be disabled without enabling any request',()=>{
  runtime.saveConfig({demoMode:true,apiBase:'http://legacy.invalid',smplBase:''});
  assert.equal(runtime.isDemoMode(),true);
  assert.equal(h.load(path.join(root,'utils/api.js')).getApiBase(),'');
});
test('settings switch remains draft until valid save',()=>{
  const s=harness('settings',{demoMode:true,apiBase:'',smplBase:''});
  s.page.data.runtimeConfig={demoMode:true,apiBase:'',smplBase:''};
  s.page.onDemoModeChange({detail:{value:false}});assert.equal(s.store.yujian_runtime_config_v1.demoMode,true);
  s.page.saveRuntimeConfig();assert.equal(s.store.yujian_runtime_config_v1.demoMode,true);
  s.page.data.runtimeConfig={...validConfig};s.page.saveRuntimeConfig();assert.equal(s.store.yujian_runtime_config_v1.demoMode,false);
});
test('recognition works without a 3D service',()=>{
  const result=runtime.saveConfig({...validConfig,smplBase:''});
  assert.equal(result.smplBase,'');
  assert.equal(h.load(path.join(root,'utils/api.js')).getSmplBase(),'');
  assert.throws(()=>runtime.saveConfig({...validConfig,smplBase:'http://bad.invalid'}));
});
for (const platform of ['devtools','ios','android']) {
  test('loopback HTTP restricted by runtime '+platform,()=>{
    const local=harness('settings',validConfig,platform);
    const config=local.load(path.join(root,'utils/runtime-config.js'));
    for(const url of ['http://127.0.0.1:8000','http://localhost:8000/api']) {
      assert.equal(config.isValidServiceUrl(url),platform==='devtools');
    }
    for(const url of ['http://localhost.evil:8000','http://127.0.0.1@evil','http://192.168.1.2:8000',
      'http://127.0.0.1:0','http://127.0.0.1:65536','http://127.0.0.1:8000#x']) {
      assert.equal(config.isValidServiceUrl(url),false);
    }
  });
}
console.log(`PASS ${count} isolated behavioral checks; no real network/media/model/device validation.`);
