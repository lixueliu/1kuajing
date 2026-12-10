import { calculateQuote, compareQuotes, makeCsv } from "./quote.js";

const form = document.querySelector("#worksheet");
const unitsInput = document.querySelector("#units");
const currencyInput = document.querySelector("#currency");
const sampleButton = document.querySelector("#sample");
const clearButton = document.querySelector("#clear");
const exportButton = document.querySelector("#export");
const message = document.querySelector("#result-message");
const pending = document.querySelector("#pending");
const quoteList = document.querySelector("#quotes");
const resultRows = document.querySelector("#result-rows");
const quoteTemplate = document.querySelector("#quote-template");
const resultTemplate = document.querySelector("#result-template");

const quotes = ["A", "B"].map((letter) => {
  const element = quoteTemplate.content.firstElementChild.cloneNode(true);
  const label = `报价 ${letter}`;
  element.querySelector("[data-title]").textContent = label;
  element.querySelector("[data-legend]").textContent = label;
  element.querySelector("[data-letter]").textContent = letter;
  quoteList.append(element);
  const fields = Object.fromEntries(
    Array.from(element.querySelectorAll("[data-field]"), (input) => {
      input.name = `${letter}-${input.dataset.field}`;
      return [input.dataset.field, input];
    }),
  );
  return { label, element, fields };
});

const example = [
  { name: "示例货代 A", mode: "weight", weight: 100, rate: 7.8, pickup: 80, delivery: 140, other: 0 },
  { name: "示例货代 B", mode: "flat", flat: 860, pickup: 0, delivery: 80, other: 0 },
];

function syncPricingMode(quote) {
  const weightMode = quote.fields.mode.value === "weight";
  const groups = [
    { on: weightMode, selector: "[data-weight]", fields: [quote.fields.weight, quote.fields.rate] },
    { on: !weightMode, selector: "[data-flat]", fields: [quote.fields.flat] },
  ];

  for (const { on, selector, fields } of groups) {
    for (const label of quote.element.querySelectorAll(selector)) label.hidden = !on;
    for (const input of fields) {
      input.disabled = !on;
      input.required = on;
    }
  }
}

function markInvalid(input) {
  const { badInput, valid, valueMissing } = input.validity;
  const invalid = !input.disabled && (badInput || (!valid && !valueMissing));
  if (invalid) input.setAttribute("aria-invalid", "true");
  else input.removeAttribute("aria-invalid");
  return invalid;
}

function readNumber(input) {
  return input.value === "" ? null : input.valueAsNumber;
}

function readQuote({ label, fields }, units, today) {
  if (Object.values(fields).some((input) => !input.disabled && !input.validity.valid)) return null;
  return calculateQuote({
    label,
    name: fields.name.value.trim(),
    mode: fields.mode.value,
    weight: readNumber(fields.weight),
    rate: readNumber(fields.rate),
    flat: readNumber(fields.flat),
    pickup: readNumber(fields.pickup),
    delivery: readNumber(fields.delivery),
    other: readNumber(fields.other),
    expires: fields.expires.value,
    confirmed: fields.confirmed.checked,
  }, units, today);
}

function localDate() {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}

function getState() {
  const units = unitsInput.validity.valid ? readNumber(unitsInput) : null;
  const today = localDate();
  const entries = quotes.map((quote) => readQuote(quote, units, today));
  return { units, currency: currencyInput.value, entries };
}

function drawQuote(quote, label, format, winner) {
  const row = resultTemplate.content.firstElementChild.cloneNode(true);
  row.querySelector("[data-name]").textContent = quote?.name ? `${label} · ${quote.name}` : label;
  row.querySelector("[data-lowest]").hidden = !winner;
  for (const field of ["total", "base", "extras", "unit"]) {
    const value = field === "unit" ? quote?.perUnit : quote?.[field];
    row.querySelector(`[data-${field}]`).textContent = value == null ? "—" : format(value);
  }
  return row;
}

function comparisonMessage(comparison, format) {
  if (comparison.difference === 0) return comparison.confirmed ? "两份报价的总额相同。" : "两份报价的已录入金额相同。";
  const difference = format(comparison.difference);
  return comparison.confirmed
    ? `${comparison.lower.label} 的整票费用低 ${difference}。`
    : `已录入金额相差 ${difference}，还有事项待确认。`;
}

function render() {
  const { units, currency, entries } = getState();
  const [first, second] = entries;
  const ready = units !== null && first !== null && second !== null;
  const comparison = ready ? compareQuotes(first, second) : null;
  const money = new Intl.NumberFormat("zh-CN", { style: "currency", currency });
  const format = (cents) => money.format(cents / 100);
  const invalidFields = Array.from(form.querySelectorAll("input")).map(markInvalid);

  let status = "填写件数和两份报价，结果会在这里更新。";
  if (invalidFields.some(Boolean)) status = "请检查标出的字段。金额最多填写两位小数，重量最多三位，件数须为正整数。";
  else if (comparison) status = comparisonMessage(comparison, format);
  message.textContent = status;

  const winner = comparison?.confirmed ? comparison.lower : null;
  resultRows.replaceChildren(...entries.map((entry, index) =>
    drawQuote(entry, quotes[index].label, format, entry !== null && entry === winner)));
  const issues = entries.flatMap((entry) => entry?.issues.length
    ? [`${entry.label}：${entry.issues.join("，")}`]
    : []);
  pending.textContent = issues.join("。") + (issues.length ? "。" : "");
  pending.hidden = issues.length === 0;
  exportButton.disabled = !ready;
}

form.addEventListener("submit", (event) => event.preventDefault());
form.addEventListener("input", (event) => {
  const quote = quotes.find(({ element }) => element.contains(event.target));
  if (quote && event.target !== quote.fields.confirmed && event.target !== quote.fields.name) {
    quote.fields.confirmed.checked = false;
    if (event.target === quote.fields.mode) syncPricingMode(quote);
  }
  if (event.target === currencyInput) {
    for (const { fields } of quotes) fields.confirmed.checked = false;
  }
  render();
});

function reset() {
  form.reset();
  for (const quote of quotes) syncPricingMode(quote);
}

function hasQuoteData() {
  return unitsInput.value !== "" || quotes.some(({ fields }) =>
    Object.entries(fields).some(([key, input]) => key !== "mode" && (input.type === "checkbox" ? input.checked : input.value !== "")));
}

sampleButton.addEventListener("click", () => {
  if (hasQuoteData() && !window.confirm("载入示例会覆盖当前报价。继续吗？")) return;
  reset();
  unitsInput.value = 100;
  quotes.forEach((quote, index) => {
    for (const [key, value] of Object.entries(example[index])) quote.fields[key].value = value;
    quote.fields.confirmed.checked = true;
    syncPricingMode(quote);
  });
  render();
  unitsInput.focus();
});

clearButton.addEventListener("click", () => {
  if (hasQuoteData() && !window.confirm("清空当前货件和报价？")) return;
  reset();
  render();
  unitsInput.focus();
});

exportButton.addEventListener("click", () => {
  const { entries, units, currency } = getState();
  if (!units || entries.some((entry) => entry === null)) return;
  const blob = new Blob([makeCsv(entries, units, currency)], { type: "text/csv;charset=utf-8" });
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = "1跨境-报价对比.csv";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 1000);
});

render();
