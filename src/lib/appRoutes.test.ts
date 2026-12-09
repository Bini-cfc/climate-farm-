import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAppUrl, parseAppRoute } from './appRoutes';

test('parseAppRoute defaults root path to landing page', () => {
  assert.deepEqual(parseAppRoute('/', ''), { mode: 'landing', tab: 'overview' });
  assert.deepEqual(parseAppRoute('', ''), { mode: 'landing', tab: 'overview' });
});

test('parseAppRoute routes /dashboard, ?autostart=1, and ?view= tabs into dashboard mode', () => {
  assert.deepEqual(parseAppRoute('/dashboard', ''), { mode: 'dashboard', tab: 'overview' });
  assert.deepEqual(parseAppRoute('/', '?autostart=1'), { mode: 'dashboard', tab: 'overview' });
  assert.deepEqual(parseAppRoute('/dashboard', '?view=rainfall'), { mode: 'dashboard', tab: 'rainfall' });
  assert.deepEqual(parseAppRoute('/', '?view=drought'), { mode: 'dashboard', tab: 'drought' });
  assert.deepEqual(parseAppRoute('/dashboard', '?view=validation'), { mode: 'dashboard', tab: 'validation' });
});

test('buildAppUrl produces clean URLs for landing and dashboard tabs', () => {
  assert.equal(buildAppUrl('landing'), '/');
  assert.equal(buildAppUrl('dashboard', 'overview'), '/dashboard');
  assert.equal(buildAppUrl('dashboard', 'rainfall'), '/dashboard?view=rainfall');
  assert.equal(buildAppUrl('dashboard', 'drought'), '/dashboard?view=drought');
});
