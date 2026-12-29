#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const puppeteer = require('puppeteer-core');

const ROOT = path.resolve(__dirname, '..');
const OUTPUT = path.join(ROOT, 'resources/app-store');
const BASE_URL = process.env.STORE_BASE_URL || 'http://localhost:8090';
const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const ONLY = process.argv.find(argument => argument.startsWith('--only='))?.slice(7);
const SCENES = [
  { id: 'home', file: '01-seven-games', title: ['YOUR FOOTBALL.', 'ALL IN ONE.'], sub: 'Seven games. One daily ritual.', color: '#c8f03c' },
  { id: 'tenable', file: '02-tenable', title: ['TEN ANSWERS.', 'FOUR LIVES.'], sub: 'How deep does your knowledge go?', color: '#3d8bff' },
  { id: '501', file: '03-501', title: ['501 TO ZERO.', 'NAME BY NAME.'], sub: 'Football knowledge. Darts precision.', color: '#ff4d5e' },
  { id: 'pointless', file: '04-pointless', title: ['THINK OBSCURE.', 'SCORE LOW.'], sub: 'Find the names nobody else thinks of.', color: '#a46bff' },
  { id: 'longshots', file: '05-longshots', title: ['GO FOR', 'THE LONGSHOT.'], sub: 'The rarer the name, the bigger the goal.', color: '#ff9f1c' },
  { id: 'tension', file: '06-tension', title: ['BEAT THE CLOCK.', 'DODGE THE KILLER.'], sub: '60 seconds. No room for a red card.', color: '#ff3d7f' },
  { id: 'backyourself', file: '07-back-yourself', title: ['BANK THE POINT.', 'OR BACK YOURSELF.'], sub: 'One more question. Worth the risk?', color: '#ffc83d' },
  { id: 'thirtyeight', file: '08-38-0', title: ['DRAFT YOUR XI.', 'CHASE 38-0.'], sub: 'Spin the eras. Build your dream team.', color: '#2ee67a' },
  { id: 'versus', file: '09-versus', title: ['SETTLE THE', 'GROUP CHAT.'], sub: 'Pass & play. Shared challenges. Leaderboards.', color: '#c8f03c' }
];
const FORMATS = [
  { name: 'mobile', viewport: { width: 440, height: 956, deviceScaleFactor: 3, isMobile: true }, upload: [1320, 2868], folder: 'iphone-6.9' },
  { name: 'ipad', viewport: { width: 1032, height: 1376, deviceScaleFactor: 2, isMobile: true }, upload: [2064, 2752], folder: 'ipad-13' }
];
const SCREENSHOT_SLOTS = [
  { name: 'mobile', folder: 'iphone-6.3', width: 1206, height: 2622, archive: 'iphone-screenshots-1206x2622.zip' },
  { name: 'ipad', folder: 'ipad-13', width: 2064, height: 2752, archive: 'ipad-screenshots-2064x2752.zip' }
];
const fonts = fs.readFileSync(path.join(ROOT, 'fonts.css'), 'utf8');
const icon = pathToFileURL(path.join(ROOT, 'assets/app-icon.svg')).href;
const exportsMade = [];

function html(body, css) {
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><style>' + fonts + '\n' +
    '*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden}body{font-family:Barlow,sans-serif;letter-spacing:0}' + css +
    '</style></head><body>' + body + '</body></html>';
}

function screenshotLayout(scene, source, kind, width, height, preview) {
  const tablet = kind === 'ipad';
  const baseWidth = tablet && !preview ? 1032 : 886;
  const scale = width / baseWidth;
  const baseHeight = height / scale;
  const nativeTablet = tablet && !preview;
  const frameWidth = nativeTablet ? 756 : tablet ? 786 : 704;
  const frameTop = nativeTablet ? 330 : tablet ? 490 : 386;
  const innerWidth = frameWidth - 24;
  const frameHeight = innerWidth * (tablet ? 4 / 3 : 956 / 440) + 24;
  const titleSize = nativeTablet ? 74 : 96;
  const footer = tablet && preview ? '<footer><strong>ONE MORE ROUND?</strong><span>Your football fix, every day.</span></footer>' : '';
  return html('<main class="stage"><div class="pitch-lines"><i></i><b></b></div><div class="brand"><img src="' + icon + '"><span>FOOTBALL ALL-IN-ONE</span></div>' +
    '<h1><span>' + scene.title[0] + '</span><em>' + scene.title[1] + '</em></h1><p class="sub">' + scene.sub + '</p>' +
    '<div class="device"><img class="capture" src="' + pathToFileURL(source).href + '"></div>' + footer +
    '<div class="index"><span>' + scene.file.slice(0, 2) + '</span><i></i><span>09</span></div></main>', `
    body{background:#07180f;color:#f1f7f2}
    .stage{position:relative;width:${baseWidth}px;height:${baseHeight}px;overflow:hidden;transform:scale(${scale});transform-origin:top left;background:repeating-linear-gradient(90deg,#0b2517 0 111px,#0d2b1b 111px 222px)}
    .stage::before{content:"";position:absolute;inset:0 auto 0 0;width:12px;background:${scene.color}}
    .pitch-lines{position:absolute;width:1100px;height:1760px;border:3px solid #244832;left:310px;top:570px;transform:rotate(-17deg);opacity:.65}
    .pitch-lines::before{content:"";position:absolute;left:0;right:0;top:50%;border-top:3px solid #244832}
    .pitch-lines i{position:absolute;left:330px;top:660px;width:440px;height:440px;border:3px solid #244832;border-radius:50%}
    .pitch-lines b{position:absolute;left:240px;top:0;width:620px;height:240px;border:3px solid #244832;border-top:0}
    .brand{position:absolute;left:60px;top:${nativeTablet ? 42 : 38}px;display:flex;align-items:center;gap:14px;font-size:${nativeTablet ? 21 : 22}px;font-weight:700}
    .brand img{width:38px;height:38px;border-radius:8px}
    h1{position:absolute;left:60px;right:40px;top:${nativeTablet ? 105 : 108}px;margin:0;font:800 ${titleSize}px/.96 "Barlow Condensed",sans-serif;letter-spacing:0}
    h1 span,h1 em{display:block;white-space:nowrap}h1 em{font-style:normal;color:${scene.color}}
    .sub{position:absolute;left:63px;right:40px;top:${nativeTablet ? 266 : 315}px;margin:0;color:#d0dfd4;font-size:${nativeTablet ? 25 : 28}px;font-weight:500;line-height:1.2}
    .device{position:absolute;left:${(baseWidth - frameWidth) / 2}px;top:${frameTop}px;width:${frameWidth}px;height:${frameHeight}px;padding:12px;background:#06100b;border:2px solid #4d6657;border-radius:${tablet ? 34 : 50}px;overflow:hidden}
    .capture{display:block;width:100%;height:100%;object-fit:contain;border-radius:${tablet ? 20 : 36}px}
    footer{position:absolute;left:60px;right:60px;top:1680px;text-align:center;display:grid;gap:14px}
    footer strong{font:800 66px/1 "Barlow Condensed",sans-serif;color:${scene.color}}footer span{font-size:28px;color:#c1d2c7}
    .index{position:absolute;bottom:15px;left:60px;right:60px;display:flex;align-items:center;gap:12px;color:#a6bcaf;font-size:16px;font-weight:600}
    .index i{width:72px;height:3px;background:${scene.color}}
  `);
}

function artwork(width, height, kind) {
  const header = width / height > 1.6;
  const scale = width / 1000;
  const games = [
    ['tenable', 'Football Tenable', 'Name the top ten.', '<g fill="none" stroke="currentColor" stroke-width="2"><rect x="30" y="8" width="120" height="18" rx="4"/><rect x="30" y="31" width="120" height="18" rx="4"/><rect x="30" y="54" width="120" height="18" rx="4"/></g><g font-size="15"><text x="52" y="22">01</text><text x="52" y="45">02</text><text x="52" y="68">03</text></g><path d="M75 17h60M75 40h42M75 63h51" stroke="currentColor" stroke-width="4"/>'],
    ['501', '501', 'Count down to zero.', '<text x="65" y="58" font-size="64">501</text><path d="M114 40h32m-10-10 10 10-10 10" fill="none" stroke="currentColor" stroke-width="4"/><text x="163" y="54" font-size="40">0</text>'],
    ['pointless', 'Pointless', 'Find the rarest name.', '<g fill="currentColor"><rect x="26" y="13" width="21" height="54"/><rect x="53" y="30" width="21" height="37"/><rect x="80" y="48" width="21" height="19"/></g><text x="135" y="63" font-size="62">0</text>'],
    ['tension', 'Tension', 'Beat the clock.', '<g stroke="currentColor" stroke-width="3" fill="none"><circle cx="90" cy="42" r="30"/><path d="M84 6h12m-6 0v6m22 8 6-6"/></g><text x="90" y="53" font-size="35">60s</text>'],
    ['longshots', 'LONGSHOTS', 'Score from distance.', '<path d="M22 66Q85 63 144 18" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="5 5"/><path d="M128 25V9h36v16" fill="none" stroke="#eff9ed" stroke-width="3"/><circle cx="144" cy="18" r="5" fill="white"/><text x="48" y="38" font-size="32">70m</text>'],
    ['backyourself', 'Back Yourself', 'Bank it or risk it.', '<path d="M23 66h42V48h43V30h46V12" fill="none" stroke="currentColor" stroke-width="4"/><g font-size="22"><text x="44" y="57">1</text><text x="87" y="39">2</text><text x="131" y="21">3</text></g>'],
    ['thirtyeight', '38-0', 'Draft your unbeaten XI.', '<g fill="none" stroke="#5d926f" stroke-width="1.5"><rect x="18" y="5" width="144" height="70"/><path d="M90 5v70"/><circle cx="90" cy="40" r="12"/></g><g fill="currentColor">' + [[32,40],[58,14],[58,31],[58,50],[58,66],[91,18],[91,40],[91,62],[134,17],[134,40],[134,63]].map(([left,top]) => `<circle cx="${left}" cy="${top}" r="4.8"/>`).join('') + '</g>']
  ];
  const lineup = games.map(([id, name, rule, illustration], index) => {
    const scene = SCENES.find(candidate => candidate.id === id);
    return `<article style="--accent:${scene.color}"><figure><small>0${index + 1}</small><svg viewBox="0 0 180 80">${illustration}</svg></figure><h2>${header && id === 'tenable' ? 'Tenable' : name}</h2>${header ? '' : `<p>${rule}</p>`}</article>`;
  }).join('');
  if (kind === 'feature') {
    const row = games.map(([id, name, , illustration]) => {
      const scene = SCENES.find(candidate => candidate.id === id);
      return `<article style="--accent:${scene.color}"><svg viewBox="0 0 180 80">${illustration}</svg><h2>${id === 'tenable' ? 'Tenable' : name}</h2></article>`;
    }).join('');
    return html(`<main><i class="line"></i><i class="ring"></i>
      <div class="message"><div class="brand"><img src="${icon}">FOOTBALL ALL-IN-ONE</div>
      <h1><span>SEVEN FOOTBALL</span> <em>GAMES. ONE APP.</em></h1><p class="sub">New daily challenges every day</p></div><section>${row}</section></main>`, `
      main{position:relative;width:1000px;height:${height / scale}px;overflow:hidden;transform:scale(${scale});transform-origin:top left;color:#fff;
        background:repeating-linear-gradient(90deg,#0a2618 0 83.4px,#0c2d1d 83.4px 166.8px)}
      .line{position:absolute;left:50%;top:0;bottom:0;border-left:2px solid #1d4a31}.ring{position:absolute;left:50%;top:150px;width:260px;height:260px;margin:-130px;border:2px solid #1d4a31;border-radius:50%}
      .message{position:absolute;left:60px;right:60px;top:42px;display:flex;flex-direction:column;align-items:center;text-align:center}
      .brand{display:flex;align-items:center;gap:10px;font:700 21px/1 Barlow;letter-spacing:.08em;color:#d8e8dc}.brand img{width:38px;border-radius:7px}
      h1{margin:14px 0 0;font:800 64px/.95 'Barlow Condensed';white-space:nowrap}h1 em{font-style:normal;color:#c8f03c}
      .sub{margin:12px 0 0;font:600 25px/1 Barlow;color:#d8e8dc}
      section{position:absolute;left:40px;right:40px;bottom:34px;display:grid;grid-template-columns:repeat(7,1fr);gap:12px}
      article{height:120px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;border-radius:10px;
        border:1.5px solid #3c6b4f;color:var(--accent);background:linear-gradient(140deg,color-mix(in srgb,var(--accent) 18%,#0b2116),#081b11)}
      article svg{width:104px;height:46px}article svg text{font-family:'Barlow Condensed';font-weight:800;fill:#fff;text-anchor:middle}
      article h2{margin:0;font:800 22px/1 'Barlow Condensed';color:#fff;white-space:nowrap}
    `);
  }
  /* iPhone shows only the centre of the header (about x 25-75%, y 12-58%) under the
     back/share buttons and above the app card, so the message lives there and the
     games frame it for iPad and wider views. */
  if (header) {
    const tiles = games.map(([id, name, , illustration], index) => {
      const scene = SCENES.find(candidate => candidate.id === id);
      return `<article class="t${index}" style="--accent:${scene.color}"><svg viewBox="0 0 180 80">${illustration}</svg><h2>${id === 'tenable' ? 'Tenable' : name}</h2></article>`;
    }).join('');
    return html(`<main><i class="line"></i><i class="ring"></i>${tiles}
      <div class="message"><div class="brand"><img src="${icon}">FOOTBALL ALL-IN-ONE</div>
      <h1><span>SEVEN FOOTBALL</span><em>GAMES. ONE APP.</em></h1><p class="sub">New daily challenges every day</p></div></main>`, `
      main{position:relative;width:1000px;height:${height / scale}px;overflow:hidden;transform:scale(${scale});transform-origin:top left;color:#fff;
        background:repeating-linear-gradient(90deg,#0a2618 0 83.4px,#0c2d1d 83.4px 166.8px)}
      .line{position:absolute;left:50%;top:0;bottom:0;border-left:2px solid #1d4a31}.ring{position:absolute;left:50%;top:50%;width:300px;height:300px;margin:-150px;border:2px solid #1d4a31;border-radius:50%}
      .message{position:absolute;left:270px;width:460px;top:78px;height:228px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;
        background:radial-gradient(closest-side,#0a2618 70%,transparent)}
      .brand{display:flex;align-items:center;gap:8px;font:700 17px/1 Barlow;letter-spacing:.08em;color:#d8e8dc}.brand img{width:30px;border-radius:6px}
      h1{margin:10px 0 0;font:800 70px/.9 'Barlow Condensed';white-space:nowrap}h1 span,h1 em{display:block}h1 em{font-style:normal;color:#c8f03c}
      .sub{margin:12px 0 0;font:600 23px/1 Barlow;color:#d8e8dc}
      article{position:absolute;width:200px;height:150px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;border-radius:12px;
        border:1.5px solid #3c6b4f;color:var(--accent);background:linear-gradient(140deg,color-mix(in srgb,var(--accent) 18%,#0b2116),#081b11)}
      article svg{width:150px;height:67px}article svg text{font-family:'Barlow Condensed';font-weight:800;fill:#fff;text-anchor:middle}
      article h2{margin:0;font:800 26px/1 'Barlow Condensed';color:#fff}
      .t0{left:36px;top:60px}.t1{left:36px;top:232px}.t2{right:36px;top:60px}.t3{right:36px;top:232px}
      .t4{left:264px;top:390px}.t5{left:400px;top:390px}.t6{left:536px;top:390px}.t4,.t5,.t6{width:200px}
      .t4{left:186px}.t5{left:400px}.t6{left:614px}
    `);
  }
  return html(`<main class="${header ? 'wide' : ''}"><header><div class="brand"><img src="${icon}">Football<br>All-in-One</div><h1>Seven football <em>games.</em></h1></header>
    <section>${lineup}</section>${header ? '' : '<footer>Seven new challenges every day. <strong>Play solo or take on a friend.</strong></footer>'}</main>`, `
    body{color:#102a1b}main{width:${width / scale}px;height:${height / scale}px;display:flex;flex-direction:column;transform:scale(${scale});transform-origin:top left;background:#f6f5e9}
    header,footer{display:flex;align-items:center;justify-content:space-between;padding:0 34px}header{height:${header ? 94 : 112}px}.brand{display:flex;align-items:center;gap:10px;font:700 24px/.91 'Barlow Condensed'}.brand img{width:47px;border-radius:6px}h1,h2,p,figure{margin:0}h1{font:800 61px/1 'Barlow Condensed'}em{color:#18713e;font-style:normal}
    section{min-height:0;flex:1;display:grid;grid-template-columns:repeat(12,minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr));gap:20px;padding:22px 34px;background:repeating-linear-gradient(90deg,#092719 0 60px,#0b2b1c 60px 120px);color:white}article{grid-column:span 3;display:grid;grid-template-rows:minmax(0,1fr) auto auto;min-height:0}article:nth-child(n+5){grid-column:span 4}figure{position:relative;display:grid;place-items:center;margin-bottom:5px;border-radius:8px;color:var(--accent);border:1px solid #41604d;background:linear-gradient(115deg,color-mix(in srgb,var(--accent) 15%,#091e13),#0a1c12)}small{position:absolute;top:7px;left:9px;color:#bfcec3;font:700 13px/1 Barlow}svg{width:74%;height:88%;max-height:115px}svg text{font-family:'Barlow Condensed';font-weight:800;fill:#fff;text-anchor:middle}h2{font:800 30px/1.06 'Barlow Condensed'}p{font:500 18px/1.24 Barlow;color:#d4e4d7}footer{height:${header ? 46 : 54}px;font:600 20px/1 Barlow}footer strong{font-weight:600}
    .wide header{height:72px;padding:0 20px}.wide .brand{font-size:19px;gap:8px}.wide .brand img{width:38px}.wide h1{font-size:50px}
    .wide section{gap:12px;padding:14px 20px 16px}.wide small{display:none}.wide figure{margin-bottom:4px}.wide svg{width:84%;height:92%;max-height:none}.wide h2{font-size:26px;line-height:1.08;white-space:nowrap}
  `);
}

function promotionalLayout(scene, source, kind) {
  const tablet = kind === 'ipad';
  const frameWidth = tablet ? 750 : 530;
  const frameHeight = (frameWidth - 32) * (tablet ? 4 / 3 : 956 / 440) + 32;
  return html('<main class="stage"><div class="pitch-lines"></div><div class="brand"><img src="' + icon + '"><span>FOOTBALL ALL-IN-ONE</span></div>' +
    '<h1><span>' + scene.title[0] + '</span><em>' + scene.title[1] + '</em></h1><p class="sub">' + scene.sub + '</p>' +
    '<div class="device"><img class="capture" src="' + pathToFileURL(source).href + '"></div></main>', `
    body{background:#07180f;color:#f1f7f2}
    .stage{position:relative;width:1920px;height:1280px;overflow:hidden;background:repeating-linear-gradient(90deg,#0b2517 0 160px,#0d2b1b 160px 320px)}
    .stage::before{content:"";position:absolute;inset:0 auto 0 0;width:16px;background:${scene.color}}
    .pitch-lines{position:absolute;left:1050px;top:-180px;width:1100px;height:1660px;border:4px solid #244832;transform:rotate(-17deg)}
    .pitch-lines::before{content:"";position:absolute;left:0;right:0;top:50%;border-top:4px solid #244832}
    .pitch-lines::after{content:"";position:absolute;left:330px;top:610px;width:440px;height:440px;border:4px solid #244832;border-radius:50%}
    .brand{position:absolute;left:96px;top:110px;display:flex;align-items:center;gap:22px;font-size:32px;font-weight:700}
    .brand img{width:60px;height:60px;border-radius:8px}
    h1{position:absolute;left:96px;top:410px;width:930px;margin:0;font:800 108px/.98 "Barlow Condensed",sans-serif;letter-spacing:0}
    h1 span,h1 em{display:block;white-space:nowrap}h1 em{font-style:normal;color:${scene.color}}
    .sub{position:absolute;left:100px;top:685px;width:900px;margin:0;color:#d0dfd4;font-size:38px;line-height:1.35;font-weight:500}
    .device{position:absolute;left:${tablet ? 1090 : 1300}px;top:${(1280 - frameHeight) / 2}px;width:${frameWidth}px;height:${frameHeight}px;padding:14px;background:#06100b;border:2px solid #4d6657;border-radius:42px;overflow:hidden}
    .capture{display:block;width:100%;height:100%;object-fit:contain;border-radius:26px}
  `);
}

async function render(page, content, output, width, height, temporary) {
  const source = path.join(temporary, path.basename(output) + '.html');
  fs.writeFileSync(source, content);
  await page.setViewport({ width, height, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(source).href, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  const problems = await page.evaluate(() => {
    const problems = [...document.images].filter(image => !image.complete || !image.naturalWidth).map(image => 'Image failed: ' + image.src);
    document.querySelectorAll('h1 span,h1 em,.sub').forEach(element => {
      if (element.scrollWidth > element.clientWidth + 1) problems.push('Text overflow: ' + element.textContent);
    });
    const device = document.querySelector('.device');
    for (const element of document.querySelectorAll('article figure,article h2,article p,main:has(article) footer')) {
      const bounds = element.getBoundingClientRect();
      if (bounds.height < 1 || bounds.bottom > innerHeight + 1 || bounds.right > innerWidth + 1) problems.push('Artwork detail clipped: ' + element.textContent);
    }
    if (device && device.getBoundingClientRect().bottom > innerHeight - 8) problems.push('Device exceeds canvas');
    return problems;
  });
  if (problems.length) throw new Error(problems.join('\n'));
  fs.mkdirSync(path.dirname(output), { recursive: true });
  await page.screenshot({ path: output, type: 'png', omitBackground: false });
  exportsMade.push({ file: path.relative(OUTPUT, output), width, height });
}

function writeGallery() {
  const groups = [
    ['iPhone 6.1 / 6.3-inch Screenshots - 1206 x 2622', SCENES.map(scene => 'uploads/iphone-6.3/' + scene.file + '.png')],
    ['iPad 12.9 / 13-inch Screenshots - 2064 x 2752', SCENES.map(scene => 'uploads/ipad-13/' + scene.file + '.png')],
    ['In-App Purchase Review Only - Remove Ads', ['review/remove-ads-1206x2622.png']],
    ['iPhone 6.9-inch Screenshots - 1320 x 2868', SCENES.map(scene => 'uploads/iphone-6.9/' + scene.file + '.png')],
    ['Promotional Artwork', ['header-5244x2950.png', 'search-results-3840x2560.png']],
    ['iPhone Promotional Images - 1920 x 1280', SCENES.map(scene => 'promotional/iphone/' + scene.file + '.png')],
    ['iPad Promotional Images - 1920 x 1280', SCENES.map(scene => 'promotional/ipad/' + scene.file + '.png')],
    ['Phone Reference Images - 886 x 1920 (Not Screenshot Uploads)', SCENES.map(scene => 'previews/mobile/' + scene.file + '.png')],
    ['iPad Reference Images - 886 x 1920 (Not Screenshot Uploads)', SCENES.map(scene => 'previews/ipad/' + scene.file + '.png')]
  ];
  const sections = groups.map(([title, files]) => '<section><h2>' + title + '</h2><div class="grid">' + files.filter(file => fs.existsSync(path.join(OUTPUT, file))).map(file => '<a href="' + file + '"><img loading="lazy" src="' + file + '" alt="' + path.basename(file, '.png') + '"><span>' + path.basename(file) + '</span></a>').join('') + '</div></section>').join('');
  fs.writeFileSync(path.join(OUTPUT, 'index.html'), '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Football All-in-One - App Store Assets</title><style>' + fonts + 'body{margin:0;padding:40px;background:#091b10;color:#f1f7f2;font:16px Barlow,sans-serif}h1,h2{font-family:"Barlow Condensed",sans-serif}h1{font-size:48px;color:#c8f03c;margin:0 0 12px}h2{font-size:28px;margin:40px 0 18px}a{color:inherit}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:20px}.grid a{min-width:0;text-decoration:none}.grid img{display:block;width:100%;height:auto}.grid span{display:block;margin-top:8px;overflow-wrap:anywhere;font-size:14px;color:#adc2b3}section:first-of-type .grid{grid-template-columns:repeat(auto-fit,minmax(280px,1fr))}</style></head><body><h1>Football All-in-One</h1><a href="app-description.txt">App description</a> &nbsp; / &nbsp; <a href="README.md">Export notes</a>' + sections + '</body></html>');
}

async function main() {
  fs.mkdirSync(OUTPUT, { recursive: true });
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'football-store-'));
  const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--allow-file-access-from-files', '--disable-background-timer-throttling'] });
  try {
    const page = await browser.newPage();
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await page.setRequestInterception(true);
    page.on('request', request => {
      const url = request.url();
      if (/^https?:/.test(url) && !url.startsWith(BASE_URL + '/')) request.abort();
      else request.continue();
    });
    page.on('pageerror', error => console.error('Browser:', error.message));
    if (ONLY === 'iap-review') {
      await page.setViewport({ width: 402, height: 874, deviceScaleFactor: 3, isMobile: true });
      await page.goto(pathToFileURL(path.join(ROOT, 'tools/store-capture.html')).href + '?scene=iap-review', { waitUntil: 'load' });
      await page.waitForFunction(() => window.captureReady || window.captureError, { polling: 50, timeout: 30000 });
      const review = await page.evaluate(() => {
        if (window.captureError) throw new Error(window.captureError);
        const doc = document.getElementById('app').contentDocument;
        const problems = [];
        for (const id of ['settings-modal', 'settings-remove-ads-row', 'settings-remove-ads', 'settings-restore-row', 'settings-restore']) {
          const element = doc.getElementById(id);
          const rect = element.getBoundingClientRect();
          if (!element.checkVisibility() || rect.width <= 0 || rect.height <= 0) problems.push(id + ' is hidden');
          if (rect.left < 0 || rect.top < 0 || rect.right > doc.defaultView.innerWidth || rect.bottom > doc.defaultView.innerHeight) problems.push(id + ' is clipped');
        }
        if (!doc.getElementById('settings-remove-ads-note').textContent.includes('Pay once, no more ads.')) problems.push('Missing purchase explanation');
        if (doc.getElementById('settings-remove-ads').textContent !== 'Remove') problems.push('Unexpected purchase button state');
        if (doc.getElementById('settings-restore').textContent !== 'Restore') problems.push('Missing Restore button');
        return { problems, metrics: window.captureMetrics };
      });
      if (review.problems.length) throw new Error(review.problems.join('\n'));
      const output = path.join(OUTPUT, 'review/remove-ads-1206x2622.png');
      fs.mkdirSync(path.dirname(output), { recursive: true });
      await page.screenshot({ path: output, type: 'png', omitBackground: false });
      exportsMade.push({ file: path.relative(OUTPUT, output), width: 1206, height: 2622, capture: { ...review.metrics, purpose: 'iap-review', nativeControlsFixture: true, storePrice: null } });
      console.log('IAP review: Remove Ads explanation, purchase button and Restore are visible and unclipped.');
    }
    for (const format of FORMATS) {
      for (const scene of SCENES.filter(candidate => !ONLY || candidate.id === ONLY)) {
        await page.setViewport(format.viewport);
        await page.goto(BASE_URL + '/tools/store-capture.html?scene=' + scene.id, { waitUntil: 'load' });
        await page.waitForFunction(() => window.captureReady || window.captureError, { polling: 50, timeout: 30000 });
        const status = await page.evaluate(() => ({ error: window.captureError, metrics: window.captureMetrics }));
        if (status.error) throw new Error(status.error);
        if (status.metrics.width !== format.viewport.width || status.metrics.height !== format.viewport.height) throw new Error('Incorrect capture viewport: ' + JSON.stringify(status.metrics));
        if (status.metrics.games !== 7) throw new Error('Game collection is incomplete');
        if (['tenable', '501', 'pointless', 'thirtyeight'].includes(scene.id) && status.metrics.answers < 3) throw new Error('Capture has not reached its staged state: ' + JSON.stringify(status.metrics));
        const raw = path.join(OUTPUT, 'captures', format.name, scene.file + '.png');
        fs.mkdirSync(path.dirname(raw), { recursive: true });
        await page.screenshot({ path: raw, type: 'png', omitBackground: false });
        exportsMade.push({ file: path.relative(OUTPUT, raw), width: format.upload[0], height: format.upload[1], capture: status.metrics });
        await render(page, screenshotLayout(scene, raw, format.name, 886, 1920, true), path.join(OUTPUT, 'previews', format.name, scene.file + '.png'), 886, 1920, temporary);
        await render(page, screenshotLayout(scene, raw, format.name, ...format.upload, false), path.join(OUTPUT, 'uploads', format.folder, scene.file + '.png'), ...format.upload, temporary);
        console.log(format.name + ': ' + scene.file);
      }
    }
    for (const slot of SCREENSHOT_SLOTS) {
      if (slot.name === 'ipad' && ONLY !== 'screenshots') continue;
      for (const scene of SCENES.filter(candidate => !ONLY || ONLY === 'screenshots' || candidate.id === ONLY)) {
        const source = path.join(OUTPUT, 'captures', slot.name, scene.file + '.png');
        if (!fs.existsSync(source)) throw new Error('Missing capture; run a full export first: ' + source);
        const output = path.join(OUTPUT, 'uploads', slot.folder, scene.file + '.png');
        await render(page, screenshotLayout(scene, source, slot.name, slot.width, slot.height, false), output, slot.width, slot.height, temporary);
        console.log(slot.folder + ' screenshot: ' + scene.file);
      }
    }
    for (const format of FORMATS) {
      for (const scene of SCENES.filter(candidate => !ONLY || ONLY === 'promotional' || candidate.id === ONLY)) {
        const source = path.join(OUTPUT, 'captures', format.name, scene.file + '.png');
        if (!fs.existsSync(source)) throw new Error('Missing capture; run a full export first: ' + source);
        const folder = format.name === 'mobile' ? 'iphone' : 'ipad';
        await render(page, promotionalLayout(scene, source, format.name), path.join(OUTPUT, 'promotional', folder, scene.file + '.png'), 1920, 1280, temporary);
        console.log(folder + ' promotional: ' + scene.file);
      }
    }
    if (!ONLY || ONLY === 'artwork' || ONLY === 'promotional') {
      await render(page, artwork(5244, 2950), path.join(OUTPUT, 'header-5244x2950.png'), 5244, 2950, temporary);
      await render(page, artwork(3840, 2560), path.join(OUTPUT, 'search-results-3840x2560.png'), 3840, 2560, temporary);
      await render(page, artwork(1024, 500, 'feature'), path.join(OUTPUT, '../google-play/feature-graphic-1024x500.png'), 1024, 500, temporary);
      fs.rmSync(path.join(OUTPUT, 'search-results-3840x1646.png'), { force: true });
    }
    execFileSync('python3', ['-c', `
import json, os, sys
from PIL import Image, ImageCms, ImageDraw, ImageStat
from zipfile import ZipFile, ZIP_DEFLATED
root = sys.argv[1]
payload = json.loads(sys.argv[2])
exports = payload['exports']
profile = ImageCms.ImageCmsProfile(ImageCms.createProfile('sRGB')).tobytes()
for entry in exports:
    filename = os.path.join(root, entry['file'])
    with Image.open(filename) as source:
        assert source.size == (entry['width'], entry['height']), (entry['file'], source.size)
        image = source.convert('RGB')
    assert max(ImageStat.Stat(image).stddev) > 10, 'Blank export: ' + entry['file']
    image.save(filename, icc_profile=profile, optimize=True)
    entry['mode'] = 'RGB'
    entry['bytes'] = os.path.getsize(filename)
for kind in ['mobile', 'ipad']:
    images = [entry for entry in exports if entry['file'].startswith('previews/' + kind + '/')]
    if not images:
        continue
    sheet = Image.new('RGB', (1107, ((len(images) + 2) // 3) * 820), '#edf1e9')
    draw = ImageDraw.Draw(sheet)
    for index, entry in enumerate(images):
        with Image.open(os.path.join(root, entry['file'])) as source:
            thumb = source.resize((346, 750), Image.Resampling.LANCZOS)
        left, top = (index % 3) * 369 + 11, (index // 3) * 820 + 12
        sheet.paste(thumb, (left, top))
        draw.text((left, top + 765), os.path.basename(entry['file']), fill='#142c1d')
    sheet.save(os.path.join(root, 'contact-sheet-' + kind + '.jpg'), quality=92, icc_profile=profile)
manifest = os.path.join(root, 'manifest.json')
previous = []
if os.path.exists(manifest):
  with open(manifest) as source:
    previous = json.load(source).get('exports', [])
written = {entry['file'] for entry in exports}
retained = [entry for entry in previous if entry['file'] not in written and os.path.isfile(os.path.join(root, entry['file']))]
with open(manifest, 'w') as destination:
  json.dump({'exports': retained + exports}, destination, indent=2)
for slot in payload['screenshotSlots']:
  archive = os.path.join(root, '..', slot['archive'])
  with ZipFile(archive, 'w', compression=ZIP_DEFLATED) as zipped:
    for scene in payload['scenes']:
      filename = os.path.join(root, 'uploads', slot['folder'], scene + '.png')
      with Image.open(filename) as image:
        assert image.format == 'PNG' and image.mode == 'RGB', filename
        assert image.size == (slot['width'], slot['height']), (filename, image.size)
        image.verify()
      label = slot['folder'] + '-' + str(slot['width']) + 'x' + str(slot['height']) + '-' + scene + '.png'
      zipped.write(filename, arcname=label)
  with ZipFile(archive) as zipped:
    assert len(zipped.namelist()) == len(payload['scenes']) and zipped.testzip() is None, archive
  print('Verified screenshot-only ZIP: ' + slot['archive'])
print('Verified ' + str(len(exports)) + ' nonblank RGB PNG exports.')
`, OUTPUT, JSON.stringify({ exports: exportsMade, screenshotSlots: !ONLY || ONLY === 'screenshots' ? SCREENSHOT_SLOTS : [], scenes: SCENES.map(scene => scene.file) })], { stdio: 'inherit' });
    writeGallery();
  } finally {
    await browser.close();
    fs.rmSync(temporary, { recursive: true, force: true });
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });