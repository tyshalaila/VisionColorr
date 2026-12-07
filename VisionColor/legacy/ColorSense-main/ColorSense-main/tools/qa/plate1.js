const { chromium } = require('playwright');
const H=()=>{const d=document.getElementById('plate-canvas').toDataURL();let h=0;for(let k=0;k<d.length;k++)h=(h*31+d.charCodeAt(k))|0;return h;};
(async()=>{const b=await chromium.launch(process.env.HTTPS_PROXY ? {proxy:{server:process.env.HTTPS_PROXY,bypass:'localhost,127.0.0.1'}} : {});const p=await b.newPage();
await p.goto('http://localhost:8081/index.html',{waitUntil:'networkidle'});await p.waitForTimeout(1500);
const first=await p.evaluate(H);
const fontAtLoad=await p.evaluate(()=>document.fonts.check('700 230px Inter'));
for(let i=0;i<6;i++){await p.locator('#plate-options label').first().click();await p.click('#plate-next');}
await p.waitForTimeout(500);await p.click('#restart');await p.waitForTimeout(500);
console.log('old first draw',first,'old redraw after fonts',await p.evaluate(H),'Inter700 loaded now',fontAtLoad);
const q=await b.newPage();await q.goto('http://localhost:8090/index.html',{waitUntil:'networkidle'});await q.waitForTimeout(1500);console.log('new',await q.evaluate(H));
await b.close();})();
