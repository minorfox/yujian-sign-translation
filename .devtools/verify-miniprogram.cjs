const fs = require('fs');
const path = require('path');
const automator = require('miniprogram-automator');
const root = path.resolve(__dirname, '..');
const out = path.join(root, 'artifacts', 'miniprogram-integration');
fs.mkdirSync(out, {recursive: true});
const report = {testedAt:new Date().toISOString(),qualityVerified:false};
let mini;
const timer = setTimeout(()=>{console.error('Integration timeout');process.exit(2)},90000);
(async()=>{
  mini = await automator.connect({wsEndpoint:'ws://127.0.0.1:9420'});
  report.initialPage = (await mini.currentPage())?.path;
  const settings = await mini.reLaunch('/pages/settings/settings');
  await settings.waitFor(1000);
  await settings.setData({runtimeConfig:{demoMode:false,apiBase:'http://127.0.0.1:8000',smplBase:''}});
  await settings.callMethod('saveRuntimeConfig');
  report.savedConfig = await mini.callWxMethod('getStorageSync','yujian_runtime_config_v1');
  if(report.savedConfig.demoMode !== false)throw Error('Service config was not saved');
  report.ready = await mini.callWxMethod('request',{url:'http://127.0.0.1:8000/ready',timeout:10000});
  const base64=fs.readFileSync(path.join(root,'artifacts/avatar-test/avatar-wave.mp4')).toString('base64');
  const filePath=await mini.evaluate(b64=>{
    const file=wx.env.USER_DATA_PATH+'/synthetic-avatar-test.mp4';
    wx.getFileSystemManager().writeFileSync(file,b64,'base64');
    return file;
  },base64);
  const page=await mini.reLaunch('/pages/analysis_result/analysis_result?videoPath='+encodeURIComponent(filePath));
  for(let i=0;i<45;i++){
    await page.waitFor(1000);
    const state=await page.data('recognitionState');
    if(state==='success'||state==='error'||state==='demo')break;
  }
  report.page=await page.data();
  if(report.page.recognitionState!=='success')throw Error('Recognition ended in '+report.page.recognitionState);
  report.status='passed';
  // Screenshot availability is separate from the actual recognition outcome.
  try {
    await mini.screenshot({path:path.join(out,'result.png')});
    report.screenshot='captured';
  } catch(e) { report.screenshot='unavailable'; report.screenshotError=e.message; }
})().catch(e=>{report.status='failed';report.error=e.message;process.exitCode=1}).finally(()=>{
  fs.writeFileSync(path.join(out,'result.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify(report));
  if(mini)mini.disconnect();
  clearTimeout(timer);
});
