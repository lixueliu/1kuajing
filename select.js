export function enhanceSelect(select, { showCode = false } = {}) {
  const field = select.parentElement;
  const label = field.querySelector("label");
  const picker = document.createElement("div");
  const trigger = document.createElement("button");
  const menu = document.createElement("ul");
  const value = document.createElement("span");
  const arrow = document.createElement("span");
  const options = Array.from(select.options);
  let activeIndex = 0;
  let search = "";
  let lastTyped = 0;

  const id = select.id || select.name;
  select.id = id;
  label.id = `${id}-label`;
  label.htmlFor = `${id}-choice`;
  picker.className = "select-picker";
  trigger.id = `${id}-choice`;
  trigger.type = "button";
  trigger.className = "select-trigger";
  trigger.setAttribute("role", "combobox");
  trigger.setAttribute("aria-haspopup", "listbox");
  trigger.setAttribute("aria-expanded", "false");
  trigger.setAttribute("aria-labelledby", `${label.id} ${id}-value`);
  const description = select.getAttribute("aria-describedby");
  if (description) trigger.setAttribute("aria-describedby", description);

  value.id = `${id}-value`;
  value.className = "select-value";
  arrow.className = "select-chevron";
  arrow.setAttribute("aria-hidden", "true");
  trigger.append(value, arrow);

  menu.id = `${id}-choices`;
  menu.className = "select-menu";
  menu.hidden = true;
  menu.setAttribute("role", "listbox");
  menu.setAttribute("aria-labelledby", label.id);
  trigger.setAttribute("aria-controls", menu.id);

  function optionText(option) {
    const fragment = document.createDocumentFragment();
    const text = document.createElement("span");
    text.textContent = option.textContent;
    fragment.append(text);
    if (showCode) {
      const code = document.createElement("span");
      code.className = "select-code";
      code.textContent = option.value;
      fragment.append(code);
    }
    return fragment;
  }

  const items = options.map((option, index) => {
    const item = document.createElement("li");
    const check = document.createElement("span");
    item.id = `${id}-option-${index}`;
    item.className = "select-option";
    item.setAttribute("role", "option");
    check.className = "select-check";
    check.setAttribute("aria-hidden", "true");
    item.append(optionText(option), check);
    item.addEventListener("click", () => {
      choose(index);
      trigger.focus({ preventScroll: true });
    });
    return item;
  });

  function sync() {
    value.replaceChildren(optionText(options[select.selectedIndex]));
    items.forEach((item, index) => {
      item.firstElementChild.textContent = options[index].textContent;
      item.setAttribute("aria-selected", String(index === select.selectedIndex));
    });
  }

  function activate(index) {
    activeIndex = Math.max(0, Math.min(index, items.length - 1));
    items.forEach((item, position) => item.toggleAttribute("data-active", position === activeIndex));
    trigger.setAttribute("aria-activedescendant", items[activeIndex].id);
  }

  function open(index = select.selectedIndex) {
    menu.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    activate(index);
    const rect = trigger.getBoundingClientRect();
    const menuSpace = menu.offsetHeight + 6;
    picker.classList.toggle("opens-up", window.innerHeight - rect.bottom < menuSpace && rect.top >= menuSpace);
  }

  function close() {
    menu.hidden = true;
    search = "";
    trigger.setAttribute("aria-expanded", "false");
    trigger.removeAttribute("aria-activedescendant");
  }

  function choose(index) {
    close();
    if (select.selectedIndex === index) return;
    select.selectedIndex = index;
    sync();
    select.dispatchEvent(new Event("input", { bubbles: true }));
    select.dispatchEvent(new Event("change", { bubbles: true }));
  }

  trigger.addEventListener("click", () => {
    if (menu.hidden) open();
    else close();
  });
  menu.addEventListener("mousedown", (event) => event.preventDefault());
  document.addEventListener("pointerdown", (event) => {
    if (!menu.hidden && !picker.contains(event.target)) close();
  });
  trigger.addEventListener("focusout", () => {
    if (!menu.hidden) close();
  });

  trigger.addEventListener("keydown", (event) => {
    const { key } = event;
    if (key === "Tab") {
      if (!menu.hidden) choose(activeIndex);
      return;
    }
    if (key === "Escape" && !menu.hidden) {
      event.preventDefault();
      close();
    } else if (key === "ArrowDown" || key === "ArrowUp") {
      event.preventDefault();
      if (menu.hidden) open();
      else activate(activeIndex + (key === "ArrowDown" ? 1 : -1));
    } else if (key === "Home" || key === "End") {
      event.preventDefault();
      open(key === "Home" ? 0 : items.length - 1);
    } else if ((key === "Enter" || key === " ") && !menu.hidden) {
      event.preventDefault();
      choose(activeIndex);
    } else if (key.length === 1 && key !== " " && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const now = Date.now();
      search = now - lastTyped < 650 ? search + key.toLowerCase() : key.toLowerCase();
      lastTyped = now;
      const match = options.findIndex((option) =>
        [option.textContent, option.value].some((text) => text.toLowerCase().startsWith(search)));
      if (match >= 0) {
        event.preventDefault();
        open(match);
      }
    }
  });

  menu.append(...items);
  picker.append(trigger, menu);
  select.after(picker);
  select.hidden = true;
  sync();
  return sync;
}
