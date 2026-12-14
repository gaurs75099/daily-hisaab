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
  /\b(?:has\s+requested|collect\s+request|payment\s+request|request\s+of\s+(?:rs\.?|inr|₹)|is\s+due\s+on|bill\s+(?:is\s+)?due|min(?:imum)?\s+due|total\s+due|due\s+date|pay\s+now\s+to\s+avoid|emi\s+(?:is\s+)?due|upcoming\s+emi|auto[\s-]?debit\s+scheduled|will\s+be\s+debited|mandate\s+created|non[\s-]?payment|overdue|unpaid|outstanding\s+(?:amount|dues?|bal(?:ance)?)|pending\s+(?:payment|dues?|bill)|services?\s+(?:are\s+|will\s+be\s+)?(?:suspended|barred|disconnected|deactivated)|disconnection|avoid\s+(?:disconnection|suspension|late\s+fee)|plan\s+(?:has\s+)?(?:expired|expiring)|jio\s*inf|drmrec)\b/i;

const PROMO_PATTERN =
  /\b(?:pre[\s-]?approved|instant\s+loan|apply\s+now|get\s+(?:up\s*to|flat|instant)|win\s+(?:up\s*to|rs\.?|inr|₹)|offer\s+valid|use\s+code|coupon|voucher|expiring\s+soon|recharge\s+now|click\s+here|avail\s+now|congratulations!?\s+you\s+(?:are\s+eligible|can\s+get))\b/i;

const INVESTMENT_NON_BANK_PATTERN =
  /\b(?:cdsl|nsdl|demat|dp\s*id|bo\s*id|isin|folio(?:\s*no\.?)?|units?\s+(?:allotted|credited|debited|purchased|redeemed)|nav\s+of|allotment\s+of|allotted\s+(?:units|shares)|shares?\s+(?:credited|debited|purchased|sold|allotted)|equity\s+(?:order|trade|approved|purchase|sell|delivery|allotment|segment)|trade\s+confirm(?:ation)?|contract\s+note|nse\s+trade|bse\s+trade|edis|tpin|pledge|unpledge|mutual\s+fund\s+units?|your\s+sip\s+purchase|sip\s+purchase|lumpsum\s+purchase|mf\s+purchase|mutual\s+fund\s+(?:purchase|sip|order|allotment|redemption|switch|investment)|stamp\s+duty|cams|kfintech|mfcentral|sip\s+of\s+(?:rs\.?|inr|₹)[^.]*\b(?:processed|allotted|confirmed|purchased))\b/i;

const ORDER_APPROVAL_NON_BANK_PATTERN =
  /\b(?:order\s+(?:has\s+been\s+)?(?:approved|executed|confirmed|placed|completed|processed)|sip\s+(?:order|request|mandate|instal?lment)?\s*(?:has\s+been\s+)?(?:approved|confirmed|registered|allotted|processed)|equity\b.*\b(?:approved|confirmed|allotted|executed)|(?:approved|confirmed|allotted|executed)\b.*\bequity\b|buy\s+order|sell\s+order|purchase\s+order|redemption\s+request|mandate\s+approved)\b/i;

const THIRD_PARTY_SERVICE_OR_WALLET_PATTERN =
  /\b(?:crowd\s*reach|using\s+crowd\s*reach|reward\s+points?|loyalty\s+points?|supercoins?|bonus\s+(?:cash|amount|wallet|credited)|promo(?:tional)?\s+(?:cash|wallet|credit)|gift\s+voucher|referral\s+bonus|wallet\s+bonus|game\s+wallet|fantasy\s+(?:cash|wallet)|rummy|dream11|loan\s+(?:approved|sanctioned|offer)|credit\s+limit\s+(?:increased|enhanced)|your\s+order\s+(?:is\s+)?(?:confirmed|shipped|delivered|out\s+for\s+delivery|placed)|booking\s+confirmed|invoice\s+generated)\b/i;

const MERCHANT_REFUND_NOTIFICATION_PATTERN =
  /\b(?:refund\s+(?:of\s+(?:rs\.?|inr|₹)?[\s\d,.]{0,40}\s*(?:for\s+(?:order|return|item)[\s\w#-]*)?)?(?:has\s+been\s+|is\s+)?(?:initiated|issued|processed|sent|dispatched|triggered|submitted)|we\s+have\s+(?:initiated|processed|issued|sent)\s+(?:a\s+|your\s+)?refund|refund\s+(?:will\s+be|should\s+be|may\s+take)\s+(?:credited|reflected)|for\s+(?:your\s+)?order\b[\s\S]{0,80}\brefund\b|\brefund\b[\s\S]{0,80}\bfor\s+(?:your\s+)?order\b|will\s+reflect\s+in\s+(?:your\s+)?(?:bank|account)\s+within\s+\d+)\b/i;

const BANK_ACCOUNT_OR_CARD_SIGNAL =
  /\b(?:a\/c|acct|account\s*(?:no\.?|number|ending|xx|\*+|\d{3,})|ac\s*(?:no\.?|xx|\*+|\d{3,})|x{2,}\d{3,4}|\*{2,}\d{3,4}|ending\s+(?:with\s+)?\d{3,4}|debit\s+card|credit\s+card|card\s+(?:no\.?|ending|xx|\*+)|avl\.?\s*bal|avail(?:able)?\s+bal(?:ance)?|closing\s+bal(?:ance)?|clear\s+bal(?:ance)?)\b/i;

const BANK_RAIL_SIGNAL =
  /\b(?:upi\s*(?:ref|id|txn|\/dr|\/cr)|vpa\b|imps\b|neft\b|rtgs\b|nach\b|ecs\b|autopay\b|atm\s*(?:wdl|withdrawal|cash)|pos\s+txn|rrn\b|utr\b)\b/i;

const KNOWN_BANK_SENDER_ID =
  /\b(?:hdfcbk|hdfcbn|sbiinb|sbipsg|sbiupi|sbicrd|sbibnk|cbssbi|icicib|axisbk|kotakb|pnbsms|pnbank|bobtxn|bobcrd|canbnk|indusb|idfcfb|yesbnk|fedbnk|unionb|boiind|centbk|iobchn|ucobnk|indbnk|idbibk|rblbnk|scbank|citibk|hsbcin|amexin|paytmb|airbnk|jiobnk|aubank|bandhn|kvbank|sibsms|csbbnk|dbsbnk|finobk|ippb|nsdlbk)\b/i;

const KNOWN_BANK_NAME_IN_BODY =
  /\b(?:hdfc\s+bank|state\s+bank(?:\s+of\s+india)?|sbi\b|icici\s+bank|axis\s+bank|kotak(?:\s+mahindra)?\s+bank|punjab\s+national\s+bank|pnb\b|bank\s+of\s+baroda|canara\s+bank|indusind\s+bank|idfc\s+first\s+bank|yes\s+bank|federal\s+bank|union\s+bank|bank\s+of\s+india|central\s+bank|indian\s+bank|indian\s+overseas\s+bank|uco\s+bank|idbi\s+bank|rbl\s+bank|standard\s+chartered|citibank|hsbc|american\s+express|amex|paytm\s+payments?\s+bank|airtel\s+payments?\s+bank|jio\s+payments?\s+bank|au\s+(?:small\s+finance\s+)?bank|bandhan\s+bank|dbs\s+bank|fino\s+payments?\s+bank|india\s+post\s+payments?\s+bank|karnataka\s+bank|karur\s+vysya\s+bank|south\s+indian\s+bank|csb\s+bank|equitas\s+bank|ujjivan\s+bank)\b/i;

const NON_BANK_MERCHANT_SENDER_ID =
  /\b(?:meesho|flpkrt|flipkt|amazon|amzn|myntra|ajio|nykaa|swiggy|zomato|blnkit|zepto|bigbsk|crdrch|nippon|cams|kfint|groww|zerodh|upstox|angel|dream1|dream11|my11c|mpl|zupee|winzo|rummy|jioinf|jiofib|jiosms|airtel|airinf|vicare|vodafn|bsnl|tataply|dishtv|drmrec)\b/i;

export function isGenuineBankOrPaymentSms(
  sender: string,
  cleanBody: string,
): boolean {
  const cleanSender = sender.replace(/^[A-Z]{2}[- ]/i, '').trim();
  if (NON_BANK_MERCHANT_SENDER_ID.test(cleanSender)) {
    return false;
  }
  if (KNOWN_BANK_SENDER_ID.test(cleanSender)) {
    return true;
  }
  return (
    KNOWN_BANK_NAME_IN_BODY.test(cleanBody) &&
    (BANK_ACCOUNT_OR_CARD_SIGNAL.test(cleanBody) ||
      BANK_RAIL_SIGNAL.test(cleanBody) ||
      /\bpayments?\s+bank\b/i.test(cleanBody))
  );
}

export function shouldIgnoreSmsBody(body: string): boolean {
  const cleanBody = body.replace(/\s+/g, ' ').trim();
  if (!cleanBody) return true;
  return (
    OTP_PATTERN.test(cleanBody) ||
    FAILED_PATTERN.test(cleanBody) ||
    REQUEST_OR_REMINDER_PATTERN.test(cleanBody) ||
    PROMO_PATTERN.test(cleanBody) ||
    INVESTMENT_NON_BANK_PATTERN.test(cleanBody) ||
    ORDER_APPROVAL_NON_BANK_PATTERN.test(cleanBody) ||
    THIRD_PARTY_SERVICE_OR_WALLET_PATTERN.test(cleanBody) ||
    MERCHANT_REFUND_NOTIFICATION_PATTERN.test(cleanBody)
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
  if (
    !cleanBody ||
    shouldIgnoreSmsBody(cleanBody) ||
    !isGenuineBankOrPaymentSms(sender, cleanBody)
  ) {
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
