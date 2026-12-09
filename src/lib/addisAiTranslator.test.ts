import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADDIS_AI_TRANSLATE_URL,
  clearAddisTranslationCacheForTests,
  translateBatchToAmharicWithAddisAi,
  translateTextToAmharicWithAddisAi,
} from './addisAiTranslator';

test('Addis AI translator calls official /api/v1/translate endpoint with x-api-key and caches result', async () => {
  clearAddisTranslationCacheForTests();
  let calls = 0;
  const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls += 1;
    assert.equal(String(input), ADDIS_AI_TRANSLATE_URL);
    assert.equal(init?.method, 'POST');
    const headers = init?.headers as Record<string, string>;
    assert.equal(headers['x-api-key'], 'test-addis-key');
    const body = JSON.parse(String(init?.body)) as {
      text: string;
      source_language: string;
      target_language: string;
    };
    assert.equal(body.source_language, 'en');
    assert.equal(body.target_language, 'am');
    assert.equal(body.text, 'Heavy convective rain expected tomorrow afternoon.');
    return new Response(
      JSON.stringify({ text: 'ነገ ከሰዓት በኋላ ከባድ ዝናብ ይጠበቃል።' }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  const first = await translateTextToAmharicWithAddisAi(
    'Heavy convective rain expected tomorrow afternoon.',
    { apiKey: 'test-addis-key', fetchImpl: mockFetch }
  );
  assert.equal(first.usedLiveApi, true);
  assert.equal(first.provider, 'addis-ai');
  assert.equal(first.translatedText, 'ነገ ከሰዓት በኋላ ከባድ ዝናብ ይጠበቃል።');

  // Second call should hit cache without repeating network call
  const second = await translateTextToAmharicWithAddisAi(
    'Heavy convective rain expected tomorrow afternoon.',
    { apiKey: 'test-addis-key', fetchImpl: mockFetch }
  );
  assert.equal(second.cached, true);
  assert.equal(second.translatedText, 'ነገ ከሰዓት በኋላ ከባድ ዝናብ ይጠበቃል።');
  assert.equal(calls, 1);
});

test('Addis AI translator falls back gracefully when API key is missing or HTTP fails without touching numbers', async () => {
  clearAddisTranslationCacheForTests();
  const prevKey = process.env.ADDIS_API_KEY;
  delete process.env.ADDIS_API_KEY;

  try {
    const canonical = await translateTextToAmharicWithAddisAi('Moderate drought');
    assert.equal(canonical.translatedText, 'መካከለኛ ድርቅ');

    const numOnly = await translateTextToAmharicWithAddisAi('10.320°N, 37.760°E');
    assert.equal(numOnly.translatedText, '10.320°N, 37.760°E');

    const failingFetch = (async () => new Response('Rate limited', { status: 429 })) as typeof fetch;
    const batch = await translateBatchToAmharicWithAddisAi(
      ['Severe drought', 'Custom unmapped diagnostic message'],
      { apiKey: 'test-addis-key', fetchImpl: failingFetch }
    );
    assert.equal(batch.translations[0], 'ከባድ ድርቅ');
    assert.equal(batch.translations[1], 'Custom unmapped diagnostic message');
  } finally {
    if (prevKey !== undefined) {
      process.env.ADDIS_API_KEY = prevKey;
    }
  }
});
