import type {
  Advance,
  CategoryId,
  ParsedWebhookTransaction,
  PaymentMethodId,
} from '../types/finance';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function normalizeEmailText(text: string): string {
  return text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|tr|li|h[1-6])>/gi, '\n')
    .replace(/<\/(?:td|th)>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s+/g, '\n')
    .trim();
}

function extractAmountHkd(text: string): number | null {
  // Strip remaining/current balance and credit limit segments
  const cleaned = text.replace(
    /(?:餘額|結餘|可用餘額|信用額|可用信用額|credit\s*limit|available\s*credit|balance|available|avail\.?|remaining)(?:\s*\/\s*[^\n:：]{1,16})?\s*(?:is\s+now|為|[:：])?\s*(?:HK\$|HKD|港幣|\$)?\s*[\d,]+(?:\.\d{1,2})?/gi,
    ''
  );

  // 1. Prioritize explicitly labeled transaction amounts (common in HSBC bilingual emails)
  const labeledMatch = cleaned.match(
    /(?:Transaction\s*Amount|交易金額|簽賬金額|簽帳金額|Amount|金額)(?:\s*\/\s*[^\n:：]{1,16})?\s*[:：]?\s*(?:HK\$|HKD|港幣|\$)?\s*([\d,]+(?:\.\d{1,2})?)/i
  );
  if (labeledMatch?.[1]) {
    const labeledNum = Number.parseFloat(labeledMatch[1].replace(/,/g, ''));
    if (Number.isFinite(labeledNum) && labeledNum > 0) return round2(labeledNum);
  }

  // 2. Fall back to explicit currency prefixes
  const match =
    cleaned.match(/(?:HK\$|HKD|港幣)\s*([\d,]+(?:\.\d{1,2})?)/i) ??
    cleaned.match(/\$\s*([\d,]+(?:\.\d{1,2})?)/);
  if (!match) return null;
  const num = Number.parseFloat(match[1].replace(/,/g, ''));
  return Number.isFinite(num) && num > 0 ? round2(num) : null;
}

function inferCategory(text: string): CategoryId {
  const t = text.toLowerCase();
  if (
    /coffee|cafe|starbucks|noc|pacific coffee|arabica|pret|喜茶|天仁|奶茶|飲品|手搖|茶飲|瑞幸|luckin/.test(
      t
    )
  ) {
    return 'coffee';
  }
  if (
    /mtr|港鐵|巴士|kmb|九巴|城巴|citybus|uber|taxi|的士|小巴|電車|渡輪|star ferry|機場快線|octopus|八達通|tunnel/.test(
      t
    )
  ) {
    return 'transport';
  }
  if (
    /hk express|cathay|國泰|agoda|booking\.com|airbnb|klook|kkday|hotel|flight|航空|機票|酒店|suica|pasmo|jr\b|shinkansen/.test(
      t
    )
  ) {
    return 'travel';
  }
  if (
    /cinema|mcl|emperor|broadway|戲院|電影|netflix|spotify|disney\+|steam|playstation|concert|\bktv\b|唱k|桌球|保齡/.test(
      t
    )
  ) {
    return 'entertainment';
  }
  if (
    /donki|don don donki|uniqlo|gu\b|zara|muji|無印|ikea|百佳|惠康|wellcome|parknshop|hktvmall|apple|sogo|崇光|log-on|屈臣氏|watsons|萬寧|mannings|7-eleven|circle k/.test(
      t
    )
  ) {
    return 'shopping';
  }
  if (
    /壽司|sushiro|米線|譚仔|茶餐廳|茶記|大家樂|大快活|美心|麥當勞|mcdonald|kfc|居酒屋|火鍋|打邊爐|燒肉|拉麵|foodpanda|deliveroo|keeta|restaurant|bistro|dinner|lunch|breakfast|堂食|外賣/.test(
      t
    )
  ) {
    return 'dining';
  }
  return 'dining';
}

function inferPaymentMethod(text: string): PaymentMethodId {
  const t = text.toLowerCase();

  // Check Octopus first (e.g., "Apple Pay Octopus", "八達通")
  if (/octopus|八達通/.test(t)) return 'octopus';

  // Check explicit credit card / bank card signals BEFORE PayMe
  // so bank Visa/Mastercard alerts with a PayMe promo footer aren't mislabeled as PayMe
  const hasCardSignal =
    /visa|mastercard|amex|american express|unionpay|銀聯|credit card|debit card|apple pay|信用卡|簽賬|簽帳|hsbc|hang seng|恒生|citi|花旗|dbs|星展|mox|za bank|scb|渣打|中銀|boc|aeon/.test(
      t
    );
  const isExplicitPayMeTx =
    /\bpayme\b/.test(t) &&
    /(?:via payme|from payme|payme from|透過\s*payme|payme\s*(?:付款|收款|轉賬|轉帳))/i.test(
      t
    );

  if (isExplicitPayMeTx) return 'payme';
  if (hasCardSignal) return 'credit_card';
  if (/\bpayme\b/.test(t)) return 'payme';
  if (/cash|現金/.test(t)) return 'cash';
  return 'credit_card';
}

function isTopUpOrTransfer(text: string): boolean {
  const t = text.toLowerCase();
  const isPayMeTopUp =
    /payme/.test(t) &&
    /(?:top(?:ped)?[\s-]*up|topup|add(?:ed)?\s+(?:money|funds|hk\$|hkd)|增值|充值|入錢|fps\s*top|transfer(?:red)?\s+to\s+(?:your\s+)?payme)/i.test(
      t
    );
  const isOctopusTopUp =
    /(?:octopus|八達通)/.test(t) &&
    /(?:top(?:ped)?[\s-]*up|topup|aavs|auto[\s-]*add|自動增值|增值)/i.test(t);
  return isPayMeTopUp || isOctopusTopUp;
}

function cleanConciseLabel(raw: string, maxLen = 28): string {
  const cleaned = raw
    .replace(/\s+/g, ' ')
    .replace(/^[:：\s-]+|[\s.,，。!?]+$/g, '')
    .trim();
  if (!cleaned) return '';
  return cleaned.length > maxLen ? `${cleaned.slice(0, maxLen - 1)}…` : cleaned;
}

function defaultLabelFor(paymentMethod: PaymentMethodId): string {
  switch (paymentMethod) {
    case 'payme':
      return 'PayMe 消費';
    case 'octopus':
      return '八達通消費';
    case 'cash':
      return '現金消費';
    case 'credit_card':
    default:
      return '信用卡簽賬';
  }
}

function extractNoteOrMerchant(
  text: string,
  paymentMethod: PaymentMethodId = 'credit_card'
): string {
  const stopLookahead = String.raw`(?=\s*(?:簽賬|簽帳|付款|交易|餘額)|\s+(?:via|on|for|at|to|from|in|HK\$|HKD|\$)\b|\s*[.,，。!?\n\r(（]|$)`;

  // 1. Explicit recipient in PayMe / transfer notifications
  const recipientMatch =
    text.match(
      new RegExp(
        String.raw`(?:you(?:'ve|\s+have)?\s+(?:paid|sent)|payment\s+to)\s+(?:(?:HK\$|HKD|\$)[\d,.]+\s+to\s+)?([A-Za-z0-9\u4e00-\u9fff\s&'._*-]{2,36}?)${stopLookahead}`,
        'i'
      )
    ) ??
    text.match(
      new RegExp(
        String.raw`(?:paid|sent)\s+(?:HK\$|HKD|\$)[\d,.]+\s+to\s+([A-Za-z0-9\u4e00-\u9fff\s&'._*-]{2,36}?)${stopLookahead}`,
        'i'
      )
    ) ??
    text.match(
      new RegExp(
        String.raw`(?:付款|支付|轉賬|轉帳)\s*(?:HK\$|HKD|\$)?[\d,.]*\s*給\s*([A-Za-z0-9\u4e00-\u9fff\s&'._*-]{1,30}?)${stopLookahead}`,
        'i'
      )
    );

  // 2. Explicit merchant in card / Octopus alerts (including bilingual HSBC labels)
  const merchantMatch =
    text.match(
      new RegExp(
        String.raw`(?:Merchant(?:\s*Name)?(?:\s*\/\s*商戶(?:名稱)?)?|商戶(?:名稱)?)\s*[:：]\s*([A-Za-z0-9\u4e00-\u9fff\s&'._*/-]{2,40}?)${stopLookahead}`,
        'i'
      )
    ) ??
    text.match(
      new RegExp(
        String.raw`(?:at|於)\s+([A-Za-z0-9\u4e00-\u9fff\s&'._*-]{2,36}?)${stopLookahead}`,
        'i'
      )
    );

  // 3. Explicit note / reference / memo
  const noteMatch = text.match(
    /(?:Note|Reference|Memo|Remarks?|備註|事由)\s*[:：]\s*([^\n\r.。]{1,36})/i
  );

  const primary = cleanConciseLabel(
    merchantMatch?.[1] ?? recipientMatch?.[1] ?? ''
  );
  const note = cleanConciseLabel(noteMatch?.[1] ?? '');

  if (primary && note && primary.toLowerCase() !== note.toLowerCase()) {
    return cleanConciseLabel(`${primary} · ${note}`, 34);
  }
  if (primary) return primary;
  if (note) return note;

  return defaultLabelFor(paymentMethod);
}

function isOnlineCreditCardEmail(
  text: string,
  paymentMethod: PaymentMethodId
): boolean {
  if (paymentMethod !== 'credit_card') return false;
  const t = text.toLowerCase();
  if (/apple\s*pay|contactless|tap\s*to\s*pay|感應|拍卡/.test(t)) {
    return false;
  }
  return /(?:online|e-commerce|ecommerce|internet|card-not-present|網上|網購|線上|電子商務|dear\s+(?:customer|cardmember|valued)|親愛的|閣下|hktvmall|amazon|taobao|淘寶|klook|agoda|booking\.com|netflix|spotify|app\s*store|apple\.com\/bill|steam)/i.test(
    text
  );
}

export function parseTransactionWithRegex(text: string): ParsedWebhookTransaction {
  const rawText = normalizeEmailText(text);
  const amountHkd = extractAmountHkd(rawText);

  if (!rawText) {
    return {
      kind: 'unknown',
      amountHkd: null,
      paymentMethod: 'credit_card',
      category: 'dining',
      merchantOrNote: '',
      personName: null,
      confidence: 0,
      parserUsed: 'regex',
      rawText,
      explanation: '通知內容為空。',
    };
  }

  // Ignore PayMe / Octopus credit-card top-ups to prevent double counting
  if (isTopUpOrTransfer(rawText)) {
    const pm = inferPaymentMethod(rawText);
    return {
      kind: 'transfer_ignored',
      amountHkd,
      paymentMethod: pm,
      category: 'dining',
      merchantOrNote: extractNoteOrMerchant(rawText, pm),
      personName: null,
      confidence: 0.95,
      parserUsed: 'regex',
      rawText,
      explanation: '偵測為錢包增值／內部轉帳（如信用卡增值 PayMe 或八達通自動增值），已略過不計入支出。',
    };
  }

  if (amountHkd === null) {
    return {
      kind: 'unknown',
      amountHkd: null,
      paymentMethod: inferPaymentMethod(rawText),
      category: inferCategory(rawText),
      merchantOrNote: rawText.slice(0, 60),
      personName: null,
      confidence: 0,
      parserUsed: 'regex',
      rawText,
      explanation: '未能從通知文字中識別有效港幣金額（例如 HK$120.00）。',
    };
  }

  const lower = rawText.toLowerCase();
  const isPayMe = /\bpayme\b/.test(lower);

  const isOutgoingPayMe =
    isPayMe &&
    /(?:you(?:'ve|\s+have)?\s+(?:paid|sent)|payment\s+(?:of|to)|you\s+transferred|已透過\s*payme\s*(?:支付|付款|轉賬)|你已(?:支付|付款|轉賬|轉帳)|已付款給|已支付給|轉賬給)/i.test(
      rawText
    );

  // Check PayMe incoming receipt (入帳 / 抵銷墊支)
  const isIncoming =
    isPayMe &&
    !isOutgoingPayMe &&
    /(?:you(?:'ve|\s+have)?\s+received|paid you|sent you|received\s+(?:HK\$|HKD|\$)|收到來自|已過數給你|向你付款|轉入你的\s*PayMe)/i.test(
      rawText
    );

  if (isIncoming) {
    let personName: string | null = null;
    const enFrom = rawText.match(
      /(?:received\s+(?:HK\$|HKD|\$)?[\d,.]+\s+from\s+)([A-Za-z0-9\u4e00-\u9fff\s.'_-]{1,32}?)(?=\s*(?:\.|,|for\b|via\b|Note\b|Reference\b|Memo\b|\(|（|$))/i
    );
    const enPaidYou = rawText.match(
      /(?:^|[:：]\s*)([A-Za-z0-9\u4e00-\u9fff\s.'_-]{1,32}?)\s+(?:paid you|sent you)/i
    );
    const zhFrom = rawText.match(
      /(?:收到來自|收到)\s*([A-Za-z0-9\u4e00-\u9fff\s.'_-]{1,24}?)\s*(?:的|透過\s*PayMe|轉賬|付款)/i
    );

    const matchedName = enFrom?.[1] ?? enPaidYou?.[1] ?? zhFrom?.[1];
    if (matchedName) {
      personName = matchedName.replace(/^PayMe\s*/i, '').trim();
    }

    const note = extractNoteOrMerchant(rawText, 'payme');
    return {
      kind: 'income_settlement',
      amountHkd,
      paymentMethod: 'payme',
      category: 'dining',
      merchantOrNote: note,
      personName,
      confidence: 0.92,
      parserUsed: 'regex',
      rawText,
      explanation: `識別為 PayMe 收款 HK$${amountHkd.toFixed(2)}${
        personName ? `（來自 ${personName}）` : ''
      }，將自動比對待收款清單並核銷。`,
    };
  }

  // Outgoing PayMe or Card / Octopus expense
  const paymentMethod = isOutgoingPayMe ? 'payme' : inferPaymentMethod(rawText);
  const merchantOrNote = extractNoteOrMerchant(rawText, paymentMethod);
  const category = inferCategory(`${rawText} ${merchantOrNote}`);

  if (isOnlineCreditCardEmail(rawText, paymentMethod)) {
    return {
      kind: 'pending_expense',
      amountHkd,
      paymentMethod: 'credit_card',
      category,
      merchantOrNote,
      personName: null,
      confidence: 0.9,
      parserUsed: 'regex',
      rawText,
      explanation: `識別為網上信用卡簽賬 HK$${amountHkd.toFixed(2)}（${merchantOrNote}），已列為「待確認」。`,
    };
  }

  return {
    kind: 'expense',
    amountHkd,
    paymentMethod,
    category,
    merchantOrNote,
    personName: null,
    confidence: 0.88,
    parserUsed: 'regex',
    rawText,
    explanation: `識別為支出 HK$${amountHkd.toFixed(2)}（${merchantOrNote}）。`,
  };
}

export async function parseTransactionWithGemini(
  text: string,
  apiKey: string
): Promise<ParsedWebhookTransaction | null> {
  if (!apiKey.trim()) return null;

  const prompt = `You are a Hong Kong personal finance notification parser.
Parse this notification text (could be PayMe email/notification, HK bank credit card SMS, or Octopus notification) into strict JSON:
{
  "kind": "expense" | "pending_expense" | "income_settlement" | "transfer_ignored" | "unknown",
  "amountHkd": number | null,
  "paymentMethod": "cash" | "credit_card" | "octopus" | "payme",
  "category": "dining" | "transport" | "shopping" | "entertainment" | "coffee" | "travel",
  "merchantOrNote": string,
  "personName": string | null,
  "explanation": string
}
Rules:
- If this is a credit card / bank top-up to PayMe or Octopus (AAVS / 自動增值 / PayMe Top-up), kind MUST be "transfer_ignored" so it is not double-counted.
- If someone paid/sent money TO the user via PayMe (e.g. "received ... from ...", "收到來自 ..."), kind MUST be "income_settlement" and personName is the sender's name.
- If this is a non-Apple Pay online credit card transaction email (e.g. "online transaction", "網上簽賬", "Amazon", "HKTVmall", "Dear Customer..."), kind MUST be "pending_expense" so the user can manually confirm it.
- If the user spent money via Apple Pay, PayMe payment to merchant/friend, or Octopus deduction, kind MUST be "expense".
- merchantOrNote MUST be a concise merchant name, recipient name, or short note (2-20 characters, e.g. "Starbucks", "譚仔三哥", "Chan Tai Man"). NEVER copy full notification sentences into merchantOrNote.
- explanation should be concise Traditional Chinese (Hong Kong).
Notification text:
"""
${text}
"""`;

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
        apiKey.trim()
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.1,
          },
        }),
      }
    );

    if (!res.ok) return null;
    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const rawJson = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawJson) return null;

    const parsed = JSON.parse(rawJson) as Partial<ParsedWebhookTransaction>;
    if (!parsed.kind) return null;
    if (parsed.kind !== 'transfer_ignored' && typeof parsed.amountHkd !== 'number') {
      return null;
    }

    return {
      kind: parsed.kind,
      amountHkd: typeof parsed.amountHkd === 'number' ? round2(parsed.amountHkd) : null,
      paymentMethod: parsed.paymentMethod ?? inferPaymentMethod(text),
      category: parsed.category ?? inferCategory(text),
      merchantOrNote: parsed.merchantOrNote || extractNoteOrMerchant(text),
      personName: parsed.personName ?? null,
      confidence: 0.96,
      parserUsed: 'gemini',
      rawText: text,
      explanation:
        parsed.explanation ||
        `Gemini 解析為 ${parsed.kind === 'income_settlement' ? 'PayMe 收款' : '支出'} HK$${parsed.amountHkd ?? ''}`,
    };
  } catch {
    return null;
  }
}

export interface StructuredWebhookInput {
  amount: number | string;
  merchant?: string;
  payment_method?: string;
  paymentMethod?: string;
  category?: string;
  note?: string;
}

const VALID_CATEGORIES: CategoryId[] = [
  'dining',
  'transport',
  'shopping',
  'entertainment',
  'coffee',
  'travel',
];

function parseNumericAmount(val: number | string): number | null {
  if (typeof val === 'number') {
    const abs = Math.abs(val);
    return Number.isFinite(abs) && abs > 0 ? round2(abs) : null;
  }
  if (typeof val === 'string') {
    // Handle formats like "HK$14.50", "-HK$ 14.50", "$120", "1,200.00 HKD"
    const match = val.replace(/,/g, '').match(/(\d+(?:\.\d{1,2})?)/);
    if (!match) return null;
    const num = Number.parseFloat(match[1]);
    return Number.isFinite(num) && num > 0 ? round2(num) : null;
  }
  return null;
}

function normalizeStructuredPayment(raw: string): PaymentMethodId {
  const t = raw.trim().toLowerCase();
  if (!t) return 'credit_card';
  if (/octopus|八達通/.test(t)) return 'octopus';
  if (/payme/.test(t)) return 'payme';
  if (/cash|現金/.test(t)) return 'cash';
  return 'credit_card';
}

export function parseStructuredTransaction(
  input: StructuredWebhookInput
): ParsedWebhookTransaction {
  const amountHkd = parseNumericAmount(input.amount);
  const rawPayment = String(
    input.payment_method ?? input.paymentMethod ?? '信用卡'
  ).trim();
  const paymentMethod = normalizeStructuredPayment(rawPayment);

  const rawMerchant = String(input.merchant ?? input.note ?? '').trim();
  const cleanMerchant =
    rawMerchant && rawMerchant.toLowerCase() !== 'null' && rawMerchant.toLowerCase() !== 'undefined'
      ? rawMerchant
      : '';
  const defaultMerchant =
    paymentMethod === 'octopus' ? '八達通消費' : 'Apple Pay 消費';
  const merchantOrNote = cleanMerchant || defaultMerchant;

  if (cleanMerchant && isTopUpOrTransfer(`${cleanMerchant} ${rawPayment}`)) {
    return {
      kind: 'transfer_ignored',
      amountHkd,
      paymentMethod,
      category: 'dining',
      merchantOrNote,
      personName: null,
      confidence: 0.95,
      parserUsed: 'structured',
      rawText: JSON.stringify(input),
      explanation: '偵測為錢包增值／內部轉帳，已略過不計入支出。',
    };
  }

  const requestedCat = input.category?.trim() as CategoryId | undefined;
  const category =
    requestedCat && VALID_CATEGORIES.includes(requestedCat)
      ? requestedCat
      : inferCategory(`${merchantOrNote} ${rawPayment}`);

  if (amountHkd === null) {
    return {
      kind: 'unknown',
      amountHkd: null,
      paymentMethod,
      category,
      merchantOrNote,
      personName: null,
      confidence: 0,
      parserUsed: 'structured',
      rawText: JSON.stringify(input),
      explanation: '結構化交易資料缺少有效正數金額（amount）。',
    };
  }

  return {
    kind: 'expense',
    amountHkd,
    paymentMethod,
    category,
    merchantOrNote,
    personName: null,
    confidence: 1,
    parserUsed: 'structured',
    rawText: JSON.stringify(input),
    explanation: `已接收結構化交易：${merchantOrNote} HK$${amountHkd.toFixed(2)}。`,
  };
}

export async function parseTransactionNotification(
  text: string,
  geminiApiKey?: string
): Promise<ParsedWebhookTransaction> {
  if (geminiApiKey?.trim()) {
    const aiParsed = await parseTransactionWithGemini(text, geminiApiKey);
    if (aiParsed) return aiParsed;
  }
  return parseTransactionWithRegex(text);
}

function normalizeName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g, '');
}

function namesMatch(a: string, b: string): boolean {
  const na = normalizeName(a);
  const nb = normalizeName(b);
  if (!na || !nb) return false;
  return na === nb || na.includes(nb) || nb.includes(na);
}

/**
 * Matches an incoming PayMe receipt against pending advances:
 * 1) Both person name AND amount match
 * 2) Exact amount match (within $0.05)
 * 3) Person name match (oldest pending first)
 */
export function matchPendingAdvance(
  advances: Advance[],
  parsed: ParsedWebhookTransaction
): Advance | null {
  if (parsed.kind !== 'income_settlement' || parsed.amountHkd === null) {
    return null;
  }

  const pending = advances.filter((a) => a.status === 'pending');
  if (pending.length === 0) return null;

  const amountClose = (a: Advance) =>
    Math.abs(a.amountHkd - parsed.amountHkd!) <= 0.05;

  // Priority 1: Name + Amount match
  if (parsed.personName) {
    const exactBoth = pending.find(
      (a) => amountClose(a) && namesMatch(a.personName, parsed.personName!)
    );
    if (exactBoth) return exactBoth;
  }

  // Priority 2: Amount match
  const amountMatch = pending.find(amountClose);
  if (amountMatch) return amountMatch;

  // Priority 3: Person name match
  if (parsed.personName) {
    const nameMatch = pending.find((a) =>
      namesMatch(a.personName, parsed.personName!)
    );
    if (nameMatch) return nameMatch;
  }

  return null;
}
