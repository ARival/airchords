// End-to-end smoke test at phone size. Run `npm run build` first, then `npm run e2e`.
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const PORT = 4179;
const shots = process.env.SHOTS;
const tmp = mkdtempSync(join(tmpdir(), 'chordsong-'));

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
const fail = (msg) => {
  throw new Error(msg);
};
const check = (ok, msg) => (ok ? console.log(`  ok  ${msg}`) : fail(msg));

let browser;
try {
  for (let i = 0; ; i++) {
    try {
      if ((await fetch(`http://localhost:${PORT}/`)).ok) break;
    } catch {
      if (i > 50) fail('preview server did not start');
    }
    await new Promise((r) => setTimeout(r, 100));
  }

  browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('dialog', (d) => d.accept());
  await page.goto(`http://localhost:${PORT}/`);
  const shot = async (name) => shots && (await page.screenshot({ path: join(shots, `${name}.png`) }));

  const slot = (label) => page.getByRole('button', { name: label, exact: true });
  const sheet = page.getByRole('dialog');
  const chips = () => sheet.locator('.chip b').allTextContents();
  async function addChord(label, chord, intensity, extra) {
    await slot(label).tap();
    await sheet.locator('.chip', { hasText: new RegExp(`${chord}$`) }).first().tap();
    await sheet.locator('#intensity').selectOption(String(intensity));
    if (extra) await extra();
    await sheet.getByRole('button', { name: 'Save' }).tap();
  }

  console.log('layout');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(overflow <= 0, 'no horizontal scroll at 390px');
  check((await page.locator('.lane').first().locator('.measure').count()) === 4, 'four measures per row');

  console.log('chords');
  await addChord('Bar 1, beat 1', 'Am', 1);
  check((await page.locator('.block .name').first().textContent()) === 'Am', 'chord added from the key list');

  await page.getByRole('button', { name: '1/8', exact: true }).tap();
  check((await page.locator('.lane').first().locator('.slot').count()) === 32, '1/8 snap gives 8 slots per bar');
  await slot('Bar 2, beat 1').tap();
  const before = (await chips()).length;
  await sheet.locator('.pkey', { hasText: /^F$/ }).first().tap();
  await sheet.locator('.pkey', { hasText: /^A$/ }).first().tap();
  const filtered = await chips();
  check(filtered.length > 0 && filtered.length < before, `note filter narrows the list (${before} → ${filtered.length}: ${filtered.join(' ')})`);
  check(filtered.every((n) => /^(F|Dm|A♯|B♭|Bm7♭5|D7|F7|Fm|D$|A7|Faug|F♯)/.test(n)), 'every remaining chord contains F and A');
  await sheet.locator('.chip', { hasText: /F$/ }).first().tap();
  await sheet.getByRole('button', { name: '1st', exact: true }).tap();
  check((await sheet.locator('.big').textContent()) === 'F/A', 'first inversion shown as slash chord');
  await sheet.locator('#intensity').selectOption('3');
  await shot('2-chord-popup');
  await sheet.getByRole('button', { name: 'Save' }).tap();

  await addChord('Bar 2, beat 3.5', 'C', 3);
  await addChord('Bar 3, beat 1', 'G', 4);
  await addChord('Bar 4, beat 1', 'Em', 4);
  await page.getByRole('button', { name: '+ 4 bars' }).tap();
  await page.getByRole('button', { name: '− 4 bars' }).tap();
  await page.getByRole('button', { name: '+ 4 bars' }).tap();
  await addChord('Bar 5, beat 1', 'Am', 6);
  await addChord('Bar 7, beat 1', 'F', 5);
  await slot('Bar 8, beat 3').tap();
  await sheet.getByRole('button', { name: 'All chords' }).tap();
  await sheet.locator('.pkey', { hasText: /^E$/ }).last().tap();
  await sheet.locator('.chip', { hasText: /E7$/ }).tap();
  await sheet.getByRole('button', { name: 'Save' }).tap();
  const names = await page.locator('.block .name').allTextContents();
  check(names.join(' ') === 'Am F/A C G Em Am F E7', `sequence is ${names.join(' ')}`);

  await slot('Bar 2, beat 3.5').tap();
  check((await sheet.locator('.big').textContent()) === 'C', 'tapping a chord opens it for editing');
  await sheet.getByRole('button', { name: 'Delete' }).tap();
  check((await page.locator('.block .name').count()) === 7, 'chord deleted');
  await page.locator('input.title').fill('Smoke test');
  await shot('1-sequencer');

  console.log('playback');
  await page.locator('#tempo').fill('240');
  await page.locator('#tempo').blur();
  await page.getByRole('button', { name: 'Play', exact: true }).tap();
  await page.locator('.playhead').waitFor({ timeout: 5000 });
  const x1 = (await page.locator('.playhead').boundingBox()).x;
  await page.waitForTimeout(400);
  const x2 = (await page.locator('.playhead').boundingBox()).x;
  check(x1 !== x2, 'playhead moves, so the audio clock is running');
  for (const style of ['house', 'trance', 'futureBass', 'dnb']) {
    for (const meter of ['4/4', '3/4', '6/8']) {
      await page.locator('#style').selectOption(style);
      await page.locator('#meter').selectOption(meter);
      // Long enough at 240 bpm to loop through every section of the song.
      await page.waitForTimeout(meter === '4/4' ? 8500 : 6500);
      check(errors.length === 0, `${style} ${meter} plays every section without errors`);
    }
  }
  await page.locator('#meter').selectOption('4/4');
  await page.getByRole('button', { name: 'Stop', exact: true }).tap();
  check((await page.locator('.playhead').count()) === 0, 'stop clears the playhead');
  const kept = await page.locator('.block .name').allTextContents();
  check(kept.length === 7, `all chords survive meter round trips (${kept.join(' ')})`);

  console.log('persistence');
  await page.waitForTimeout(600);
  await page.reload();
  check((await page.locator('input.title').inputValue()) === 'Smoke test', 'title restored after reload');
  check((await page.locator('.block .name').count()) === 7, 'chords restored after reload');
  check((await page.locator('#tempo').inputValue()) === '240', 'tempo restored after reload');

  await page.getByRole('button', { name: 'Songs' }).tap();
  const [download] = await Promise.all([page.waitForEvent('download'), sheet.getByRole('button', { name: 'Download' }).tap()]);
  const file = join(tmp, download.suggestedFilename());
  await download.saveAs(file);
  const json = JSON.parse(readFileSync(file, 'utf8'));
  check(json.format === 'chordsong' && json.chords.length === 7 && json.title === 'Smoke test', `downloaded ${download.suggestedFilename()}`);

  json.title = 'Uploaded copy';
  writeFileSync(file, JSON.stringify(json));
  await sheet.getByTestId('upload').setInputFiles(file);
  await page.locator('input.title').waitFor();
  check((await page.locator('input.title').inputValue()) === 'Uploaded copy', 'uploaded song opens');
  await page.getByRole('button', { name: 'Songs' }).tap();
  check((await sheet.locator('li').count()) === 2, 'library holds both songs');
  const bad = join(tmp, 'bad.json');
  writeFileSync(bad, '{"hello": 1}');
  await sheet.getByTestId('upload').setInputFiles(bad);
  check(/Could not open/.test(await sheet.getByRole('alert').textContent()), 'bad file is rejected with a message');
  await shot('3-library');

  check(errors.length === 0, `no console errors${errors.length ? ': ' + errors.join(' | ') : ''}`);
  console.log('PASS');
} catch (e) {
  console.error('FAIL', e.message);
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.kill();
}
