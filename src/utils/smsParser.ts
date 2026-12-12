import { Ionicons } from '@expo/vector-icons';
import { categories, CategoryItem } from '../constants/categories';
import { getLocalDateKey } from './format';

export type SmsTransactionSuggestion = {
  smsId: string;
  amount: number;
  sender: string;
  wallet: string;
  title: string;
  category: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  note: string;
  type: 'income' | 'expense';
  date: string;
  timestamp: number;
};

const OTP_PATTERN =
  /\b(?:otp|one[\s-]time[\s-]password|verification\s+code|cvv|mpin|upi\s+pin|secret\s+code)\b/i;

const FAILED_PATTERN =
  /\b(?:failed|declined|unsuccessful|insufficient\s+(?:bal|balance|funds)|could\s+not\s+be\s+processed|not\s+completed|rejected)\b/i;

const REQUEST_OR_REMINDER_PATTERN =
  /\b(?:has\s+requested|collect\s+request|payment\s+request|request\s+of\s+(?:rs\.?|inr|₹)|is\s+due\s+on|bill\s+(?:is\s+)?due|min(?:imum)?\s+due|total\s+due|due\s+date|pay\s+now\s+to\s+avoid|emi\s+(?:is\s+)?due|upcoming\s+emi|auto[\s-]?debit\s+scheduled|will\s+be\s+debited|mandate\s+created)\b/i;

const PROMO_PATTERN =
  /\b(?:pre[\s-]?approved|instant\s+loan|apply\s+now|get\s+(?:up\s*to|flat|instant)|win\s+(?:up\s*to|rs\.?|inr|₹)|offer\s+valid|use\s+code|coupon|voucher|expiring\s+soon|recharge\s+now|click\s+here|avail\s+now|congratulations!?\s+you\s+(?:are\s+eligible|can\s+get))\b/i;

const INVESTMENT_NON_BANK_PATTERN =
  /\b(?:cdsl|nsdl|demat|dp\s*id|bo\s*id|isin|folio(?:\s*no\.?)?|units?\s+(?:allotted|credited|debited|purchased|redeemed)|nav\s+of|allotment\s+of|allotted\s+(?:units|shares)|shares?\s+(?:credited|debited|purchased|sold|allotted)|equity\s+(?:order|trade|approved|purchase|sell|delivery|allotment|segment)|trade\s+confirm(?:ation)?|contract\s+note|nse\s+trade|bse\s+trade|edis|tpin|pledge|unpledge|mutual\s+fund\s+units?)\b/i;

const ORDER_APPROVAL_NON_BANK_PATTERN =
  /\b(?:order\s+(?:has\s+been\s+)?(?:approved|executed|confirmed|placed|completed|processed)|sip\s+(?:order|request|mandate|instal?lment)?\s*(?:has\s+been\s+)?(?:approved|confirmed|registered|allotted|processed)|equity\b.*\b(?:approved|confirmed|allotted|executed)|(?:approved|confirmed|allotted|executed)\b.*\bequity\b|buy\s+order|sell\s+order|purchase\s+order|redemption\s+request|mandate\s+approved)\b/i;

export function shouldIgnoreSmsBody(body: string): boolean {
  const cleanBody = body.replace(/\s+/g, ' ').trim();
  if (!cleanBody) return true;
  return (
    OTP_PATTERN.test(cleanBody) ||
    FAILED_PATTERN.test(cleanBody) ||
    REQUEST_OR_REMINDER_PATTERN.test(cleanBody) ||
    PROMO_PATTERN.test(cleanBody) ||
    INVESTMENT_NON_BANK_PATTERN.test(cleanBody) ||
    ORDER_APPROVAL_NON_BANK_PATTERN.test(cleanBody)
  );
}

const DEBIT_PATTERN =
  /(?:\bdebited\b|\bwithdrawn\b|\bspent\b|\bpaid\b|\bpurchased?\b|\bdeducted\b|\bcharged\b|\bsent\s+(?:rs\.?|inr|₹)|\bupi\/dr\b|\bdr\b\s*(?:rs\.?|inr|₹)|\bmoney\s+transfer\b|\bpayment\s+of\s+(?:rs\.?|inr|₹)|\busing\s+your\b.*?\bcard\b|\btrf\s+to\b|\btransferred\b.*?\bfrom\b)/i;

const CREDIT_PATTERN =
  /(?:\bcredited\b|\bdeposited\b|\breceived\b|\bcredit\s+by\b|\bupi\/cr\b|\bcr\b\s*(?:rs\.?|inr|₹)|\bsalary\b|\brefund\b|\bcashback\b|\btransferred\b.*?\bto\s+your\b)/i;

const WALLET_MATCHERS: [RegExp, string][] = [
  [/\bhdfc(?:bk|bank)?\b/i, 'HDFC Bank'],
  [/\bsbi(?:upi|bnk|card|inb)?\b|\bstate\s+bank\b/i, 'SBI'],
  [/\bicici(?:b|bank)?\b/i, 'ICICI Bank'],
  [/\baxis(?:bk|bank)?\b/i, 'Axis Bank'],
  [/\bkotak(?:b|bank)?\b/i, 'Kotak Bank'],
  [/\bpnb(?:sms|bnk)?\b|\bpunjab\s+national\b/i, 'PNB'],
  [/\b(?:bob|baroda)\b/i, 'Bank of Baroda'],
  [/\bcan(?:bnk|ara)\b/i, 'Canara Bank'],
  [/\bindus(?:b|ind)\b/i, 'IndusInd'],
  [/\bidfc(?:fb|first)?\b/i, 'IDFC First'],
  [/\byes\s*b(?:nk|ank)\b/i, 'Yes Bank'],
  [/\bfed(?:bnk|eral)\b/i, 'Federal Bank'],
  [/\bunion\s*b(?:nk|ank)\b/i, 'Union Bank'],
  [/\bpaytm\b/i, 'Paytm'],
  [/\bphonepe\b/i, 'PhonePe'],
  [/\b(?:gpay|google\s*pay)\b/i, 'Google Pay'],
  [/\bupi\b/i, 'UPI'],
];

const EXPENSE_CATEGORY_MATCHERS: [RegExp, string][] = [
  [
    /\b(?:swiggy|zomato|domino|dominos|kfc|mcdonald|mcdonalds|starbucks|cafe|restaurant|bakery|pizza|biryani|chai|tea|eatsure|food|sweets|dhaba|hotel|dining)\b/i,
    'Food',
  ],
  [
    /\b(?:blinkit|zepto|instamart|bigbasket|dmart|jiomart|grocery|groceries|supermarket|kirana|dairy|fresh|milk|veg|fruits)\b/i,
    'Groceries',
  ],
  [
    /\b(?:amazon|flipkart|myntra|ajio|meesho|nykaa|croma|decathlon|reliance|trends|westside|zudio|mall|store|mart|fashion|electronics)\b/i,
    'Shopping',
  ],
  [
    /\b(?:uber|ola|rapido|irctc|metro|petrol|diesel|fuel|hpcl|bpcl|iocl|indianoil|shell|fastag|toll|redbus|indigo|air\s+india|akasa|airline|train|cab|auto|parking)\b/i,
    'Transport',
  ],
  [
    /\b(?:pharmacy|medical|hospital|clinic|apollo|1mg|pharmeasy|netmeds|medplus|doctor|lab|diagnostic|health|dental|medicine)\b/i,
    'Health',
  ],
  [
    /\b(?:electricity|bescom|msedcl|tata\s+power|adani|gas|water|broadband|jiofiber|act|airtel|jio|vodafone|bsnl|recharge|prepaid|postpaid|dth|tata\s+play|netflix|hotstar|spotify|prime|youtube|subscription|emi|loan|insurance|lic|rent|credit\s+card|bill)\b/i,
    'Bills',
  ],
  [/\b(?:atm|cash\s+withdrawal|withdrawn)\b/i, 'Cash'],
  [
    /\b(?:upi|vpa|trf\s+to|imps|neft|rtgs|sent\s+(?:rs\.?|inr|₹)|money\s+transfer|transferred)\b/i,
    'Transfer',
  ],
];

const UPPERCASE_ACRONYMS = new Set([
  'ATM',
  'UPI',
  'EMI',
  'KFC',
  'HPCL',
  'BPCL',
  'IOCL',
  'IRCTC',
  'LIC',
  'DTH',
  'NEFT',
  'IMPS',
  'RTGS',
  'SBI',
  'HDFC',
  'ICICI',
  'PNB',
]);

const INVALID_TITLE_PATTERN =
  /^(?:a\/c|acct|account|your|bank|transfer|transaction|rs\.?|inr|x+\d+|\*+\d+)$/i;

function extractAmountFromText(text: string): number | null {
  const prefixMatch = text.match(
    /(?:₹|rs\.?|inr)\s*[:\-]?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i,
  );
  const suffixMatch = text.match(
    /([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*(?:₹|rs\.?|inr)\b/i,
  );
  const verbMatch = text.match(
    /(?:debited|credited|withdrawn|deposited|paid|spent|sent|received|deducted|transferred)\s+(?:by|for|of|with)\s*(?:₹|rs\.?|inr)?\s*[:\-]?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)(?!\s*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|\/|-))/i,
  );

  const raw = prefixMatch?.[1] ?? suffixMatch?.[1] ?? verbMatch?.[1];
  if (!raw) return null;

  const amount = Number(raw.replace(/,/g, ''));
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100_000_000) {
    return null;
  }
  return amount;
}

function detectWallet(sender: string, cleanBody: string): string {
  const cleanSender = sender.replace(/^[A-Z]{2}[- ]/i, '').trim();
  const combined = `${cleanSender} ${cleanBody}`;

  for (const [pattern, name] of WALLET_MATCHERS) {
    if (pattern.test(combined)) {
      return name;
    }
  }

  return cleanSender || 'Bank';
}

function formatDisplayTitle(raw: string): string | null {
  let value = raw.trim();
  if (!value) return null;

  if (value.includes('@')) {
    const handle = (value.split('@')[0] || '').replace(/[._-]+/g, ' ').trim();
    if (/^\d{10,}$/.test(handle)) {
      return `UPI ${handle}`.slice(0, 36);
    }
    value = handle;
  }

  value = value
    .replace(/^(?:vpa|upi\s+id)\s*[:\-]?\s+/i, '')
    .replace(/\s+(?:ref(?:no)?|upi|imps|neft|rtgs|on|dated)\b.*$/i, '')
    .replace(/^[\s.,;:()\-_/]+|[\s.,;:()\-_/]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (value.length < 2) return null;
  if (INVALID_TITLE_PATTERN.test(value)) return null;
  if (/^(?:your|a\/c|acct|account|rs\.?|inr)\b/i.test(value)) return null;
  if (/\b(?:a\/c|acct|account)\b/i.test(value)) return null;
  if (/^(?:x{2,}|\*+)\d+$/i.test(value)) return null;

  const isAllUpper = value === value.toUpperCase() && /[A-Z]/.test(value);
  const isAllLower = value === value.toLowerCase() && /[a-z]/.test(value);

  if (isAllUpper || isAllLower) {
    value = value
      .split(' ')
      .filter(Boolean)
      .map(word => {
        const upper = word.toUpperCase();
        if (UPPERCASE_ACRONYMS.has(upper)) return upper;
        return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
      })
      .join(' ');
  }

  return value.slice(0, 36).trim();
}

function extractMerchantOrPurpose(
  cleanBody: string,
  type: 'income' | 'expense',
): string | null {
  const candidates: (RegExp | null)[] = [
    /(?:upi|imps)\/(?:(?:dr|cr)\/)?[0-9a-z]+\/([A-Za-z0-9][A-Za-z0-9 &._'-]{1,36}?)(?=\/|\s+(?:on|ref|avl|bal|if|not)\b|[.,;]|$)/i,
    /;\s*([A-Za-z0-9][A-Za-z0-9 &._'-]{1,36}?)\s+credited\b/i,
    /(?:\btrf\s+to\s+vpa\b|\btrf\s+to\b|\bto\s+vpa\b|\bpaid\s+to\b|\bsent\s+to\b|\btransferred\s+to\b|\bto\b)\s+(?!(?:your|a\/c|acct|account)\b)([A-Za-z0-9][A-Za-z0-9 &._@'-]{1,40}?)(?=\s+(?:on|ref|refno|via|using|from|towards|for|avl|bal|upi|if|not|dated)\b|\s*[(\[]|[.,;](?!\S)|$)/i,
    /\bat\s+([A-Za-z0-9][A-Za-z0-9 &._'-]{1,36}?)(?=\s+(?:on|ref|via|using|from|avl|bal|upi|if|not)\b|[.,;]|$)/i,
    /\btowards\s+([A-Za-z0-9][A-Za-z0-9 &._'-]{1,36}?)(?=\s+(?:on|ref|via|from|avl|bal|for\s+\w+\s+\d{4})\b|[.,;]|$)/i,
    /\bfor\s+(?!(?:rs\.?|inr|₹|a\s+transaction|transaction|your\s+a\/c|a\/c)\b)([A-Za-z0-9][A-Za-z0-9 &._'-]{1,36}?)(?=\s+(?:on|ref|via|from|avl|bal|if|not)\b|[.,;]|$)/i,
    type === 'income'
      ? /\bfrom\s+(?!(?:your\b|a\/c\b|acct\b|(?:hdfc|sbi|icici|axis|kotak|pnb|idfc|indusind|yes|federal|union|canara|bob)\b.*?\ba\/c\b))([A-Za-z0-9][A-Za-z0-9 &._@'-]{1,36}?)(?=\s+(?:on|ref|via|using|has|to|in|avl|bal|upi)\b|[.,;]|$)/i
      : null,
    type === 'income'
      ? /\bby\s+(?!(?:transfer\b|rs\.?\b|inr\b|₹|[0-9]))([A-Za-z0-9][A-Za-z0-9 &._@'-]{1,36}?)(?=\s+(?:on|ref|via|avl|bal)\b|[.,;]|$)/i
      : null,
  ];

  for (const pattern of candidates) {
    if (!pattern) continue;
    const match = cleanBody.match(pattern);
    if (match?.[1]) {
      const formatted = formatDisplayTitle(match[1]);
      if (formatted) return formatted;
    }
  }

  if (/\batm\b/i.test(cleanBody)) {
    return 'ATM Withdrawal';
  }

  return null;
}

function getCategoryByName(name: string): CategoryItem {
  return (
    categories.find(item => item.name === name) ||
    categories.find(item => item.name === 'Other') ||
    categories[0]
  );
}

function detectCategory(
  type: 'income' | 'expense',
  cleanBody: string,
  merchant: string | null,
): CategoryItem {
  const combined = `${merchant ?? ''} ${cleanBody}`;

  if (type === 'income') {
    if (/\b(?:refund(?:ed)?|reversed|reversal|chargeback)\b/i.test(combined)) {
      return getCategoryByName('Refund');
    }
    if (/\b(?:cashback|reward|bonus|interest|dividend)\b/i.test(combined)) {
      return getCategoryByName('Cashback');
    }
    if (/\b(?:salary|payroll|sal\s*cr|stipend|wages|monthly\s+pay)\b/i.test(combined)) {
      return getCategoryByName('Salary');
    }
    return getCategoryByName('Received');
  }

  for (const [pattern, categoryName] of EXPENSE_CATEGORY_MATCHERS) {
    if (pattern.test(combined)) {
      return getCategoryByName(categoryName);
    }
  }

  return getCategoryByName('Other');
}

export function parseSmsTransaction(
  smsId: string,
  sender: string,
  body: string,
  timestamp: number,
): SmsTransactionSuggestion | null {
  const cleanBody = body.replace(/\s+/g, ' ').trim();
  if (!cleanBody || shouldIgnoreSmsBody(cleanBody)) {
    return null;
  }

  const isRefundOrCashbackCredit =
    /\b(?:refund(?:ed)?|cashback|reversed)\b/i.test(cleanBody) &&
    /\b(?:credited|received|processed|deposited)\b/i.test(cleanBody);

  let type: 'income' | 'expense';
  if (isRefundOrCashbackCredit) {
    type = 'income';
  } else if (DEBIT_PATTERN.test(cleanBody)) {
    type = 'expense';
  } else if (CREDIT_PATTERN.test(cleanBody)) {
    type = 'income';
  } else {
    return null;
  }

  const amountText = cleanBody.replace(
    /(?:avl\.?|avail\.?|available|closing|total|current)\s*(?:bal(?:ance)?|lmt|limit)[\s\S]*$/i,
    '',
  );

  let amount = extractAmountFromText(amountText);
  if (amount === null && amountText !== cleanBody) {
    const explicitMatch = cleanBody.match(
      /(?:debited|credited|withdrawn|deposited|paid|spent|sent|received|deducted|transferred)\s+(?:by|for|of|with)\s*(?:₹|rs\.?|inr)\s*[:\-]?\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i,
    );
    if (explicitMatch?.[1]) {
      const parsed = Number(explicitMatch[1].replace(/,/g, ''));
      if (Number.isFinite(parsed) && parsed > 0 && parsed <= 100_000_000) {
        amount = parsed;
      }
    }
  }

  if (amount === null) return null;

  const parsedTimestamp = Number(timestamp);
  const safeTs =
    Number.isFinite(parsedTimestamp) && parsedTimestamp > 0
      ? parsedTimestamp
      : Date.now();
  const date = getLocalDateKey(new Date(safeTs));

  const wallet = detectWallet(sender, cleanBody);
  const merchant = extractMerchantOrPurpose(cleanBody, type);
  const category = detectCategory(type, cleanBody, merchant);
  const title =
    merchant ||
    (type === 'income'
      ? category.name === 'Received'
        ? 'Money Received'
        : category.name
      : category.name === 'Cash'
        ? 'ATM Withdrawal'
        : category.name);
  const note = cleanBody.slice(0, 90);

  return {
    smsId,
    amount,
    sender,
    wallet,
    title,
    category: category.name,
    icon: category.icon,
    color: category.color,
    note,
    type,
    date,
    timestamp: safeTs,
  };
}
