import type {
  Advance,
  CategoryId,
  ParsedWebhookTransaction,
  PaymentMethodId,
} from '../types/finance';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function extractAmountHkd(text: string): number | null {
  // Prioritize explicit HK$ / HKD amounts, avoid balance amounts like "餘額 HK$215.50"
  const cleaned = text.replace(/(?:餘額|balance|available|avail\.?)\s*[:：]?\s*(?:HK\$|HKD|\$)\s*[\d,]+(?:\.\d{1,2})?/gi, '');
  const match =
    cleaned.match(/(?:HK\$|HKD)\s*([\d,]+(?:\.\d{1,2})?)/i) ??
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
    /mtr|港鐵|巴士|kmb|九巴|城巴|citybus|uber|taxi|的士|小巴|電車|渡輪|star ferry|機場快線|octopus.*transport|tunnel/.test(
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
    /cinema|mcl|emperor|broadway|戲院|電影|netflix|spotify|disney\+|steam|playstation|concert|ktv|唱k|桌球|保齡/.test(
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
  if (/payme/.test(t)) return 'payme';
  if (/octopus|八達通/.test(t)) return 'octopus';
  if (
    /visa|mastercard|amex|american express|credit card|信用卡|簽賬|簽帳|hsbc|hang seng|恒生|citi|花旗|dbs|星展|mox|za bank|scb|渣打|中銀|boc|aeon/.test(
      t
    )
  ) {
    return 'credit_card';
  }
  if (/cash|現金/.test(t)) return 'cash';
  return 'credit_card';
}

function extractNoteOrMerchant(text: string): string {
  const noteMatch =
    text.match(/(?:Note|Reference|Memo|Remarks?|備註|事由)\s*[:：]\s*([^.\n。]+)/i) ??
    text.match(/(?:商戶|Merchant)\s*[:：]\s*([^,\n。]+)/i) ??
    text.match(/(?:at|to|於|給)\s+([A-Za-z0-9\u4e00-\u9fff\s&'._-]{2,40}?)(?:\s+(?:via|on|for|簽賬|簽帳|付款|\.|,|。|$))/i);

  if (noteMatch?.[1]) {
    return noteMatch[1].trim();
  }
  return text.trim().slice(0, 48);
}

export function parseTransactionWithRegex(text: string): ParsedWebhookTransaction {
  const rawText = text.trim();
  const amountHkd = extractAmountHkd(rawText);

  if (!rawText || amountHkd === null) {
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
  const isPayMe = /payme/.test(lower);

  // Check PayMe incoming receipt (入帳 / 抵銷墊支)
  const isIncoming =
    isPayMe &&
    /(?:received|paid you|sent you|incoming|收到|入帳|轉入|向你付款|已過數給你)/i.test(
      rawText
    ) &&
    !/(?:you paid|you sent|已支付|已付款給|轉賬給)/i.test(rawText);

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

    const note = extractNoteOrMerchant(rawText);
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

  // Otherwise treat as expense
  const paymentMethod = inferPaymentMethod(rawText);
  const merchantOrNote = extractNoteOrMerchant(rawText);
  const category = inferCategory(`${rawText} ${merchantOrNote}`);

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
  "kind": "expense" | "income_settlement" | "unknown",
  "amountHkd": number | null,
  "paymentMethod": "cash" | "credit_card" | "octopus" | "payme",
  "category": "dining" | "transport" | "shopping" | "entertainment" | "coffee" | "travel",
  "merchantOrNote": string,
  "personName": string | null,
  "explanation": string
}
Rules:
- If someone paid/sent money TO the user via PayMe (e.g. "received ... from ...", "收到來自 ..."), kind MUST be "income_settlement" and personName is the sender's name.
- If the user spent money (PayMe paid, credit card charge, Octopus deduction), kind MUST be "expense".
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
    if (!parsed.kind || typeof parsed.amountHkd !== 'number') return null;

    return {
      kind: parsed.kind,
      amountHkd: round2(parsed.amountHkd),
      paymentMethod: parsed.paymentMethod ?? inferPaymentMethod(text),
      category: parsed.category ?? inferCategory(text),
      merchantOrNote: parsed.merchantOrNote || extractNoteOrMerchant(text),
      personName: parsed.personName ?? null,
      confidence: 0.96,
      parserUsed: 'gemini',
      rawText: text,
      explanation:
        parsed.explanation ||
        `Gemini 解析為 ${parsed.kind === 'income_settlement' ? 'PayMe 收款' : '支出'} HK$${parsed.amountHkd}`,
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
    return Number.isFinite(val) && val > 0 ? round2(val) : null;
  }
  if (typeof val === 'string') {
    const cleaned = val.replace(/(?:HK\$|HKD|\$|,|\s)/gi, '');
    const num = Number.parseFloat(cleaned);
    return Number.isFinite(num) && num > 0 ? round2(num) : null;
  }
  return null;
}

export function parseStructuredTransaction(
  input: StructuredWebhookInput
): ParsedWebhookTransaction {
  const amountHkd = parseNumericAmount(input.amount);
  const rawPayment = String(
    input.payment_method ?? input.paymentMethod ?? '信用卡'
  ).trim();
  const paymentMethod = inferPaymentMethod(rawPayment);
  const merchantOrNote = String(
    input.merchant ?? input.note ?? 'Apple Pay 消費'
  ).trim();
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
    merchantOrNote: merchantOrNote || 'Apple Pay 消費',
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
