import { currencySymbol } from './currencies';

// ISO 4217 List One codes with defined minor units. Keep the table shared
// so a device and the server interpret an amount with the same precision.
// https://www.six-group.com/en/products-services/financial-information/market-reference-data/data-standards.html
const currencyDigits = new Map([
  [0, 'BIF CLP DJF GNF ISK JPY KMF KRW PYG RWF UGX UYI VND VUV XAF XOF XPF'],
  [2, 'AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BMD BND BOB BOV BRL BSD BTN BWP BYN BZD CAD CDF CHE CHF CHW CNY COP COU CRC CUP CVE CZK DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GTQ GYD HKD HNL HTG HUF IDR ILS INR IRR JMD KES KGS KHR KPW KYD KZT LAK LBP LKR LRD LSL MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MXV MYR MZN NAD NGN NIO NOK NPR NZD PAB PEN PGK PHP PKR PLN QAR RON RSD RUB SAR SBD SCR SDG SEK SGD SHP SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TOP TRY TTD TWD TZS UAH USD USN UYU UZS VED VES WST XAD XCD XCG YER ZAR ZMW ZWG'],
  [3, 'BHD IQD JOD KWD LYD OMR TND'],
  [4, 'CLF UYW'],
].flatMap(([digits, codes]) => String(codes).split(' ').map(code => [code, Number(digits)] as const)));

export function currencyCode(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Z][A-Z0-9]{2,7}$/.test(value)) {
    throw new Error('Use 3–8 letters or digits, starting with a letter.');
  }
  return value;
}

export function minorUnits(value: unknown, minimum = 0, message = 'Enter a valid amount.'): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < minimum) throw new Error(message);
  return value;
}

export function parseDecimal(input: string, digits: number): number {
  const match = /^(\d*)(?:[.,](\d+))?$/.exec(input.trim());
  if (!match || !(match[1] || match[2])) throw new Error('Enter a nonnegative amount.');
  const fraction = match[2] ?? '';
  if (fraction.length > digits) {
    throw new Error(digits === 0 ? 'Enter a whole number.' : `Use at most ${digits} decimal places.`);
  }
  const value = Number(match[1] + fraction.padEnd(digits, '0'));
  return minorUnits(value, 0, 'This amount is too large.');
}

// Custom currencies use the same precision on every device and on the server.
const precision = (code: string) => currencyDigits.get(currencyCode(code)) ?? 2;
export const parseMoney = (input: string, code: string) => parseDecimal(input, precision(code));

export function decimalAmount(value: number | bigint, digits: number) {
  const amount = BigInt(value);
  const absolute = (amount < 0n ? -amount : amount).toString().padStart(digits + 1, '0');
  const decimal = digits ? `${absolute.slice(0, -digits)}.${absolute.slice(-digits)}` : absolute;
  return amount < 0n ? `-${decimal}` : decimal;
}

export const moneyInput = (value: number | bigint, code: string) => decimalAmount(value, precision(code));
export const moneyLabel = (value: number | bigint, code: string) => `${code} ${moneyInput(value, code)}`;
export const moneyDisplay = (value: number | bigint, code: string) => `${currencySymbol(code)} ${moneyInput(value, code)}`;
