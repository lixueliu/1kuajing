const originals = new WeakMap();
const languageTags = { zh: "zh-CN", en: "en-US" };
const source = globalThis.document?.documentElement.lang === "en-US" ? "en" : "zh";
const translation = source === "zh" ? "en" : "zh";
const legacy = new URLSearchParams(globalThis.location?.search).get("lang");
let language = legacy === "en" || legacy === "zh" ? legacy : source;

export function text(zh, en) {
  return language === "en" ? en : zh;
}

export function localeTag() {
  return languageTags[language];
}

export function languageUrl(nextLanguage, address = window.location.href) {
  const url = new URL(address);
  url.pathname = nextLanguage === "en" ? "/en/" : "/";
  url.searchParams.delete("lang");
  return url;
}

export function applyLanguage(nextLanguage = language) {
  language = nextLanguage;
  document.documentElement.lang = localeTag();
  if (new URLSearchParams(location.search).has("lang")) {
    history.replaceState(null, "", languageUrl(language));
  }

  for (const attribute of [null, "aria-label", "placeholder", "content", "href", "hreflang"]) {
    const key = attribute ? `data-${translation}-${attribute}` : `data-${translation}`;
    for (const element of document.querySelectorAll(`[${key}]`)) {
      if (!originals.has(element)) originals.set(element, new Map());
      const initial = originals.get(element);
      if (!initial.has(key)) initial.set(key, attribute ? element.getAttribute(attribute) : element.textContent);
      const value = language === source ? initial.get(key) : element.getAttribute(key);
      if (attribute) element.setAttribute(attribute, value);
      else element.textContent = value;
    }
  }
  document.querySelector("#language-switch").href = languageUrl(text("en", "zh"));

  syncApplicationSchema();
}

function syncApplicationSchema() {
  const script = document.querySelector('script[type="application/ld+json"]');
  const schema = JSON.parse(script.textContent);
  const app = schema["@graph"].find(item => item["@type"] === "WebApplication");
  if (app.inLanguage !== localeTag()) {
    app.inLanguage = localeTag();
    app.name = document.querySelector("h1").textContent;
    app.url = document.querySelector('link[rel="canonical"]').href;
    app["@id"] = app.url + "#calculator";
    app.description = document.querySelector('meta[property="og:description"]').content;
    script.textContent = JSON.stringify(schema);
  }
}
