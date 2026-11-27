const fs = require('fs');
const automator = require('miniprogram-automator');
(async () => {
  const mini = await automator.connect({wsEndpoint:'ws://127.0.0.1:9420'});
  try {
    const file = await mini.evaluate(() => {
      const p=wx.env.USER_DATA_PATH+'/invalid-test.mp4';
      wx.getFileSystemManager().writeFileSync(p,'invalid video','utf8'); return p;
    });
    const page=await mini.reLaunch('/pages/analysis_result/analysis_result?videoPath='+encodeURIComponent(file));
    for(let i=0;i<20;i++) { await page.waitFor(500); if(await page.data('recognitionState')==='error')break; }
    const data=await page.data();
    const passed=data.recognitionState==='error' && data.chatTexts==='' && data.demoMode===false;
    fs.writeFileSync('artifacts/miniprogram-integration/invalid-video.json',JSON.stringify({passed,data},null,2));
    if(!passed) throw Error('Invalid media was not rejected');
    console.log('PASS: actual corrupt video rejected with empty result and no demo fallback');
  } finally {mini.disconnect();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
