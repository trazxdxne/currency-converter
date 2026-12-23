import type { CompiledEngine, CurrenciesApi } from './ext';

export interface ParsedQuickInput {
  detectedCode: string;
  cleanAmount: string;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Extracts a currency token from a typed or pasted Quick Converter string when digits
 * are also present (e.g. "$1.5k" -> { USD, "1.5k" }, "250 EUR" -> { EUR, "250" }).
 * Returns null when no digits or no recognized currency token are present.
 */
export function parseQuickInput(
  raw: string,
  currencies: CurrenciesApi,
  engine: CompiledEngine
): ParsedQuickInput | null {
  const trimmed = raw.trim();
  if (!trimmed || !/\d/.test(trimmed)) return null;

  const evalRes = engine.evaluate(trimmed, { ignoreEnabledFilter: false });
  if (!evalRes.ok && evalRes.reason !== 'disabled_currency' && evalRes.reason !== 'same_currency') {
    return null;
  }

  const detectedCode = evalRes.from;
  if (!detectedCode) return null;

  const normalized = currencies.normalizeCurrencyCode(detectedCode);
  if (!normalized) return null;

  const symbol = currencies.getSymbol(normalized);
  const candidates = [
    symbol,
    normalized,
    normalized === 'USD' ? 'US$' : '',
    normalized === 'CAD' ? 'C$' : '',
    normalized === 'AUD' ? 'A$' : '',
    normalized === 'NZD' ? 'NZ$' : '',
    normalized === 'SGD' ? 'S$' : '',
    normalized === 'HKD' ? 'HK$' : '',
    normalized === 'BRL' ? 'R$' : '',
    normalized === 'UAH' ? 'грн.' : '',
    normalized === 'UAH' ? 'грн' : '',
    normalized === 'RUB' ? 'руб.' : '',
    normalized === 'RUB' ? 'руб' : ''
  ]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);

  let stripped = trimmed;
  for (const token of candidates) {
    const isAsciiWord = /^[A-Za-z]+$/.test(token);
    const re = isAsciiWord
      ? new RegExp(
          `(?<![A-Za-z\\u0400-\\u04FF])${escapeRegExp(token)}(?![A-Za-z\\u0400-\\u04FF])`,
          'i'
        )
      : new RegExp(escapeRegExp(token), 'i');
    if (re.test(stripped)) {
      stripped = stripped.replace(re, ' ');
      break;
    }
  }

  const cleanAmount = stripped
    .replace(/[,-]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleanAmount || !/\d/.test(cleanAmount)) return null;
  return { detectedCode: normalized, cleanAmount };
}
