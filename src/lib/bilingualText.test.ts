import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bi,
  formatCoordsLabel,
  txAgroZone,
  txDroughtStatus,
  txDynamicSummary,
  txPlaceName,
} from './bilingualText';

test('bi selects English and Amharic copy accurately', () => {
  assert.equal(bi('en', 'Climate Overview', 'የአየር ንብረት አጠቃላይ እይታ'), 'Climate Overview');
  assert.equal(bi('am', 'Climate Overview', 'የአየር ንብረት አጠቃላይ እይታ'), 'የአየር ንብረት አጠቃላይ እይታ');
});

test('txPlaceName translates bidirectionally between English and Amharic', () => {
  assert.equal(txPlaceName('am', 'Afar Region'), 'አፋር ክልል');
  assert.equal(txPlaceName('en', 'አፋር ክልል'), 'Afar Region');
  assert.equal(txPlaceName('am', 'Debre Markos, Amhara Region'), 'ደብረ ማርቆስ፣ አማራ ክልል');
  assert.equal(txPlaceName('en', 'ደብረ ማርቆስ፣ አማራ ክልል'), 'Debre Markos, Amhara Region');
  assert.equal(txPlaceName('en', '11.7500°ሰ, 40.9500°ም'), '11.7500°N, 40.9500°E');
});

test('txDroughtStatus, txDynamicSummary, txAgroZone, and coordinates localize cleanly', () => {
  assert.equal(txDroughtStatus('en', 'Severely dry'), 'Severely dry');
  assert.equal(txDroughtStatus('am', 'Severely dry'), 'ከባድ ደረቅ');
  assert.equal(txAgroZone('en', 'Dega'), 'Dega');
  assert.equal(txAgroZone('am', 'Dega'), 'ደጋ');
  assert.equal(formatCoordsLabel('en', 11.75, 40.95, 2), '11.75°N, 40.95°E');
  assert.equal(formatCoordsLabel('am', 11.75, 40.95, 2), '11.75°ሰ, 40.95°ም');
  assert.match(
    txDynamicSummary('en', 'Severe arid water-balance deficit (15 mm rain vs 409 mm ET0 over 60 days; Aridity Index 0.06)'),
    /^Severe arid water-balance deficit/
  );
  assert.match(
    txDynamicSummary('am', 'Severe arid water-balance deficit (15 mm rain vs 409 mm ET0 over 60 days; Aridity Index 0.06)'),
    /በደረቅ ቆላ ከባድ የውሃ እጥረት/
  );
});
