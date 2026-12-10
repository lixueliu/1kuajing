import { text } from "./locale.js";

export const feeFields = [
  ["pickup", "提货费", "Pickup fee"],
  ["delivery", "派送费", "Delivery fee"],
  ["other", "其他附加费", "Other fees"],
];

const toCents = (amount) => Math.round(amount * 100);

export function calculateQuote(quote, units, today) {
  const base = quote.mode === "flat"
    ? toCents(quote.flat)
    : Math.round(toCents(quote.rate) * Math.round(quote.weight * 1000) / 1000);
  const extras = feeFields.reduce((sum, [key]) => sum + toCents(quote[key] ?? 0), 0);
  const total = base + extras;
  const missing = feeFields.filter(([key]) => quote[key] === null);
  const expired = Boolean(quote.expires && quote.expires < today);
  const issues = [];

  if (missing.length) {
    const labels = missing.map(([, zh, en]) => text(zh, en));
    issues.push(text(`${labels.join("、")}待确认`, `Unconfirmed: ${labels.join(", ")}`));
  }
  if (!quote.confirmed) issues.push(text("费用和交付范围待核对", "Verify fees and delivery scope"));
  if (expired) issues.push(text("报价已过期", "Quote expired"));

  return {
    ...quote,
    base, extras, total, expired, issues,
    missingFees: missing.map(([key]) => key),
    perUnit: units ? Math.round(total / units) : null,
  };
}

export function compareQuotes(first, second) {
  const difference = Math.abs(first.total - second.total);
  const lower = difference === 0 ? null : first.total < second.total ? first : second;
  return { difference, lower, confirmed: first.issues.length === 0 && second.issues.length === 0 };
}

const decimal = (cents) => cents === null ? "" : (cents / 100).toFixed(2);

function csvCell(value) {
  if (value === null) return '""';
  const escaped = typeof value === "string" && /^[\s\uFEFF]*[=+\-@\t\r\n]/.test(value)
    ? "'" + value
    : String(value);
  return '"' + escaped.replaceAll('"', '""') + '"';
}

export function makeCsv(quotes, units, currency) {
  const rows = [
    [
      text("报价", "Quote"), text("货代", "Forwarder"), text("商品件数", "Item count"),
      text("币种", "Currency"), text("基础运费计价", "Pricing method"), text("计费重量（kg）", "Billable weight (kg)"),
      text("每公斤运费", "Rate per kg"), text("基础运费", "Base freight"),
      ...feeFields.map(([, zh, en]) => text(zh, en)),
      text("已录入总额", "Recorded total"), text("单件成本", "Cost per item"),
      text("报价有效期", "Quote expiry"), text("待确认事项", "Items to confirm"),
    ],
    ...quotes.map((quote) => [
      quote.label, quote.name, units, currency, quote.mode === "flat" ? text("按整票", "Flat rate") : text("按公斤", "Per kg"),
      quote.mode === "weight" ? quote.weight : null,
      quote.mode === "weight" ? quote.rate : null,
      decimal(quote.base),
      ...feeFields.map(([key]) => quote[key]),
      decimal(quote.total), decimal(quote.perUnit), quote.expires, quote.issues.join(text("；", "; ")),
    ]),
  ];
  return "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
