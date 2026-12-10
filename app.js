import { calculateQuote, compareQuotes, feeFields, makeCsv } from "./quote.js";
import { enhanceSelect } from "./select.js";
import { createDatePicker } from "./date.js";
import { applyLanguage, languageUrl, localeTag, text } from "./locale.js";

const form = document.querySelector("#worksheet");
const unitsInput = document.querySelector("#units");
const unitButtons = Array.from(form.querySelectorAll("[data-unit-step]"));
const currencyInput = document.querySelector("#currency");
const sampleButton = document.querySelector("#sample");
const clearButton = document.querySelector("#clear");
const exportButton = document.querySelector("#export");
const message = document.querySelector("#result-message");
const pendingBox = document.querySelector("#pending-box");
const pending = document.querySelector("#pending");
const exportHint = document.querySelector("#export-hint");
const resultCurrency = document.querySelector("#result-currency");
const resultHeading = document.querySelector("#comparison-title");
const sampleNote = document.querySelector("#sample-note");
const confirmDialog = document.querySelector("#confirm-dialog");
const quoteList = document.querySelector("#quotes");
const quoteTemplate = document.querySelector("#quote-template");
const languageSwitch = document.querySelector("#language-switch");
const quoteLabel = (letter) => text(`报价 ${letter}`, `Quote ${letter}`);
const exampleName = (letter) => text(`示例货代 ${letter}`, `Sample forwarder ${letter}`);

const quotes = ["A", "B"].map((letter) => {
  const element = quoteTemplate.content.firstElementChild.cloneNode(true);
  const label = quoteLabel(letter);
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
  const suffix = letter.toLowerCase();
  const resultName = document.querySelector(`#name-${suffix}`);
  const resultCells = Object.fromEntries(["total", "unit", "base", "extras"].map((key) => [
    key, document.querySelector(`[data-result="${key}-${suffix}"]`),
  ]));
  return { letter, get label() { return quoteLabel(letter); }, element, fields, resultName, resultCells };
});

const datePicker = createDatePicker(document.querySelector("#date-dialog"));
const updateControls = [
  enhanceSelect(currencyInput, { showCode: true }),
  ...quotes.map(({ fields }) => enhanceSelect(fields.mode)),
  ...quotes.map((quote) => datePicker.attach(quote.fields.expires, () => quote.label)),
];

const example = [
  { mode: "weight", weight: 100, rate: 7.8, pickup: 80, delivery: 140, other: 0 },
  { mode: "flat", flat: 860, pickup: 0, delivery: 80, other: 0 },
];

function syncPricingMode(quote) {
  const weightMode = quote.fields.mode.value === "weight";
  const groups = [
    { on: weightMode, selector: "[data-weight]", fields: [quote.fields.weight, quote.fields.rate] },
    { on: !weightMode, selector: "[data-flat]", fields: [quote.fields.flat] },
  ];

  for (const { on, selector, fields } of groups) {
    for (const field of quote.element.querySelectorAll(selector)) field.hidden = !on;
    for (const input of fields) {
      input.disabled = !on;
      input.required = on;
    }
  }
}

function addNumberArrows(input, container) {
  const label = container.querySelector("label");
  input.id = input.name;
  label.htmlFor = input.id;
  const arrows = document.createElement("div");
  arrows.className = "number-arrows";
  const buttons = [1, -1].map((direction) => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.step = direction;
    button.addEventListener("click", () => {
      const previous = input.value;
      if (!previous) input.value = String(Math.max(Number(input.min), Number(input.step)));
      else if (direction === 1) input.stepUp();
      else input.stepDown();
      if (input.value !== previous) input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    return button;
  });
  arrows.append(...buttons);
  input.parentElement.append(arrows);

  return () => {
    const invalid = input.disabled || (input.value !== "" && !input.validity.valid) || input.validity.badInput;
    buttons[0].disabled = invalid || input.valueAsNumber >= Number(input.max);
    buttons[1].disabled = invalid || input.value === "" || input.valueAsNumber <= Number(input.min);
    buttons.forEach((button, index) => {
      const action = index === 0 ? text("增加", "Increase ") : text("减少", "Decrease ");
      button.setAttribute("aria-label", `${quoteLabel(input.name[0])} · ${action}${label.textContent}`);
    });
  };
}

const numberFields = Array.from(form.querySelectorAll('input[type="number"]'), (input) => {
  const error = document.createElement("span");
  error.id = `${input.name}-error`;
  error.className = "field-hint field-error";
  error.hidden = true;
  const container = input === unitsInput
    ? input.closest(".quantity-field")
    : input.closest(".number-field");
  const syncArrows = input === unitsInput ? null : addNumberArrows(input, container);
  container.append(error);
  const descriptions = input.getAttribute("aria-describedby");
  input.setAttribute("aria-describedby", [descriptions, error.id].filter(Boolean).join(" "));
  return { input, error, syncArrows };
});

function markInvalid({ input, error, syncArrows }) {
  syncArrows?.();
  const { badInput, rangeUnderflow, rangeOverflow, stepMismatch } = input.validity;
  let reason = "";
  if (!input.disabled) {
    if (badInput) reason = text("请输入有效数字。", "Enter a valid number.");
    else if (rangeUnderflow) reason = text(`最小值为 ${input.min}。`, `Minimum: ${input.min}.`);
    else if (rangeOverflow) reason = text(`最大值为 ${input.max}。`, `Maximum: ${input.max}.`);
    else if (stepMismatch) {
      if (input.step === "1") reason = text("请填写整数。", "Enter a whole number.");
      else {
        const places = input.step.split(".")[1].length;
        reason = text(`最多填写 ${places} 位小数。`, `Use at most ${places} decimal places.`);
      }
    }
  }
  error.textContent = reason;
  error.hidden = !reason;
  if (reason) input.setAttribute("aria-invalid", "true");
  else input.removeAttribute("aria-invalid");
  return Boolean(reason);
}

const quoteNotices = quotes.map((quote) => [...feeFields.map(([field]) => field), "expires", "confirmed"].map((field) => {
  const input = quote.fields[field];
  const container = input.closest(".number-field, .date-field, .quote-review");
  const control = field === "expires" ? container.querySelector(".date-trigger") : input;
  if (!control.id) control.id = input.name;
  const description = control.getAttribute("aria-describedby");
  const notice = document.createElement("span");
  notice.id = `${input.name}-pending`;
  notice.className = "field-hint field-pending";
  notice.hidden = true;
  container.append(notice);
  return { field, container, control, description, notice };
}));

function activeNotice(entry, field, container) {
  if (!entry) return null;

  if (field === "confirmed") {
    return entry.confirmed ? null : {
      label: text("费用和交付范围", "Fees and delivery scope"),
      status: text("待核对", "Verify"),
    };
  }

  const label = container.querySelector("label").textContent;
  if (field === "expires") {
    return entry.expired ? { label, status: text("已过期", "Expired") } : null;
  }
  return entry.missingFees.includes(field) ? { label, status: text("待确认", "Unconfirmed") } : null;
}

function renderNotices(entries) {
  const items = [];
  entries.forEach((entry, index) => {
    for (const { field, container, control, description, notice } of quoteNotices[index]) {
      const issue = activeNotice(entry, field, container);
      notice.hidden = !issue;
      container.classList.toggle("needs-review", Boolean(issue));
      const describedBy = [description, issue ? notice.id : null].filter(Boolean).join(" ");
      if (describedBy) control.setAttribute("aria-describedby", describedBy);
      else control.removeAttribute("aria-describedby");

      if (issue) {
        notice.textContent = issue.status;
        const item = document.createElement("li");
        const link = document.createElement("a");
        link.href = `#${control.id}`;
        link.textContent = text(
          `${entry.label} · ${issue.label}：${issue.status}`,
          `${entry.label} · ${issue.label}: ${issue.status}`,
        );
        item.append(link);
        items.push(item);
      }
    }
  });
  pending.replaceChildren(...items);
  pendingBox.hidden = items.length === 0;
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

function drawQuote({ label, resultName, resultCells }, entry, format, winner) {
  resultName.textContent = label;
  if (entry?.name) {
    const name = document.createElement("small");
    name.textContent = entry.name;
    resultName.append(name);
  }

  for (const [field, cell] of Object.entries(resultCells)) {
    const value = field === "unit" ? entry?.perUnit : entry?.[field];
    cell.textContent = value == null ? "—" : format(value);
    cell.toggleAttribute("data-winner", winner && field === "total");
  }
}

function comparisonMessage(comparison, format) {
  if (comparison.difference === 0) return comparison.confirmed
    ? text("两份报价的总额相同。", "Both quotes have the same total.")
    : text("两份报价的已录入金额相同。", "The amounts entered for both quotes are equal.");
  const difference = format(comparison.difference);
  return comparison.confirmed
    ? text(`${comparison.lower.label} 的整票费用低 ${difference}。`, `${comparison.lower.label} costs ${difference} less.`)
    : text(`已录入金额相差 ${difference}，还有事项待确认。`, `The entered amounts differ by ${difference}. Some items are unconfirmed.`);
}

function render() {
  updateControls.forEach((update) => update());
  const invalidUnits = !unitsInput.validity.valid && !unitsInput.validity.valueMissing;
  unitButtons[0].disabled = invalidUnits || !unitsInput.value || unitsInput.valueAsNumber <= Number(unitsInput.min);
  unitButtons[1].disabled = invalidUnits || unitsInput.valueAsNumber >= Number(unitsInput.max);
  const { units, currency, entries } = getState();
  const [first, second] = entries;
  const comparison = first && second ? compareQuotes(first, second) : null;
  const money = new Intl.NumberFormat(localeTag(), { style: "currency", currency });
  const format = (cents) => money.format(cents / 100);
  const hasError = numberFields.map(markInvalid).some(Boolean);

  let status = text("填写两份报价，即可比较整票费用。", "Enter two quotes to compare shipment costs.");
  let state = "";
  if (hasError) {
    status = text("请检查表单中标出的字段。", "Check the highlighted fields.");
    state = "pending";
  } else if (comparison) {
    status = comparisonMessage(comparison, format);
    state = comparison.confirmed ? "ready" : "pending";
  } else if (first || second) {
    const readyQuote = (first || second).label;
    status = text(`已计算${readyQuote}，填写另一份报价即可比较。`, `${readyQuote} is calculated. Enter the other quote to compare.`);
  }

  if (message.textContent !== status) message.textContent = status;
  message.dataset.state = state;
  resultCurrency.textContent = currency;
  const winner = comparison?.confirmed ? comparison.lower : null;
  entries.forEach((entry, index) => drawQuote(quotes[index], entry, format, Boolean(entry && entry === winner)));

  renderNotices(entries);

  exportButton.disabled = !comparison || units === null;
  exportHint.textContent = comparison
    ? units === null
      ? text("补充商品件数后可导出对比表。", "Add the item count to enable download.")
      : text("可用 Excel 打开，表内保留待确认事项。", "Open the CSV in Excel to review any unconfirmed items.")
    : text("填写件数和两份报价后可下载。", "Enter the item count and both quotes to download.");
}

for (const button of unitButtons) {
  button.addEventListener("click", () => {
    if (!unitsInput.value) unitsInput.value = unitsInput.min;
    else if (button.dataset.unitStep === "1") unitsInput.stepUp();
    else unitsInput.stepDown();
    unitsInput.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

form.addEventListener("submit", (event) => event.preventDefault());
form.addEventListener("input", (event) => {
  const quote = quotes.find(({ element }) => element.contains(event.target));
  if (quote && event.target === quote.fields.name) delete quote.fields.name.dataset.exampleName;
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
  sampleNote.hidden = true;
  for (const quote of quotes) {
    delete quote.fields.name.dataset.exampleName;
    syncPricingMode(quote);
  }
}

function hasQuoteData() {
  return unitsInput.value !== "" || currencyInput.value !== "CNY" || quotes.some(({ fields }) =>
    fields.mode.value !== "weight" || Object.entries(fields).some(([key, input]) =>
      key !== "mode" && (input.type === "checkbox" ? input.checked : input.value !== "")));
}

let confirmedAction;

function confirmOverwrite({ title, description, button, action }) {
  if (!hasQuoteData()) {
    action();
    return;
  }
  confirmDialog.querySelector("#dialog-title").textContent = title;
  confirmDialog.querySelector("#dialog-description").textContent = description;
  confirmDialog.querySelector("#dialog-confirm").textContent = button;
  confirmedAction = action;
  confirmDialog.showModal();
}

confirmDialog.addEventListener("submit", (event) => {
  event.preventDefault();
  const action = confirmedAction;
  confirmedAction = undefined;
  confirmDialog.close();
  if (event.submitter?.value === "confirm") action();
});

function loadExample() {
  reset();
  unitsInput.value = 100;
  quotes.forEach((quote, index) => {
    for (const [key, value] of Object.entries(example[index])) quote.fields[key].value = value;
    quote.fields.name.value = exampleName(quote.letter);
    quote.fields.name.dataset.exampleName = "";
    quote.fields.confirmed.checked = true;
    syncPricingMode(quote);
  });
  sampleNote.hidden = false;
  render();
  resultHeading.focus();
}

sampleButton.addEventListener("click", () => confirmOverwrite({
  title: text("载入演示报价？", "Load sample quotes?"),
  description: text("当前填写的货件和两份报价会被示例替换。", "The sample will replace the current shipment details and both quotes."),
  button: text("载入示例", "Load example"),
  action: loadExample,
}));

clearButton.addEventListener("click", () => confirmOverwrite({
  title: text("清空表单？", "Clear the form?"),
  description: text("当前填写的货件和两份报价会被清除。", "This clears the shipment details and both quotes."),
  button: text("清空表单", "Clear form"),
  action() {
    reset();
    render();
    unitsInput.focus();
  },
}));

exportButton.addEventListener("click", () => {
  const { entries, units, currency } = getState();
  if (!units || entries.some((entry) => entry === null)) return;
  const blob = new Blob([makeCsv(entries, units, currency)], { type: "text/csv;charset=utf-8" });
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = text("1跨境-报价对比.csv", "1-cross-border-quote-comparison.csv");
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(href), 1000);
});

function refreshLanguage(next) {
  applyLanguage(next);
  for (const quote of quotes) {
    quote.element.querySelector("[data-title]").textContent = quote.label;
    quote.element.querySelector("[data-legend]").textContent = quote.label;
    if ("exampleName" in quote.fields.name.dataset) quote.fields.name.value = exampleName(quote.letter);
  }
  render();
}

languageSwitch.addEventListener("click", (event) => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const next = text("en", "zh");
  window.history.replaceState(null, "", languageUrl(next));
  refreshLanguage(next);
});

refreshLanguage();
