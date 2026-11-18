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
const emblem = pathToFileURL(path.join(ROOT, 'resources/icon-foreground.svg')).href;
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

function artwork(width, height) {
  const short = width / height > 2;
  return html('<main><div class="pitch"><div class="half"></div><div class="centre"></div><div class="box left"></div><div class="box right"></div></div><img class="emblem" src="' + emblem + '"></main>', `
    main{position:relative;width:${width}px;height:${height}px;overflow:hidden;background:repeating-linear-gradient(90deg,#c8f03c 0 ${width / 12}px,#c1ea35 ${width / 12}px ${width / 6}px)}
    .pitch{position:absolute;left:${-width * .07}px;top:${-height * .14}px;width:${width * 1.14}px;height:${height * 1.28}px;border:${height * .005}px solid #a1cc1b;transform:rotate(-12deg)}
    .half{position:absolute;left:50%;height:100%;border-left:${height * .005}px solid #a1cc1b}
    .centre{position:absolute;left:50%;top:50%;width:${height * .7}px;height:${height * .7}px;border:${height * .005}px solid #a1cc1b;border-radius:50%;transform:translate(-50%,-50%)}
    .box{position:absolute;top:22%;height:56%;width:17%;border:${height * .005}px solid #a1cc1b}.box::after{content:"";position:absolute;top:25%;height:50%;width:45%;border:${height * .005}px solid #a1cc1b}.left{left:0;border-left:0}.left::after{left:0;border-left:0}.right{right:0;border-right:0}.right::after{right:0;border-right:0}
    .emblem{position:absolute;width:${height * 1.48}px;height:${height * 1.48}px;left:${width * (short ? .58 : .56)}px;top:50%;transform:translate(-50%,-50%)}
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