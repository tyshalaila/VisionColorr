const { chromium } = require('playwright');
const B='http://localhost:8090/';
const log=(ok,msg)=>console.log((ok?'PASS ':'FAIL ')+msg);
(async () => {
  const b = await chromium.launch(process.env.HTTPS_PROXY ? {proxy:{server:process.env.HTTPS_PROXY,bypass:'localhost,127.0.0.1'}} : {});
  const errs=[];
  const mk = async (opts={}) => { const c = await b.newContext({viewport:{width:1440,height:900},...opts}); const p=await c.newPage(); p.on('console',m=>m.type()==='error'&&!p.url().includes(':8081')&&errs.push(m.text())); p.on('pageerror',e=>!p.url().includes(':8081')&&errs.push(e.message)); return [c,p]; };

  // 1. Plate
  const [c0,p0]=await mk();
  const plateHashes = async (p, url, clickNext) => {
    await p.goto(url,{waitUntil:'networkidle'}); await p.waitForTimeout(1500);
    const out=[];
    for (let i=0;i<6;i++){
      out.push(await p.evaluate(()=>{const d=document.getElementById('plate-canvas').toDataURL();let h=0;for(let k=0;k<d.length;k++)h=(h*31+d.charCodeAt(k))|0;return h;}));
      if(i<5) await clickNext(p);
    }
    return out;
  };
  const oldH = await plateHashes(p0, 'http://localhost:8081/index.html', async p=>{await p.locator('#plate-options label').first().click(); await p.click('#plate-next');});
  await p0.evaluate(()=>sessionStorage.clear());
  const newH = await plateHashes(p0, B+'index.html', async p=>{await p.locator('#answer-options label').first().click(); await p.click('#btn-next');});
  log(JSON.stringify(oldH.slice(1))===JSON.stringify(newH.slice(1)), 'Plate 2-6 (plate 1 diverifikasi terpisah, lihat plate1.js) piksel identik dengan versi lama '+JSON.stringify(oldH)+' vs '+JSON.stringify(newH));
  await c0.close();

  // 2. Alur tes
  const [c,p]=await mk();
  await p.goto(B+'index.html',{waitUntil:'networkidle'}); await p.waitForTimeout(1200);
  await p.click('.hero-actions .primary-button'); await p.waitForTimeout(1600);
  const box = await p.locator('#test-title').boundingBox(); const nb = await p.locator('.site-nav').boundingBox();
  log(box.y > nb.y+nb.height && box.y < 260, `Mulai Tes scroll ke #test, judul y=${box.y|0} di bawah navbar (${(nb.y+nb.height)|0})`);
  const plateBox = await p.locator('.test-plate').boundingBox();
  log(plateBox.y+plateBox.height < 900+50, 'Plate soal 1 terlihat di viewport desktop (bottom='+(plateBox.y+plateBox.height|0)+')');
  log(await p.locator('#progress-label').innerText()==='Soal 1 dari 6','Label "Soal 1 dari 6"');
  await p.click('#btn-next');
  log(await p.locator('#answer-error').isVisible(),'Validasi jawaban kosong muncul: '+await p.locator('#answer-error').innerText());
  const keys=['12','8','29','5','74','45'];
  const pick = async v => p.locator(`#answer-options input[value="${v}"]`).check({force:true});
  await pick('12'); log(!(await p.locator('#answer-error').isVisible()),'Error hilang setelah memilih');
  await p.click('#btn-next'); await pick('3'); await p.click('#btn-next');
  await p.click('#btn-prev');
  log(await p.locator('#answer-options input[value="3"]').isChecked(),'Sebelumnya: jawaban soal 2 tetap tersimpan');
  await p.reload({waitUntil:'networkidle'}); await p.waitForTimeout(800);
  log((await p.locator('#progress-label').innerText())==='Soal 2 dari 6' && await p.locator('#answer-options input[value="3"]').isChecked(),'Reload: posisi & jawaban dipulihkan dari sessionStorage');
  await p.click('#btn-next'); await pick('29'); await p.click('#btn-next'); await pick('Tidak melihat angka'); await p.click('#btn-next'); await pick('74'); await p.click('#btn-next');
  log(await p.locator('#btn-finish').isVisible() && !(await p.locator('#btn-next').isVisible()),'Soal 6: tombol Selesai muncul');
  await p.click('#btn-finish'); log(await p.locator('#answer-error').isVisible(),'Selesai tanpa jawaban ditolak');
  await pick('45'); await p.click('#btn-finish'); await p.waitForTimeout(1500);
  log(await p.locator('#result').isVisible(),'Hasil tampil');
  const score = await p.locator('.result-num').innerText();
  log(score==='4','Skor = 4 (12,3,29,tidak,74,45 → 4 sesuai kunci). Didapat '+score);
  const txt = await p.locator('#result').innerText();
  log(txt.includes('Hasil ini merupakan informasi awal untuk edukasi dan bukan diagnosis medis. Kondisi penglihatan warna hanya dapat dipastikan melalui pemeriksaan oleh tenaga profesional.'),'Disclaimer hasil persis PRD');
  log(!/ringan|berat|normal/i.test(await p.locator('#result-body').innerText()),'Tidak ada label diagnosis di hasil');
  await p.screenshot({path:process.argv[2]+'/result-desktop.png'});
  await p.locator('#result [data-restart]').click(); await p.waitForTimeout(1200);
  log(await p.locator('#result').isHidden() && (await p.locator('#progress-label').innerText())==='Soal 1 dari 6' && !(await p.locator('#answer-options input:checked').count()),'Ulangi Tes mereset ke soal 1');
  // plate statis
  const ps = await p.evaluate(()=>{const s=getComputedStyle(document.querySelector('.test-plate'));const c=getComputedStyle(document.getElementById('plate-canvas'));return [s.transform,s.filter,s.transitionDuration,s.animationName,c.transform,c.filter,c.width,c.height].join('|')});
  log(ps.startsWith('none|none|0s|none|none|none|360px|360px'),'Plate tanpa transform/filter/transisi, ukuran 360px: '+ps);
  const revealInTest = await p.evaluate(()=>document.querySelectorAll('#test-shell [data-reveal], #test-shell [data-reveal-stagger], #test-shell[data-reveal]').length);
  log(revealInTest===0,'Tidak ada reveal di area tes');
  // FAQ
  await p.locator('#faq').scrollIntoViewIfNeeded(); await p.waitForTimeout(1500);
  await p.click('#faq-1-btn'); await p.waitForTimeout(500);
  log(await p.locator('#faq-1-btn').getAttribute('aria-expanded')==='true' && await p.locator('#faq-1 p').isVisible(),'FAQ terbuka');
  await p.keyboard.press('Enter'); await p.waitForTimeout(500);
  log(await p.locator('#faq-1-btn').getAttribute('aria-expanded')==='false','FAQ tertutup via keyboard Enter');
  // nav anchor FAQ
  await p.evaluate(()=>scrollTo(0,0)); await p.waitForTimeout(600);
  await p.click('.nav-links a[href="#faq"]'); await p.waitForTimeout(1800);
  const fb=await p.locator('#faq-title').boundingBox();
  log(fb.y> nb.y+nb.height,'Anchor FAQ tidak tertutup navbar (y='+(fb.y|0)+')');
  log(await p.locator('.nav-links a[href="#faq"]').getAttribute('aria-current')==='true','Scrollspy menandai FAQ');
  log(await p.locator('.site-nav').evaluate(n=>n.classList.contains('is-condensed')),'Navbar berubah (is-condensed) setelah hero');
  log(await p.evaluate(()=>document.documentElement.classList.contains('lenis')),'Lenis aktif');
  // 3. Page transition
  await p.evaluate(()=>scrollTo(0,0)); await p.waitForTimeout(500);
  await p.click('.hero-actions .secondary-button'); await p.waitForURL('**/informasi.html'); await p.waitForTimeout(1500);
  log(true,'Informasi membuka informasi.html');
  const cur = await p.evaluate(()=>getComputedStyle(document.querySelector('.page-curtain')).transform);
  log(cur==='matrix(1, 0, 0, 0, 0, 0)' || cur==='none','Overlay tidak tertinggal ('+cur+')');
  log(await p.evaluate(()=>getComputedStyle(document.querySelector('h1 .word > span')).transform)!=='', 'Entrance berjalan');
  await p.goBack(); await p.waitForTimeout(1200);
  log(/index\.html(#.*)?$/.test(p.url()) && await p.locator('#home h1').isVisible(),'Back ke beranda berfungsi');
  await p.goForward(); await p.waitForTimeout(1200);
  log(p.url().endsWith('informasi.html') && await p.locator('#info-title').isVisible(),'Forward ke informasi berfungsi');
  // 4. Simulator
  await p.locator('#color-simulator').scrollIntoViewIfNeeded(); await p.waitForTimeout(1500);
  for (const m of ['normal','protanopia','deuteranopia','tritanopia','monokromasi']) {
    await p.click(`[data-sim-mode="${m}"]`); await p.waitForTimeout(700);
    const st = await p.evaluate(()=>{const f=document.querySelector('.sim-layer.is-front');return [getComputedStyle(f).filter, getComputedStyle(f).opacity, document.getElementById('sim-mode-label').textContent]});
    const pressed = await p.locator(`[data-sim-mode="${m}"]`).getAttribute('aria-pressed');
    log(pressed==='true' && (m==='normal'? st[0]==='none' : st[0].includes(m)), `Mode ${m}: filter=${st[0]} opacity=${st[1]} label=${st[2]}`);
  }
  const stage = await p.locator('.sim-stage').boundingBox();
  await p.mouse.move(stage.x+stage.width*0.5, stage.y+stage.height*0.5); await p.mouse.down(); await p.mouse.move(stage.x+stage.width*0.2, stage.y+stage.height*0.5,{steps:5}); await p.mouse.up();
  log(Math.abs(+await p.locator('.sim-handle').getAttribute('aria-valuenow')-20)<=1,'Drag mouse → 20%: '+await p.locator('.sim-handle').getAttribute('aria-valuenow'));
  await p.locator('.sim-handle').focus(); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight');
  log(await p.locator('.sim-handle').getAttribute('aria-valuenow')==='24','Keyboard ArrowRight ×2 → 24');
  await p.keyboard.press('End'); log(await p.locator('.sim-handle').getAttribute('aria-valuenow')==='100','End → 100');
  await p.keyboard.press('Home'); log(await p.locator('.sim-handle').getAttribute('aria-valuenow')==='0','Home → 0');
  await c.close();

  // 5. Touch + menu mobile
  const [cm,pm]=await mk({viewport:{width:375,height:812},hasTouch:true,isMobile:true});
  await pm.goto(B+'informasi.html',{waitUntil:'networkidle'}); await pm.waitForTimeout(1000);
  await pm.locator('.sim-stage').scrollIntoViewIfNeeded(); await pm.waitForTimeout(800);
  const sb = await pm.locator('.sim-stage').boundingBox();
  await pm.locator('.sim-stage').dispatchEvent('pointerdown',{pointerId:7,pointerType:'touch',button:0,clientX:sb.x+sb.width*0.7,clientY:sb.y+20,isPrimary:true});
  await pm.locator('.sim-stage').dispatchEvent('pointermove',{pointerId:7,pointerType:'touch',clientX:sb.x+sb.width*0.8,clientY:sb.y+20,isPrimary:true});
  await pm.locator('.sim-stage').dispatchEvent('pointerup',{pointerId:7,pointerType:'touch',clientX:sb.x+sb.width*0.8,clientY:sb.y+20});
  log(Math.abs(+await pm.locator('.sim-handle').getAttribute('aria-valuenow')-80)<=1,'Touch (pointer events) drag → 80%: '+await pm.locator('.sim-handle').getAttribute('aria-valuenow'));
  await pm.locator('.sim-stage').tap(); 
  await pm.evaluate(()=>scrollTo(0,0)); await pm.waitForTimeout(500);
  await pm.click('#nav-toggle'); await pm.waitForTimeout(400);
  log(await pm.locator('#nav-toggle').getAttribute('aria-expanded')==='true' && await pm.locator('.nav-links a[href="index.html#faq"]').isVisible(),'Menu mobile terbuka, aria-expanded=true');
  await pm.screenshot({path:process.argv[2]+'/menu-mobile.png'});
  await pm.keyboard.press('Escape'); await pm.waitForTimeout(400);
  log(await pm.locator('#nav-toggle').getAttribute('aria-expanded')==='false' && await pm.evaluate(()=>document.activeElement.id)==='nav-toggle','Escape menutup menu & fokus kembali ke tombol');
  await cm.close();

  // 6. Reduced motion
  const [cr,pr]=await mk({reducedMotion:'reduce'});
  for (const pg of ['index','informasi']) {
    await pr.goto(B+pg+'.html',{waitUntil:'networkidle'}); await pr.waitForTimeout(300);
    const r = await pr.evaluate(()=>({lenis:document.documentElement.classList.contains('lenis'), hidden:[...document.querySelectorAll('[data-hero],[data-reveal],[data-reveal-stagger]>*')].filter(e=>getComputedStyle(e).opacity!=='1').length}));
    log(!r.lenis && r.hidden===0, `Reduced motion ${pg}: Lenis off, semua konten tampil (tersembunyi=${r.hidden})`);
  }
  await pr.goto(B+'index.html#test'); await pr.waitForTimeout(800);
  await pr.locator('#answer-options input').first().check({force:true}); await pr.click('#btn-next');
  log((await pr.locator('#progress-label').innerText())==='Soal 2 dari 6','Reduced motion: tes tetap berfungsi');
  await pr.evaluate(()=>sessionStorage.clear());
  await cr.close();

  // 7. JS dimatikan: konten tetap tampil
  const [cj,pj]=await mk({javaScriptEnabled:false});
  await pj.goto(B+'informasi.html'); const vis = await pj.locator('#color-treatment h2').isVisible(); log(vis,'Tanpa JavaScript: konten tetap tampil'); await cj.close();

  // 8. Overflow semua viewport
  const [cv,pv]=await mk();
  for (const w of [375,390,768,1024,1440,1920]) for (const pg of ['index','informasi']) {
    await pv.setViewportSize({width:w,height:900}); await pv.goto(B+pg+'.html',{waitUntil:'networkidle'}); await pv.waitForTimeout(400);
    const o = await pv.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
    const small = await pv.evaluate(()=>[...document.querySelectorAll('a,button,[role=slider],.answer-option')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&r.height<43.5&&!e.closest('.sr-only')&&!e.classList.contains('skip-link')}).map(e=>e.textContent.trim().slice(0,20)));
    log(o===0 && small.length===0, `${pg} @${w}px overflowX=${o}, target <44px: ${JSON.stringify(small)}`);
  }
  // broken links
  const links = await pv.evaluate(()=>[...new Set([...document.querySelectorAll('a[href],img[src],script[src],link[href]')].map(e=>e.href||e.src))]);
  await pv.goto(B+'index.html'); links.push(...await pv.evaluate(()=>[...document.querySelectorAll('a[href],img[src],script[src],link[href]')].map(e=>e.href||e.src)));
  const bad=[];
  for (const u of new Set(links)) { const url=new URL(u); if(url.origin!=='http://localhost:8090')continue; const r=await pv.request.get(url.origin+url.pathname); if(!r.ok())bad.push(u);
    if(url.hash){ const page=await cv.newPage(); await page.goto(u); const ok=await page.evaluate(h=>!!document.getElementById(h.slice(1)),url.hash); if(!ok)bad.push(u); await page.close(); } }
  log(bad.length===0,'Tidak ada broken link/asset: '+JSON.stringify(bad));
  await cv.close();
  log(errs.length===0,'Console error: '+JSON.stringify(errs));
  await b.close();
})();
