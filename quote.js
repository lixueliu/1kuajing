export const feeFields = [
  ["pickup", "提货费"],
  ["delivery", "派送费"],
  ["other", "其他附加费"],
];

const toCents = (amount) => Math.round(amount * 100);

export function calculateQuote(quote, units, today) {
  const base = quote.mode === "flat"
    ? toCents(quote.flat)
    : Math.round(toCents(quote.rate) * Math.round(quote.weight * 1000) / 1000);
  const extras = feeFields.reduce((sum, [key]) => sum + toCents(quote[key] ?? 0), 0);
  const total = base + extras;
  const missing = feeFields.filter(([key]) => quote[key] === null).map(([, label]) => label);
  const issues = [];

  if (missing.length) issues.push(`${missing.join("、")}待确认`);
  if (!quote.confirmed) issues.push("费用和交付范围待核对");
  if (quote.expires && quote.expires < today) issues.push("报价已过期");

  return { ...quote, base, extras, total, perUnit: units ? Math.round(total / units) : null, issues };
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
    ["报价", "货代", "商品件数", "币种", "基础运费计价", "计费重量（kg）", "每公斤运费", "基础运费",
      ...feeFields.map(([, label]) => label), "已录入总额", "单件成本", "报价有效期", "待确认事项"],
    ...quotes.map((quote) => [
      quote.label, quote.name, units, currency, quote.mode === "flat" ? "按整票" : "按公斤",
      quote.mode === "weight" ? quote.weight : null,
      quote.mode === "weight" ? quote.rate : null,
      decimal(quote.base),
      ...feeFields.map(([key]) => quote[key]),
      decimal(quote.total), decimal(quote.perUnit), quote.expires, quote.issues.join("；"),
    ]),
  ];
  return "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
