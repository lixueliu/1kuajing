const originals = new WeakMap();
const languageTags = { zh: "zh-CN", en: "en-US" };
let language = new URLSearchParams(globalThis.location?.search).get("lang") === "en" ? "en" : "zh";

export function text(zh, en) {
  return language === "en" ? en : zh;
}

export function localeTag() {
  return languageTags[language];
}

export function languageUrl(nextLanguage, address = window.location.href) {
  const url = new URL(address);
  if (nextLanguage === "en") url.searchParams.set("lang", "en");
  else url.searchParams.delete("lang");
  return url;
}

export function applyLanguage(nextLanguage = language) {
  language = nextLanguage;
  document.documentElement.lang = localeTag();

  const switcher = document.querySelector("#language-switch");
  const next = text("en", "zh");
  switcher.href = languageUrl(next);
  switcher.textContent = text("en", "中");
  switcher.setAttribute("aria-label", text("切换到英文", "Switch to Chinese"));
  switcher.hreflang = languageTags[next];
  document.querySelector(".brand").href = text("./", "./?lang=en");

  for (const [key, attribute] of [
    ["en", null],
    ["en-aria-label", "aria-label"],
    ["en-placeholder", "placeholder"],
    ["en-content", "content"],
    ["en-href", "href"],
  ]) {
    for (const element of document.querySelectorAll(`[data-${key}]`)) {
      if (!originals.has(element)) originals.set(element, new Map());
      const initial = originals.get(element);
      if (!initial.has(key)) initial.set(key, attribute ? element.getAttribute(attribute) : element.textContent);
      const value = text(initial.get(key), element.getAttribute(`data-${key}`));
      if (attribute) element.setAttribute(attribute, value);
      else element.textContent = value;
    }
  }
}
