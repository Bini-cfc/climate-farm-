export const ADDIS_AI_TRANSLATE_URL = 'https://api.addisassistant.com/api/v1/translate';

export interface AddisTranslateOptions {
  apiKey?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

export interface AddisTranslateResult {
  translatedText: string;
  usedLiveApi: boolean;
  provider: 'addis-ai' | 'addis-ai-fallback';
  cached: boolean;
}

const AMHARIC_EXACT_FALLBACKS: Record<string, string> = {
  'No drought': 'ድርቅ የለም',
  'Near normal': 'መደበኛ ሁኔታ',
  'Moderately dry': 'መካከለኛ ደረቅ',
  'Moderate drought': 'መካከለኛ ድርቅ',
  'Severely dry': 'ከባድ ደረቅ',
  'Severe drought': 'ከባድ ድርቅ',
  'Extremely dry': 'እጅግ ከባድ ደረቅ',
  'Extreme drought': 'እጅግ ከባድ ድርቅ',
  'Moderately wet': 'መካከለኛ እርጥብ',
  'Very wet': 'በጣም እርጥብ',
  'Severely wet': 'ከባድ እርጥብ',
  'Extremely wet': 'እጅግ ከባድ እርጥብ',
  'Watch / Short-term dryness': 'ክትትል / የአጭር ጊዜ መድረቅ',
  'Watch / Emerging Dryness': 'ክትትል / የመድረቅ አዝማሚያ',
  'Low Drought Risk': 'ዝቅተኛ የድርቅ ስጋት',
  'Elevated Drought Risk': 'ከፍ ያለ የድርቅ ስጋት',
  'High Drought Risk': 'ከፍተኛ የድርቅ ስጋት',
  'Monitoring Only (Forecast Unavailable)': 'ክትትል ብቻ (ትንበያ አይገኝም)',
  'Normal soil moisture': 'መደበኛ የአፈር እርጥበት',
  'Dry soil': 'ደረቅ አፈር',
  'Severely dry soil': 'እጅግ ደረቅ አፈር',
  'Wet soil': 'እርጥብ አፈር',
  'Stressed vegetation': 'ጭንቀት ላይ ያለ እፅዋት',
  'Healthy vegetation': 'ጤናማ እፅዋት',
  'Insufficient data': 'በቂ መረጃ የለም',
  'Rate limited': 'ጥያቄ በጊዜያዊነት ተገድቧል',
  'Service unavailable': 'አገልግሎቱ ለጊዜው አይገኝም',
  Unavailable: 'አይገኝም',
  'Above normal tendency': 'ከመደበኛ በላይ አዝማሚያ',
  'Near normal tendency': 'ወደ መደበኛ የቀረበ አዝማሚያ',
  'Below normal tendency': 'ከመደበኛ በታች አዝማሚያ',
  'Rainfall forecast retrieved successfully.': 'የዝናብ ትንበያ በተሳካ ሁኔታ ተገኝቷል።',
  'Showing previously retrieved valid forecast.': 'ቀደም ሲል የተገኘ ትክክለኛ የዝናብ ትንበያ እየታየ ነው።',
  'Showing previously retrieved valid climate and drought observations.':
    'ቀደም ሲል የተገኙ ትክክለኛ የአየር ንብረት እና የድርቅ መረጃዎች እየታዩ ናቸው።',
  'Climate observations and drought indices successfully retrieved.':
    'የአየር ንብረት መረጃዎች እና የድርቅ ጠቋሚዎች በተሳካ ሁኔታ ተገኝተዋል።',
  'ClimateFarm AI': 'ክላይሜትፋርም AI',
};

const translationCache = new Map<string, string>();
const inFlightTranslations = new Map<string, Promise<AddisTranslateResult>>();

function isNumericOrCodeOnly(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return true;
  // Do not send pure numbers, coordinates, ISO dates, or units-only strings to an LLM translator
  return /^[\d\s.,+\-:%°/()]+$/.test(trimmed);
}

export function clearAddisTranslationCacheForTests(): void {
  translationCache.clear();
  inFlightTranslations.clear();
}

export function lookupFallbackAmharic(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return text;
  if (AMHARIC_EXACT_FALLBACKS[trimmed]) {
    return AMHARIC_EXACT_FALLBACKS[trimmed];
  }
  return text;
}

export async function translateTextToAmharicWithAddisAi(
  text: string,
  options: AddisTranslateOptions = {}
): Promise<AddisTranslateResult> {
  const trimmed = text.trim();
  if (!trimmed || isNumericOrCodeOnly(trimmed)) {
    return {
      translatedText: text,
      usedLiveApi: false,
      provider: 'addis-ai-fallback',
      cached: false,
    };
  }

  // Always preserve exact canonical Amharic dictionary matches deterministically
  if (AMHARIC_EXACT_FALLBACKS[trimmed]) {
    return {
      translatedText: AMHARIC_EXACT_FALLBACKS[trimmed],
      usedLiveApi: false,
      provider: 'addis-ai-fallback',
      cached: true,
    };
  }

  const cached = translationCache.get(trimmed);
  if (cached) {
    return {
      translatedText: cached,
      usedLiveApi: false,
      provider: 'addis-ai',
      cached: true,
    };
  }

  const pending = inFlightTranslations.get(trimmed);
  if (pending) {
    return pending;
  }

  const apiKey = options.apiKey ?? process.env.ADDIS_API_KEY ?? process.env.ADDIS_AI_API_KEY;
  if (!apiKey || apiKey === 'MY_ADDIS_API_KEY') {
    return {
      translatedText: lookupFallbackAmharic(trimmed),
      usedLiveApi: false,
      provider: 'addis-ai-fallback',
      cached: false,
    };
  }

  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? 6000;

  const task = (async (): Promise<AddisTranslateResult> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(ADDIS_AI_TRANSLATE_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
        },
        body: JSON.stringify({
          text: trimmed,
          source_language: 'en',
          target_language: 'am',
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Addis AI HTTP ${response.status}`);
      }

      const payload = (await response.json()) as {
        text?: string;
        translated_text?: string;
        translation?: string;
        data?: { text?: string };
      };
      const translated =
        payload.text ??
        payload.translated_text ??
        payload.translation ??
        payload.data?.text;

      if (typeof translated === 'string' && translated.trim().length > 0) {
        const clean = translated.trim();
        translationCache.set(trimmed, clean);
        return {
          translatedText: clean,
          usedLiveApi: true,
          provider: 'addis-ai',
          cached: false,
        };
      }

      throw new Error('Addis AI response missing translated text field');
    } catch {
      return {
        translatedText: lookupFallbackAmharic(trimmed),
        usedLiveApi: false,
        provider: 'addis-ai-fallback',
        cached: false,
      };
    } finally {
      clearTimeout(timer);
      inFlightTranslations.delete(trimmed);
    }
  })();

  inFlightTranslations.set(trimmed, task);
  return task;
}

export async function translateBatchToAmharicWithAddisAi(
  texts: string[],
  options: AddisTranslateOptions = {}
): Promise<{
  translations: string[];
  usedLiveApi: boolean;
  provider: 'addis-ai' | 'addis-ai-fallback';
}> {
  const results = await Promise.all(
    texts.map((item) => translateTextToAmharicWithAddisAi(item, options))
  );
  const usedLiveApi = results.some((r) => r.usedLiveApi);
  return {
    translations: results.map((r) => r.translatedText),
    usedLiveApi,
    provider: usedLiveApi ? 'addis-ai' : 'addis-ai-fallback',
  };
}
