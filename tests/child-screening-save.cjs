const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('C:/Users/acer/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

const moduleSource = ['measure-check-v283.mjs', 'phc-five-features-v190.mjs']
  .map(name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8')).join('\n')
  .replace(/^import[^\n]*\n/gm, '').replaceAll('export ', '');

const cardSource = fs.readFileSync(path.join(__dirname, '..', 'result-card-v284.mjs'), 'utf8').replaceAll('export ', '');

(async () => {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.setContent('<meta name="phc-release" content="2.0.199">');
    await page.addScriptTag({ content: `
      (() => {
        const simpleRole=()=>false,plain=x=>x,plainDom=()=>{};
        const needsDevelopment = async () => true;
        const invalidateShared = () => {};
        const saveField = (client, name, args) => client.rpc(name, args);
        const {growthCard,developmentCard,elderlyCard,moodCard,resultCardHtml,showResultCard}=(()=>{${cardSource}
          return {growthCard,developmentCard,elderlyCard,moodCard,resultCardHtml,showResultCard}})();
        ${moduleSource}
        const writes = [];
        let rejectDevelopment = true;
        let resolveGrowth;
        let quarterGrowth = null;
        supabase = {
          from() {
            const query = { select: () => query, eq: () => query,
              maybeSingle: async () => ({data: {enabled: true}}) };
            return query;
          },
          async rpc(name, args) {
            if (name === 'screening_plan_for_person_v2023') {
              return {data: {source_pcucode: '06116', source_pid: 1, route: args.p_source_pid === 2
                ? 'school_6_14' : 'child_0_5', age_years: 4, age_months: 57, dspm_target_months: 60}};
            }
            if (name === 'growth_timeline_v204') return {data: []};
            if (name === 'child_quarter_result_v208') {
              return {data: {start: '2026-10-01', growth: quarterGrowth, development: null}};
            }
            writes.push({name, args});
            if (name === 'ensure_screening_session_v2023') return {data: {session_id: 'test-session'}};
            if (name === 'save_growth_screening_v190') {
              return new Promise(resolve => { resolveGrowth = () => {
                quarterGrowth = {weight_kg: args.p_weight_kg, height_cm: args.p_height_cm};
                resolve({data: {ok: true}});
              }; });
            }
            if (name === 'save_child_development_v190') {
              if (rejectDevelopment) {
                rejectDevelopment = false;
                return {error: {message: 'ลองใหม่'}};
              }
              return {data: {ok: true, overall_label: 'ควรประเมินเพิ่มเติม',
                overall_status: 'needs_further_assessment'}};
            }
            throw Error('Unexpected RPC ' + name);
          },
        };
        injectStyle();
        window.screening = {
          open: pid => openAgeScreening('06116', pid, 'เด็กทดสอบ'),
          writes, releaseGrowth: () => resolveGrowth(),
        };
      })();
    ` });

    // Early childhood: weight and height are saved first, development second.
    await page.evaluate(() => screening.open(1));
    const growthSave = page.locator('[data-growth-save]');
    const growthError = page.locator('[data-growth-error]');
    const weight = page.locator('[data-growth-weight]');
    const height = page.locator('[data-growth-height]');
    await growthSave.waitFor();
    assert.equal(await page.locator('[data-child-save]').count(), 0);
    await growthSave.click();
    assert.match(await growthError.textContent(), /กรุณากรอกน้ำหนัก/);
    await weight.fill('15.2');
    await height.fill('29');
    await growthSave.click();
    assert.match(await growthError.textContent(), /ส่วนสูง 30/);
    assert.equal(await page.evaluate(() => screening.writes.length), 0);
    await height.fill('101.5');
    await growthSave.click();
    await page.waitForFunction(() => screening.writes.some(row => row.name === 'save_growth_screening_v190'));
    assert.equal(await growthSave.isDisabled(), true);
    await growthSave.evaluate(button => button.click());
    await page.evaluate(() => screening.releaseGrowth());

    await page.locator('[data-child-development-next]').click();
    const save = page.locator('[data-child-save]');
    const error = page.locator('[data-dev-error]');
    await save.click();
    assert.match(await error.textContent(), /ประเมินพัฒนาการให้ครบ 5 ด้าน/);
    await page.click('[data-all-normal]');
    const motor = page.locator('[data-dev-domain="gross_motor"]');
    await motor.locator('[data-state="observation"]').click();
    await motor.locator('input').first().check();
    // A failed save keeps the answers so only development is retried.
    await save.click();
    await page.waitForFunction(() => document.querySelector('[data-dev-error]').textContent !== '');
    assert.equal(await page.locator('.phc190-overlay').count(), 1);
    assert.equal(await motor.getAttribute('data-status'), 'observation');
    await save.click();
    await page.waitForSelector('.phc190-overlay', { state: 'detached' });
    assert.match(await page.locator('.rc-overlay').textContent(), /แจ้งเจ้าหน้าที่แล้ว[\s\S]*ควรประเมินเพิ่มเติม/);
    await page.click('.rc-done');

    const writes = await page.evaluate(() => screening.writes);
    assert.deepEqual(writes.filter(row => row.name !== 'ensure_screening_session_v2023').map(row => row.name), [
      'save_growth_screening_v190', 'save_child_development_v190', 'save_child_development_v190',
    ]);
    assert.deepEqual(writes.find(row => row.name === 'save_growth_screening_v190').args,
      { p_session_id: 'test-session', p_weight_kg: 15.2, p_height_cm: 101.5 });
    const development = writes.at(-1).args;
    assert.equal(Object.keys(development.p_domains).length, 5);
    assert.equal(development.p_domains.gross_motor, 'observation');
    assert.match(development.p_note, /การเคลื่อนไหว/);
    assert.match(await page.locator('.phc190-toast').textContent(), /บันทึกพัฒนาการแล้ว/);

    await page.evaluate(() => screening.open(2));
    assert.equal(await page.locator('[data-growth-save]').isVisible(), true);
    assert.equal(await page.locator('[data-child-save]').count(), 0);
    console.log('PASS: child screening completeness, double-click, partial failure, development-only retry, auto-close, and school growth');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
