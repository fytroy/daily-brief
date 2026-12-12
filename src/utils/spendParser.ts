import type { SpendEntry } from '../types';
import { getDateKey } from './dates';

export interface ParsedSpend {
  amount: number;
  fee: number;
  currency: string;
  merchant: string;
  category: string;
  reference?: string;
  source: SpendEntry['source'];
}

const CATEGORY_RULES: { category: string; regex: RegExp }[] = [
  {
    category: 'Food & Coffee',
    regex: /\b(java|artcaffe|kfc|chicken|pizza|cafe|coffee|restaurant|hotel|bakery|naivas|carrefour|quickmart|chandarana|lunch|dinner|breakfast|food|meal)\b/i,
  },
  {
    category: 'Transport',
    regex: /\b(uber|bolt|little|fuel|shell|total|rubis|oil|petrol|parking|matatu|bus|train|sgr|flight|kq|jambojet)\b/i,
  },
  {
    category: 'Airtime & Data',
    regex: /\b(airtime|safaricom|airtel|bundles|data|wifi|zuku|faiba|starlink)\b/i,
  },
  {
    category: 'Bills & Utilities',
    regex: /\b(kplc|kenya power|token|water|rent|dstv|netflix|spotify|apple|icloud|google|aws|gcp|bill|paybill)\b/i,
  },
  {
    category: 'Transfer',
    regex: /\b(sent to|withdraw|agent|pochi|m-shwari|fuliza)\b/i,
  },
];

function inferCategory(text: string): string {
  for (const rule of CATEGORY_RULES) {
    if (rule.regex.test(text)) return rule.category;
  }
  return 'General';
}

function parseAmountString(raw: string): number {
  const num = Number(raw.replace(/,/g, ''));
  return Number.isFinite(num) ? Math.round(num * 100) / 100 : 0;
}

function titleCase(str: string): string {
  return str
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\b\w+/g, (w) =>
      w.length <= 2 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1).toLowerCase()
    );
}

/**
 * Parses M-Pesa confirmation SMS, bank/card debit SMS, or quick shorthand ("450 coffee").
 */
export function parseSpendText(input: string, defaultCurrency = 'KES'): ParsedSpend | null {
  const text = input.trim();
  if (!text) return null;

  const isMpesa = /\b(m-?pesa|ksh|confirmed\.)/i.test(text);

  // Extract M-Pesa reference code (e.g. "TL48K92XYZ Confirmed.")
  const refMatch = text.match(/^([A-Z0-9]{8,12})\s+Confirmed\b/i);
  const reference = refMatch ? refMatch[1].toUpperCase() : undefined;

  // Extract transaction cost if present ("Transaction cost, Ksh23.00")
  let fee = 0;
  const feeMatch = text.match(/transaction\s+cost[,:\s]+(?:ksh|kes|usd|eur|gbp|\$)?\s*([\d,]+(?:\.\d{1,2})?)/i);
  if (feeMatch) {
    fee = parseAmountString(feeMatch[1]);
  }

  // Primary amount patterns (currency prefix or standalone leading number)
  let amount = 0;
  let currency = defaultCurrency;

  const currencyAmountMatch = text.match(
    /(?:paid|sent|bought|withdraw(?:n)?|spent|charged|debited|of)?\s*\b(Ksh|KES|USD|EUR|GBP)\s*\.?\s*([\d,]+(?:\.\d{1,2})?)/i
  );
  const dollarMatch = text.match(/\$\s*([\d,]+(?:\.\d{1,2})?)/);
  const shorthandMatch = text.match(/^([\d,]+(?:\.\d{1,2})?)\s+(.+)$/);
  const bareNumberMatch = text.match(/^([\d,]+(?:\.\d{1,2})?)$/);

  if (currencyAmountMatch) {
    const rawCur = currencyAmountMatch[1].toUpperCase();
    currency = rawCur === 'KSH' ? 'KES' : rawCur;
    amount = parseAmountString(currencyAmountMatch[2]);
  } else if (dollarMatch) {
    currency = 'USD';
    amount = parseAmountString(dollarMatch[1]);
  } else if (shorthandMatch) {
    amount = parseAmountString(shorthandMatch[1]);
  } else if (bareNumberMatch) {
    amount = parseAmountString(bareNumberMatch[1]);
  }

  if (amount <= 0) return null;

  // Extract merchant / recipient
  let merchant = '';
  const paidToMatch = text.match(
    /(?:paid to|sent to|at|to|from)\s+([A-Za-z0-9&'.\- ]{2,42}?)(?=\s+(?:on\s+\d|for account|account|new\s+m-?pesa|\d{10}|07\d|01\d|via)|\.|$)/i
  );
  if (paidToMatch) {
    merchant = titleCase(paidToMatch[1]);
  } else if (/airtime/i.test(text)) {
    merchant = 'Airtime';
  } else if (shorthandMatch) {
    merchant = titleCase(shorthandMatch[2].slice(0, 42));
  } else {
    merchant = isMpesa ? 'M-Pesa Spend' : 'Quick Expense';
  }

  const category = inferCategory(`${merchant} ${text}`);

  return {
    amount,
    fee,
    currency,
    merchant,
    category,
    reference,
    source: isMpesa ? 'mpesa' : shorthandMatch || bareNumberMatch ? 'manual' : 'sms',
  };
}

export function createSpendEntry(parsed: ParsedSpend, date = getDateKey()): SpendEntry {
  return {
    id: `sp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    date,
    amount: parsed.amount,
    fee: parsed.fee,
    currency: parsed.currency,
    merchant: parsed.merchant,
    category: parsed.category,
    reference: parsed.reference,
    source: parsed.source,
    createdAt: new Date().toISOString(),
  };
}

export function exportSpendCsv(entries: SpendEntry[]): string {
  const header = 'Date,Merchant,Category,Currency,Amount,Fee,Total,Reference,Source';
  const rows = entries.map((e) => {
    const safeMerchant = `"${e.merchant.replace(/"/g, '""')}"`;
    const safeCat = `"${e.category.replace(/"/g, '""')}"`;
    const total = Math.round((e.amount + e.fee) * 100) / 100;
    return [e.date, safeMerchant, safeCat, e.currency, e.amount, e.fee, total, e.reference ?? '', e.source].join(',');
  });
  return [header, ...rows].join('\n');
}
