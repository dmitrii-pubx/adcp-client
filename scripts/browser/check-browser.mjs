// Serves the repo statically, loads browser-test/ (a subfolder, like a GitHub Pages project site)
// in headless Chrome, and checks the three-agent flow.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(import.meta.dirname, '../..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };

const server = http.createServer((req, res) => {
  const file = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}/browser-test/index.html`;

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  page.on('console', message => {
    if (message.type() === 'error' || process.env.VERBOSE)
      console.error(`[console.${message.type()}] ${message.text()}`);
  });
  page.on('requestfailed', request => console.error(`[request failed] ${request.url()}`));
  page.on('response', response => {
    if (response.status() >= 400 && !response.url().endsWith('/favicon.ico')) {
      console.error(`[http ${response.status()}] ${response.url()}`);
    }
  });
  const requests = [];
  page.on('request', request => requests.push(new URL(request.url()).pathname));
  const started = Date.now();
  if (process.env.PROTOCOLS)
    await page.addInitScript(
      p => {
        window.__protocols = p;
      },
      process.env.PROTOCOLS === 'all' ? undefined : process.env.PROTOCOLS.split(',')
    );
  await page.goto(url);
  try {
    await page.waitForFunction(() => window.__adcp !== undefined, null, { timeout: 60_000 });
  } catch (error) {
    console.error(`requested:\n${requests.join('\n')}`);
    throw error;
  }
  const report = await page.evaluate(() => window.__adcp);
  const elapsed = Date.now() - started;

  if (report.error) throw new Error(`page failed:\n${report.error}`);
  const { results, validation, wire } = report;
  console.log(JSON.stringify({ results, validation }, null, 2));
  console.log(
    wire
      .filter(m => m.method === 'tools/call')
      .map(m => `${m.from} -> ${m.to}: ${m.tool}`)
      .join('\n')
  );
  console.log(`loaded ${requests.filter(p => p.endsWith('.js')).length} scripts in ${elapsed} ms`);

  assert.equal(results.syncPlans.status, 'active');
  assert.equal(results.getProducts.count, 1);
  assert.equal(results.createMediaBuy3000.success, true);
  assert.equal(results.createMediaBuy3000.governance, 'approved');
  assert.equal(results.createMediaBuy3000.adcpVersion, '3.2');
  assert.equal(results.createMediaBuy4000.success, false);
  assert.equal(results.createMediaBuy4000.governance, 'denied');
  const calls = wire.filter(m => m.method === 'tools/call').map(m => `${m.from}>${m.to}:${m.tool}`);
  assert.ok(calls.includes('seller>governance:check_governance'), 'seller must re-check governance');
  assert.ok(calls.includes('buyer>governance:report_plan_outcome'), 'buyer must report the outcome');
  assert.equal(validation.invalidResponse.success, false);
  assert.match(validation.invalidResponse.error, /reporting_capabilities|pricing_options|publisher_properties/);
  assert.equal(validation.invalidRequest.code, 'VALIDATION_ERROR');
  assert.match(validation.invalidRequest.message, /packages/);
  assert.deepEqual(errors, []);
  console.log('browser check passed');
} finally {
  await browser.close();
  server.close();
}
