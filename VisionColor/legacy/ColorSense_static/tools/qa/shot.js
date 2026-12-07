const { chromium } = require('playwright');
const out = process.argv[2], only = process.argv[3];
(async () => {
  const b = await chromium.launch();
  const vps = [['desktop',{width:1440,height:900}],['mobile',{width:375,height:812}]];
  for (const [name, vp] of vps) {
    const ctx = await b.newContext({viewport: vp, deviceScaleFactor: 2});
    const p = await ctx.newPage();
    const errs=[]; p.on('console', m=>(m.type()==='error'||m.type()==='warning')&&errs.push(m.text())); p.on('pageerror',e=>errs.push('PAGEERR '+e.message));
    for (const pg of ['index','informasi']) {
      if (only && only!==pg) continue;
      await p.goto('http://localhost:8090/'+pg+'.html',{waitUntil:'load'});
      await p.waitForTimeout(1200);
      await p.screenshot({path:`${out}/${pg}-${name}-fold.png`});
      const h = await p.evaluate(()=>document.body.scrollHeight);
      for (let y=0;y<h;y+=400){ await p.mouse.wheel(0,400); await p.waitForTimeout(120); }
      await p.waitForTimeout(1200);
      await p.evaluate(()=>window.scrollTo(0,0)); await p.waitForTimeout(800);
      await p.screenshot({path:`${out}/${pg}-${name}-full.png`, fullPage:true});
      const ow = await p.evaluate(()=>document.documentElement.scrollWidth - innerWidth);
      console.log(pg,name,'overflowX',ow,'height',h);
    }
    console.log(name,'console',JSON.stringify(errs));
    await ctx.close();
  }
  await b.close();
})();
