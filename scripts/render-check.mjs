// ============================================================
//  Modal render check
//
//  Renders every lazily-loaded modal server-side. A component that lost a
//  reference when it was extracted throws a ReferenceError here — something a
//  successful build does NOT catch, because an undefined identifier inside a
//  function body is a runtime error, not a compile error.
//
//  This is not theoretical: it caught three modals that used <React.Fragment>
//  without importing React, all of which built cleanly and would have rendered
//  a blank screen on open.
//
//    node scripts/render-check.mjs
//
//  Exit code 0 = every modal renders, 1 = at least one throws.
// ============================================================
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createRequire } from 'module';
import { renderToString } from 'react-dom/server';
import React from 'react';
import fs from 'fs';
import path from 'path';

const require = createRequire(import.meta.url);

const PROPS = {
  Discovery:            { onClose(){}, open(){}, toggle(){}, dark:false },
  SettingsPages:        { form:{ networkName:'Home', subnet:'192.0.2', dhcpEnabled:true, dhcpStart:'1', dhcpEnd:'170', staticStart:'171', staticEnd:'254', fixedInDHCP:'6, 50' }, subnet:'192.0.2', cidr:'192.0.2.0/24', showFree:true },
  Monitoring:           { onClose(){},toggle(){},dark:false },
  HelpModal:            { onClose(){} },
  BackupCloudSection:   {},
  ImportModal:          { networkConfig:{ subnet:'192.168.0', dhcpEnabled:true, dhcpStart:'192.168.0.100', dhcpEnd:'192.168.0.200', staticStart:1, staticEnd:99 }, onImport(){}, onClose(){} },
  DomainsView:          { onClose(){} },
  ARPScanModal:         { subnet:'192.168.0', networkConfig:{ subnet:'192.168.0', dhcpEnabled:true, dhcpStart:'192.168.0.100', dhcpEnd:'192.168.0.200' }, onImport(){}, onClose(){} },
  ProxmoxImportModal:   { onImport(){}, onClose(){} },
  SubnetVisuiserModal:  { network:{ subnet:'192.168.0', dhcpEnabled:true, dhcpStart:'192.168.0.100', dhcpEnd:'192.168.0.200', staticStart:1, staticEnd:99 }, ipData:[{ ip:'192.168.0.5', assetName:'NAS' }], onClose(){} },
  CIDRCalculatorModal:  { onClose(){} },
  WhatsNewModal:        { releases: [{ version: '2.14.0', title: 'A release', paragraphs: ['Some **bold** text and `code`.'] }], onClose(){} },
};

global.fetch = () => new Promise(() => {});          // never resolves; effects do not run in SSR anyway
global.document = { activeElement: null, addEventListener(){}, removeEventListener(){} };
global.window = { addEventListener(){}, removeEventListener(){}, location:{ origin:'http://x' } };
global.localStorage = { getItem: () => null, setItem(){}, removeItem(){} };

let failures = 0;
for (const name of Object.keys(PROPS)) {
  const outfile = path.resolve('.render-check', `${name}.cjs`);
  try {
    await build({
      entryPoints: [path.resolve(name === 'SettingsPages' ? 'src' : 'src/modals', `${name}.jsx`)],
      bundle: true, platform: 'node', format: 'cjs', outfile,
      external: ['react', 'react-dom', 'lucide-react', 'xlsx', 'qrcode'],
      loader: { '.jsx': 'jsx' }, jsx: 'automatic', logLevel: 'silent',
    });
    const module = require(outfile);
    const Comp = name === 'SettingsPages' ? module.NetworkSettings : module.default;
    const html = renderToString(React.createElement(Comp, PROPS[name]));
    if (name === 'SettingsPages') {
      const ids = module.settingsSections.map(section => section.id);
      assert.equal(ids.length, 19);
      for (const id of ['inbox', 'preferences', 'users', 'roles']) assert.ok(ids.includes(id), id);
      assert.equal(new Set(ids).size, ids.length);
      assert.match(html, /DHCP reservations/);
      assert.match(html, /<b>170<\/b>/);
      const off = renderToString(React.createElement(Comp, {...PROPS[name], form:{...PROPS[name].form,dhcpEnabled:false}}));
      assert.doesNotMatch(off, /DHCP reservations/);
      assert.match(off, /Static range/);
    }
    if (['DomainsView','Monitoring'].includes(name)) {
      assert.match(html, /favicon.svg/);
      assert.match(html, /IP Address Manager/);
      assert.match(html, /Switch theme/);
    }
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failures++;
    const msg = String(err.message || err).split('\n').slice(0, 3).join(' | ');
    console.log(`  FAIL  ${name}\n        ${msg}`);
  } finally {
    fs.rmSync(outfile, { force: true });
  }
}
console.log(failures ? `\n  ${failures} modal(s) failed to render` : '\n  All '+Object.keys(PROPS).length+' modals render.');
process.exit(failures ? 1 : 0);
