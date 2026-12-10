import { localeTag, text } from "./locale.js";

function makeDate(year, month, day) {
  const date = new Date(2000, 0, 1, 12);
  date.setFullYear(year, month, day);
  return date;
}

function readDate(value) {
  const [year, month, day] = value.split("-").map(Number);
  return makeDate(year, month - 1, day);
}

function dateValue(date) {
  return [
    String(date.getFullYear()).padStart(4, "0"),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function addDays(date, days) {
  return makeDate(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function addMonths(date, months) {
  const year = date.getFullYear();
  const month = date.getMonth() + months;
  const lastDay = makeDate(year, month + 1, 0).getDate();
  return makeDate(year, month, Math.min(date.getDate(), lastDay));
}

function weekOffset(date) {
  return (date.getDay() + 6) % 7;
}

export function createDatePicker(dialog) {
  const title = dialog.querySelector("#date-title");
  const heading = dialog.querySelector("#date-month-label");
  const calendar = dialog.querySelector("tbody");
  const clearButton = dialog.querySelector("[data-date-clear]");
  let input;
  let opener;
  let activeDate;

  function close({ restoreFocus = true } = {}) {
    if (!opener) return;
    const button = opener;
    opener = null;
    dialog.close();
    button.setAttribute("aria-expanded", "false");
    if (restoreFocus) button.focus({ preventScroll: true });
  }

  function position({ makeRoom = false } = {}) {
    if (!opener || !dialog.open) return;
    const viewportWidth = document.documentElement.clientWidth;
    const viewportHeight = window.innerHeight;
    const anchor = opener.getBoundingClientRect();
    if (anchor.bottom < 0 || anchor.top > viewportHeight) {
      close({ restoreFocus: false });
      return;
    }

    const gap = 6;
    const margin = 8;
    const below = viewportHeight - anchor.bottom - gap - margin;
    const above = anchor.top - gap - margin;
    const border = dialog.offsetHeight - dialog.clientHeight;
    const preferredHeight = dialog.scrollHeight + border;
    if (makeRoom && preferredHeight > below && preferredHeight > above) {
      const page = document.scrollingElement;
      const down = Math.min(preferredHeight - below, Math.max(0, page.scrollHeight - page.clientHeight - page.scrollTop));
      const up = Math.min(preferredHeight - above, Math.max(0, page.scrollTop));
      const bottomSpace = below + down;
      const topSpace = above + up;
      const movement = bottomSpace > topSpace || (bottomSpace === topSpace && down <= up) ? down : -up;
      if (movement) {
        window.scrollBy({ top: movement, behavior: "instant" });
        position();
        return;
      }
    }
    const opensAbove = preferredHeight > below && above > below;
    const height = Math.max(0, Math.min(preferredHeight, opensAbove ? above : below));
    const left = Math.min(Math.max(margin, anchor.left), viewportWidth - dialog.offsetWidth - margin);
    dialog.style.left = `${left}px`;
    dialog.style.top = `${opensAbove ? anchor.top - gap - height : anchor.bottom + gap}px`;
    dialog.style.maxHeight = `${height}px`;
  }

  function focusDate() {
    const current = calendar.querySelector('[tabindex="0"]');
    current.focus({ preventScroll: true });
    const day = current.getBoundingClientRect();
    const popup = dialog.getBoundingClientRect();
    if (day.bottom > popup.bottom) dialog.scrollTop += day.bottom - popup.bottom;
    else if (day.top < popup.top) dialog.scrollTop -= popup.top - day.top;
  }

  function render({ focus = false } = {}) {
    const fullDate = new Intl.DateTimeFormat(localeTag(), { dateStyle: "full" });
    heading.textContent = new Intl.DateTimeFormat(localeTag(), { year: "numeric", month: "long" }).format(activeDate);
    clearButton.disabled = !input.value;
    const start = makeDate(activeDate.getFullYear(), activeDate.getMonth(), 1);
    const firstCell = addDays(start, -weekOffset(start));
    const current = dateValue(activeDate);
    const today = dateValue(new Date());
    const daysInMonth = makeDate(start.getFullYear(), start.getMonth() + 1, 0).getDate();
    const weeks = Math.ceil((weekOffset(start) + daysInMonth) / 7);
    const rows = [];

    for (let week = 0; week < weeks; week++) {
      const row = document.createElement("tr");
      for (let weekday = 0; weekday < 7; weekday++) {
        const date = addDays(firstCell, 7 * week + weekday);
        const value = dateValue(date);
        const cell = document.createElement("td");
        const button = document.createElement("button");
        button.type = "button";
        button.className = "date-day";
        button.dataset.date = value;
        button.textContent = date.getDate();
        button.tabIndex = value === current ? 0 : -1;
        button.setAttribute("aria-label", fullDate.format(date));
        button.classList.toggle("outside-month", date.getMonth() !== activeDate.getMonth());
        if (value === today) button.setAttribute("aria-current", "date");
        cell.setAttribute("aria-selected", String(value === input.value));
        cell.append(button);
        row.append(cell);
      }
      rows.push(row);
    }
    calendar.replaceChildren(...rows);
    position();
    if (focus && dialog.open) focusDate();
  }

  function commit(value) {
    if (input.value !== value) {
      input.value = value;
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }
    close();
  }

  const byDayKey = {
    ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7,
  };

  calendar.addEventListener("keydown", (event) => {
    const { key } = event;
    if (!event.target.matches(".date-day")) return;
    if (key in byDayKey) activeDate = addDays(activeDate, byDayKey[key]);
    else if (key === "Home") activeDate = addDays(activeDate, -weekOffset(activeDate));
    else if (key === "End") activeDate = addDays(activeDate, 6 - weekOffset(activeDate));
    else if (key === "PageUp") activeDate = addMonths(activeDate, event.shiftKey ? -12 : -1);
    else if (key === "PageDown") activeDate = addMonths(activeDate, event.shiftKey ? 12 : 1);
    else return;
    event.preventDefault();
    render({ focus: true });
  });

  calendar.addEventListener("click", (event) => {
    const day = event.target.closest(".date-day");
    if (day) commit(day.dataset.date);
  });

  for (const button of dialog.querySelectorAll("[data-month-step]")) {
    button.addEventListener("click", () => {
      activeDate = addMonths(activeDate, Number(button.dataset.monthStep));
      render();
    });
  }

  clearButton.addEventListener("click", () => commit(""));
  dialog.querySelector("[data-date-today]").addEventListener("click", () => commit(dateValue(new Date())));
  dialog.querySelector("[data-date-close]").addEventListener("click", () => close());

  document.addEventListener("keydown", (event) => {
    if (!dialog.open || event.key !== "Escape") return;
    event.preventDefault();
    close();
  });
  for (const type of ["pointerdown", "focusin"]) {
    document.addEventListener(type, (event) => {
      if (opener && !opener.contains(event.target) && !dialog.contains(event.target)) close({ restoreFocus: false });
    });
  }
  window.addEventListener("resize", () => position());
  window.addEventListener("scroll", () => position(), { passive: true });

  return {
    attach(field, quoteName) {
      const label = field.parentElement.querySelector("label");
      const button = document.createElement("button");
      const value = document.createElement("span");
      const icon = document.createElement("span");
      label.id = `${field.name}-label`;
      label.htmlFor = button.id = `${field.name}-picker`;
      button.type = "button";
      button.className = "date-trigger";
      button.setAttribute("aria-haspopup", "dialog");
      button.setAttribute("aria-expanded", "false");
      button.setAttribute("aria-controls", dialog.id);
      button.setAttribute("aria-labelledby", `${label.id} ${field.name}-value`);
      value.id = `${field.name}-value`;
      icon.className = "date-icon";
      icon.setAttribute("aria-hidden", "true");
      button.append(value, icon);
      field.after(button);
      field.hidden = true;

      button.addEventListener("click", () => {
        if (opener === button) {
          close();
          return;
        }
        close({ restoreFocus: false });
        input = field;
        opener = button;
        activeDate = input.value ? readDate(input.value) : new Date();
        title.textContent = text(`${quoteName()} 有效期`, `${quoteName()} expiry`);
        dialog.style.maxHeight = "";
        render();
        const anchor = button.getBoundingClientRect();
        dialog.style.top = `${anchor.top}px`;
        dialog.style.left = `${anchor.left}px`;
        dialog.show();
        button.setAttribute("aria-expanded", "true");
        position({ makeRoom: true });
        if (dialog.open) focusDate();
      });

      return () => {
        value.textContent = field.value || text("选择日期", "Select date");
        button.classList.toggle("date-empty", !field.value);
      };
    },
  };
}
