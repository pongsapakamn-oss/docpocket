import test from 'node:test';
import assert from 'node:assert/strict';
import { visibleHeight, installViewportSizing } from '../src/viewport.js';

test('viewport sizing follows usable space, including reported 812px iOS viewport', () => {
  assert.equal(visibleHeight(812, {height:812, scale:1}), 812);
  assert.equal(visibleHeight(874, {height:812, scale:1}), 812);
  assert.equal(visibleHeight(812, {height:874, scale:1}), 874);
  assert.equal(visibleHeight(874, {height:500, scale:1}), 500); // keyboard
  assert.equal(visibleHeight(874, {height:437, scale:2}), 874); // zoom
  assert.equal(visibleHeight(667), 667);
  assert.equal(visibleHeight(667, {height:0, scale:1}), 667);
  assert.equal(visibleHeight(0), null);
});

test('launch, resize and returning to the app update height without cumulative growth', () => {
  const win = new EventTarget(), doc = new EventTarget(), viewport = new EventTarget();
  let value, frame, writes = 0;
  const style = {
    getPropertyValue: () => value,
    setProperty: (key, next) => { assert.equal(key, '--viewport-height'); value = next; writes++; }
  };
  Object.assign(win, {innerHeight:812, visualViewport:viewport, requestAnimationFrame:fn => {frame=fn; return 1;}});
  Object.assign(viewport, {height:812,scale:1});
  Object.assign(doc, {documentElement:{style},hidden:false});
  installViewportSizing(win,doc);
  assert.equal(value,'812px');
  for(const type of ['resize','orientationchange','pageshow']) win.dispatchEvent(new Event(type));
  frame();
  assert.equal(writes,1);
  viewport.height = 500;
  viewport.dispatchEvent(new Event('resize'));
  frame();
  assert.equal(value,'500px');
  viewport.height = 874;
  doc.dispatchEvent(new Event('visibilitychange'));
  frame();
  assert.equal(value,'874px');
  viewport.height = 0;
  win.innerHeight = 0;
  win.dispatchEvent(new Event('resize'));
  frame();
  assert.equal(value,'874px');
});
