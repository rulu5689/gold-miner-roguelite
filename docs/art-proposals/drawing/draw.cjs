// node draw.cjs A,B,C [scene|close|both]
const fs = require('fs'); const { chromium } = require('playwright'); const d = JSON.parse(fs.readFileSync(__dirname + '/now.json')); d.items = d.items.filter(i => !(i[0] === 'rock_large' && Math.hypot(i[1] - 998, i[2] - 287) < 30));
(async () => { const b = await chromium.launch({ args: ['--allow-file-access-from-files'] }); const [l = 'A,B,C', what = 'both'] = process.argv.slice(2);
  for (const k of l.split(',')) { const p = await b.newPage(); p.on('pageerror', e => console.log(k, e.message)); await p.goto('file://' + __dirname + '/page.html'); for (const w of what === 'both' ? ['scene', 'close'] : [what]) { const t = Date.now(), u = await p.evaluate(([w, k, d]) => window[w](k, d), [w, k, d]).catch(e => console.log(k, w, e.message.slice(0, 300))); if (u) fs.writeFileSync(`${__dirname}/${k}-${w}.png`, Buffer.from(u.split(',')[1], 'base64')); console.log(k, w, Date.now() - t, 'ms'); } await p.close(); }
  await b.close(); })();
