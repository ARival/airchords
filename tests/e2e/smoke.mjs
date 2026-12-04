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
  // Errors, plus the app's own warning for a step it had to drop. (Tone.js also warns when a
  // chord synth builds a new voice mid-playback; that one is harmless and expected.)
  page.on('console', (m) => (m.type() === 'error' || m.text().startsWith('Skipped a step')) && errors.push(m.text()));
  page.on('dialog', (d) => d.accept());
  await page.goto(`http://localhost:${PORT}/`);
  const shot = async (name) => shots && (await page.screenshot({ path: join(shots, `${name}.png`) }));

  const slot = (label) => page.getByRole('button', { name: label, exact: true });
  const sheet = page.getByRole('dialog');
  // The chord panel; a panel that is sliding away is inert and no longer counts.
  const panel = page.locator('.panel:not([inert])');
  const chips = () => panel.locator('.chip b').allTextContents();
  const pickChip = (chord) => panel.locator('.chip', { hasText: new RegExp(`${chord}$`) }).first().tap();
  const setIntensity = async (level) => {
    await panel.getByRole('button', { name: 'Set intensity' }).tap();
    await panel.locator('#intensity').selectOption(String(level));
  };
  /** Adds a chord; without an intensity it carries no intensity command. */
  async function addChord(label, chord, intensity) {
    await slot(label).tap();
    await pickChip(chord);
    if (intensity !== undefined) await setIntensity(intensity);
    await panel.getByRole('button', { name: 'Save' }).tap();
  }
  const center = async (label) => {
    const b = await slot(label).boundingBox();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  /** Hold a chord until it lifts, drag it, release. */
  async function holdAndDrag(from, to) {
    const a = await center(from);
    const b = await center(to);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.waitForTimeout(550);
    const lifted = await page.locator('.block.lifted').count();
    await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 });
    await page.mouse.move(b.x, b.y, { steps: 4 });
    await page.mouse.up();
    return lifted > 0;
  }
  const blockOf = (name) => page.locator('.block:not(.tail)', { has: page.locator('.name', { hasText: new RegExp(`^${name}$`) }) });

  console.log('layout');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check(overflow <= 0, 'no horizontal scroll at 390px');
  check((await page.locator('.lane').first().locator('.measure').count()) === 4, 'four measures per row');

  console.log('chord panel');
  await slot('Bar 2, beat 1').tap();
  await panel.waitFor();
  await page.waitForTimeout(700);
  const lane = await page.locator('.lane').first().boundingBox();
  const top = await panel.boundingBox();
  const header = await page.locator('header.top').boundingBox();
  check(lane.y >= header.y + header.height - 1 && lane.y + lane.height <= top.y, 'the row being edited stays visible above the panel');
  check((await page.locator('.block.proposed .name').textContent()) === '?', 'the proposed position is highlighted on the grid');
  check((await panel.locator('.pos').textContent()) === 'Bar 2, beat 1', 'panel shows the proposed position');
  await slot('Bar 1, beat 1').tap();
  check((await panel.locator('.pos').textContent()) === 'Bar 1, beat 1', 'tapping the grid while the panel is open moves the proposal');
  check((await page.locator('.block.proposed').first().getAttribute('style')).replaceAll(' ', '').includes('left:0%'), 'highlight follows the proposal');
  check(/Carries on at 0/.test(await panel.locator('.intensity').textContent()), 'intensity is off by default and starts at 0');
  await pickChip('Am');
  check((await page.locator('.block.proposed .name').textContent()) === 'Am', 'the picked chord is previewed in place');
  check((await page.locator('.block:not(.proposed)').count()) === 0, 'the song itself is untouched until Save');
  await shot('2-chord-panel');
  await setIntensity(1);
  await panel.getByRole('button', { name: 'Save' }).tap();
  await panel.waitFor({ state: 'detached' });
  check((await page.locator('.block.proposed').count()) === 0, 'highlight clears when the panel closes');

  console.log('chords');
  check((await page.locator('.block .name').first().textContent()) === 'Am', 'chord added from the key list');

  await page.getByRole('button', { name: '1/8', exact: true }).tap();
  check((await page.locator('.lane').first().locator('.slot').count()) === 32, '1/8 snap gives 8 slots per bar');
  await slot('Bar 2, beat 1').tap();
  const before = (await chips()).length;
  await panel.locator('.pkey', { hasText: /^F$/ }).first().tap();
  await panel.locator('.pkey', { hasText: /^A$/ }).first().tap();
  const filtered = await chips();
  check(filtered.length > 0 && filtered.length < before, `note filter narrows the list (${before} → ${filtered.length}: ${filtered.join(' ')})`);
  check(filtered.every((n) => /^(F|Dm|A♯|B♭|Bm7♭5|D7|F7|Fm|D$|A7|Faug|F♯)/.test(n)), 'every remaining chord contains F and A');
  await pickChip('F');
  await panel.getByRole('button', { name: '1st', exact: true }).tap();
  check((await panel.locator('.big').textContent()) === 'F/A', 'first inversion shown as slash chord');
  check(/Carries on at 1/.test(await panel.locator('.intensity').textContent()), 'a new chord inherits the intensity before it');
  await setIntensity(3);
  await panel.getByRole('button', { name: 'Save' }).tap();

  await addChord('Bar 2, beat 3.5', 'C', 3);
  await addChord('Bar 3, beat 1', 'G', 4);
  await addChord('Bar 4, beat 1', 'Em');
  await page.getByRole('button', { name: '+ 4 bars' }).tap();
  await page.getByRole('button', { name: '− 4 bars' }).tap();
  await page.getByRole('button', { name: '+ 4 bars' }).tap();
  await addChord('Bar 5, beat 1', 'Am', 6);
  await addChord('Bar 7, beat 1', 'F', 5);
  await slot('Bar 8, beat 3').tap();
  await panel.getByRole('button', { name: 'All chords' }).tap();
  await panel.locator('.pkey', { hasText: /^E$/ }).last().tap();
  await panel.locator('.chip', { hasText: /E7$/ }).tap();
  await panel.getByRole('button', { name: 'Save' }).tap();
  const names = await page.locator('.block .name').allTextContents();
  check(names.join(' ') === 'Am F/A C G Em Am F E7', `sequence is ${names.join(' ')}`);

  await slot('Bar 8, beat 1').tap();
  await pickChip('Dm');
  await slot('Bar 7, beat 1').tap();
  check(
    (await panel.locator('.big').textContent()) === 'F' && (await panel.locator('h2').textContent()) === 'Edit chord',
    'tapping exactly on another chord while the panel is open edits that chord',
  );
  check((await panel.locator('#intensity').inputValue()) === '5', 'with its own settings loaded');
  await slot('Bar 7, beat 3').tap();
  check(
    (await panel.locator('h2').textContent()) === 'Add chord' && (await panel.locator('.pos').textContent()) === 'Bar 7, beat 3',
    'tapping an empty spot while editing a chord starts a new chord there',
  );
  check((await blockOf('F').getAttribute('style')).replaceAll(' ', '').includes('left:50%'), 'and leaves the edited chord where it was');
  await panel.getByRole('button', { name: 'Cancel' }).tap();
  await panel.waitFor({ state: 'detached' });
  check((await page.locator('.block .name').allTextContents()).join(' ') === 'Am F/A C G Em Am F E7', 'cancelling leaves the song as it was');

  console.log('move mode');
  await slot('Bar 7, beat 1').tap();
  const full = (await panel.boundingBox()).height;
  await panel.getByRole('button', { name: 'Move chord' }).tap();
  await page.waitForTimeout(400);
  const bar = (await panel.boundingBox()).height;
  check(bar < 90 && bar < full / 3, `move mode shrinks the panel to a bar (${Math.round(full)}px to ${Math.round(bar)}px)`);
  check((await panel.getByRole('button').allTextContents()).join(' ') === 'Cancel Confirm', 'which only offers Cancel and Confirm');
  await slot('Bar 5, beat 1').tap();
  check((await panel.locator('.pos').textContent()).startsWith('Bar 7, beat 1'), 'a chord cannot be moved onto another chord');
  await slot('Bar 6, beat 3').tap();
  check((await panel.locator('.pos').textContent()).startsWith('Bar 6, beat 3'), 'tapping the grid in move mode places the chord');
  await panel.getByRole('button', { name: 'Cancel' }).tap();
  check((await panel.locator('.pos').textContent()) === 'Bar 7, beat 1' && (await panel.locator('h2').textContent()) === 'Edit chord', 'Cancel returns to the panel with the chord back in place');
  await panel.getByRole('button', { name: 'Move chord' }).tap();
  await slot('Bar 6, beat 3').tap();
  await panel.getByRole('button', { name: 'Confirm' }).tap();
  await panel.waitFor({ state: 'detached' });
  check((await blockOf('F').getAttribute('style')).replaceAll(' ', '').includes('left:37.5%'), 'Confirm places the chord');
  await holdAndDrag('Bar 6, beat 3', 'Bar 7, beat 1');
  check((await blockOf('F').getAttribute('style')).replaceAll(' ', '').includes('left:50%'), 'and it can be dragged back');

  await slot('Bar 2, beat 3.5').tap();
  check((await panel.locator('.big').textContent()) === 'C', 'tapping a chord opens it for editing');
  await panel.getByRole('button', { name: 'Delete' }).tap();
  check((await page.locator('.block .name').count()) === 7, 'chord deleted');
  await panel.waitFor({ state: 'detached' });

  console.log('intensity commands');
  const metas = await page.locator('.block:not(.tail) .meta').allTextContents();
  check(metas.join('|') === '1|3|4||6|5|', `only chords with a command show one (${metas.join('|')})`);
  check(/\bi4\b/.test(await blockOf('Em').getAttribute('class')), 'a chord without a command plays at the last one');

  console.log('hold and drag');
  check(await holdAndDrag('Bar 4, beat 1', 'Bar 4, beat 3'), 'holding a chord lifts it');
  check((await blockOf('Em').getAttribute('style')).replaceAll(' ', '').includes('left:87.5%'), 'dragging moves the chord along the snap grid');
  check((await panel.count()) === 0, 'dropping a chord does not open the panel');
  await holdAndDrag('Bar 4, beat 3', 'Bar 6, beat 1');
  const afterMove = await page.locator('.block .name').allTextContents();
  check(afterMove.join(' ') === 'Am F/A G Am Em F E7', `a chord can be dragged to another row (${afterMove.join(' ')})`);
  check(/\bi6\b/.test(await blockOf('Em').getAttribute('class')), 'a moved chord picks up the intensity at its new place');
  await holdAndDrag('Bar 6, beat 1', 'Bar 7, beat 1');
  const afterBlocked = await page.locator('.block .name').allTextContents();
  check(afterBlocked.join(' ') === 'Am F/A G Am Em F E7', 'a chord cannot be dropped on top of another');
  const parked = await blockOf('Em').getAttribute('style');
  const quick = await center('Bar 5, beat 3');
  await page.mouse.move(quick.x, quick.y);
  await page.mouse.down();
  await page.mouse.move(quick.x + 60, quick.y, { steps: 3 });
  await page.mouse.up();
  check((await blockOf('Em').getAttribute('style')) === parked && (await blockOf('Am').count()) === 2, 'a swipe without holding moves nothing');
  if (await panel.count()) await panel.getByRole('button', { name: 'Cancel' }).tap();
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
      check(errors.length === 0, `${style} ${meter} plays every section without errors${errors.length ? ": " + errors.slice(0, 3).join(" | ") : ""}`);
    }
  }
  await page.locator('#meter').selectOption('4/4');
  await page.getByRole('button', { name: 'Stop', exact: true }).tap();
  check((await page.locator('.playhead').count()) === 0, 'stop clears the playhead');
  const kept = await page.locator('.block .name').allTextContents();
  check(kept.length === 7, `all chords survive meter round trips (${kept.join(' ')})`);

  console.log('sound editor');
  await page.getByRole('button', { name: 'Sound editor' }).tap();
  const editor = page.getByRole('dialog', { name: 'Sound editor' });
  const slide = (id, pos) =>
    editor.locator(`#p-${id}`).evaluate((el, v) => {
      el.value = String(v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, pos);
  const readout = (label) => editor.locator('.param', { hasText: label }).first().locator('.value').textContent();
  check((await editor.locator('.card').count()) === 5, 'chord synth shows its five sections');
  check((await editor.locator('svg').count()) === 2, 'both envelopes are drawn');
  await shot('4-sound-editor');
  for (const tab of await editor.getByRole('tab').allTextContents()) {
    await editor.getByRole('tab', { name: tab, exact: true }).tap();
    await editor.locator('footer .test').tap();
    await page.waitForTimeout(950);
  }
  check(errors.length === 0, 'every instrument plays its test sound without errors');

  await editor.getByRole('tab', { name: 'Bass', exact: true }).tap();
  check((await readout('Cutoff')) === '90.0 Hz', 'bass cutoff starts at its default');
  await slide('cutoff', 700);
  const edited = await readout('Cutoff');
  check(/kHz ↺$/.test(edited), `dragging the slider changes the value (${edited.trim()})`);
  await editor.getByRole('button', { name: 'square', exact: true }).tap();
  await editor.getByRole('button', { name: 'Save as…' }).tap();
  await editor.getByLabel('Preset name').fill('Fat bass');
  await editor.getByRole('button', { name: 'Save', exact: true }).tap();
  await editor.getByRole('button', { name: 'Reset bass' }).tap();
  check((await readout('Cutoff')) === '90.0 Hz', 'reset restores the default');
  await editor.locator('#ed-preset').selectOption({ label: 'Fat bass' });
  check((await readout('Cutoff')) === edited, 'loading the preset brings the edit back');
  await editor.locator('#ed-style').selectOption('trance');
  check((await readout('Cutoff')) === '90.0 Hz', 'each style keeps its own sound');
  await editor.locator('#ed-preset').selectOption({ label: 'Fat bass' });
  check((await readout('Cutoff')) === edited, 'a preset can be loaded into another style');
  await editor.getByRole('button', { name: 'Play', exact: true }).tap();
  for (const pos of [100, 900, 300]) {
    await slide('cutoff', pos);
    await slide('attack', pos);
    await page.waitForTimeout(700);
  }
  for (const tab of ['Chords', 'Kick', 'Hats', 'Mix / FX']) {
    await editor.getByRole('tab', { name: tab, exact: true }).tap();
    for (const input of await editor.locator('input[type=range]').all()) {
      await input.evaluate((el) => {
        el.value = '650';
        el.dispatchEvent(new Event('input', { bubbles: true }));
      });
    }
    await page.waitForTimeout(900);
  }
  check(errors.length === 0, 'sounds can be edited while the song plays');
  await editor.getByRole('button', { name: 'Stop', exact: true }).tap();
  await shot('5-sound-editor-edited');
  await page.waitForTimeout(500);
  await page.reload();
  await page.getByRole('button', { name: 'Sound editor' }).tap();
  await editor.getByRole('tab', { name: 'Bass', exact: true }).tap();
  check((await readout('Cutoff')).includes('↺'), 'edited sounds survive a reload');
  check((await editor.locator('#ed-preset option').allTextContents()).includes('Fat bass'), 'presets survive a reload');
  await editor.locator('#ed-preset').selectOption({ label: 'Fat bass' });
  await editor.getByRole('button', { name: 'Delete preset' }).tap();
  check(!(await editor.locator('#ed-preset option').allTextContents()).includes('Fat bass'), 'preset deleted');
  await editor.getByRole('button', { name: 'Reset all' }).tap();
  check((await readout('Cutoff')) === '90.0 Hz', 'reset all restores the style');
  await editor.locator('#ed-style').selectOption('dnb');
  await editor.getByRole('button', { name: 'Back to song' }).tap();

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
  const tags = json.chords.map((c) => c.intensity ?? '-').join(' ');
  check(json.version === 2 && tags === '1 3 4 6 - 5 -', `the file stores intensity only where it was set (${tags})`);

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
