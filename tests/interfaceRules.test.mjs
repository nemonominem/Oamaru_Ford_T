// C-149: the rules of the on-screen interface that a test can hold without a browser.
// The browser half (real sizes at desktop and phone width, pictures) is tools/visual/uishots.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FolderTabs, FOLDER_TAB_STYLE } from '../src/components/FolderTabs.tsx';
import { formatPlace } from '../src/components/InstrumentPill.tsx';

const INTERFACE_DIRS = ['src/components', 'src/help'];
const interfaceFiles = INTERFACE_DIRS.flatMap((d) =>
  readdirSync(d).filter((f) => f.endsWith('.tsx')).map((f) => `${d}/${f}`),
).concat('src/App.tsx');

function tabsOf(html) {
  return [...html.matchAll(/<button[^>]*role="tab"[^>]*>/g)].map(([tag]) => ({
    open: /aria-selected="true"/.test(tag),
    top: Number(/border-top:(\d+)px solid/.exec(tag)?.[1] ?? 0),
    left: Number(/border-left:(\d+)px solid/.exec(tag)?.[1] ?? 0),
    right: Number(/border-right:(\d+)px solid/.exec(tag)?.[1] ?? 0),
    minHeight: Number(/min-height:(\d+)px/.exec(tag)?.[1] ?? 0),
  }));
}

test('folder tabs: every tab is a bordered box on a baseline, the open tab has the stronger outline', () => {
  for (const layout of ['fill', 'hug']) {
    const html = renderToStaticMarkup(
      createElement(FolderTabs, {
        ariaLabel: 'Pages',
        layout,
        active: 'b',
        onChange: () => {},
        tabs: [{ id: 'a', label: 'Journal' }, { id: 'b', label: 'Driving' }, { id: 'c', label: 'World', badge: '3' }],
      }),
    );
    assert.match(html, /role="tablist"[^>]*border-bottom:2px solid/, 'the strip draws the baseline');
    const tabs = tabsOf(html);
    assert.equal(tabs.length, 3);
    assert.equal(tabs.filter((t) => t.open).length, 1);
    for (const t of tabs) {
      assert.ok(t.top >= 1 && t.left >= 1 && t.right >= 1, `${layout}: a tab without an outline`);
      assert.ok(t.minHeight >= 44, `${layout}: a tab under 44 px (${t.minHeight})`);
    }
    const open = tabs.find((t) => t.open);
    for (const t of tabs.filter((x) => !x.open)) assert.ok(open.top > t.top, 'open tab outline is stronger');
    assert.match(html, />Journal</, 'the name is in the tab, not only in a tooltip');
    assert.doesNotMatch(html, /sr-only/, 'a tab name is never hidden');
  }
  assert.ok(FOLDER_TAB_STYLE.openWidthPx > FOLDER_TAB_STYLE.closedWidthPx);
});

test('there is one tab strip: no other file builds its own tabs', () => {
  for (const f of interfaceFiles) {
    if (f.endsWith('/FolderTabs.tsx')) continue;
    assert.doesNotMatch(readFileSync(f, 'utf8'), /role="tab(list)?"/, `${f} builds its own tabs; use FolderTabs`);
  }
});

// Text under 11 px. The three files listed still have some (see ISSUES.md C-149, "left"); the numbers can only go down.
const SMALL_TEXT_ALLOWED = {
  'src/components/ControlsHintOverlay.tsx': 11,
  'src/components/MinimapOverlay.tsx': 2,
  'src/components/MobileTouchControls.tsx': 5,
};
test('no interface text under 11 px outside the listed files', () => {
  for (const f of interfaceFiles) {
    const small = [...readFileSync(f, 'utf8').matchAll(/text-\[(\d+(?:\.\d+)?)px\]/g)].filter((m) => Number(m[1]) < 10.5).length;
    assert.ok(small <= (SMALL_TEXT_ALLOWED[f] ?? 0), `${f}: ${small} text sizes under 10.5 px (allowed ${SMALL_TEXT_ALLOWED[f] ?? 0})`);
  }
});

test('race place is written as a spectator says it', () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 23].map(formatPlace),
    ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd']);
});
