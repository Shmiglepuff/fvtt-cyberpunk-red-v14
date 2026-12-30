// Search never changes selection. A filtered group toggle affects only the rows
// the GM can see. Keep disabled groups expandable to restore individual packs.
export function terms(value) {
  return value
    .trim()
    .toLocaleLowerCase()
    .replaceAll("ё", "е")
    .split(/\s+/)
    .filter(Boolean);
}
export function matchesPack(query, group, label) {
  const text = terms(group + " " + label).join(" ");
  return query.every((word) => text.includes(word));
}

export function bindPackFilter(root, scrollTop = 0) {
  const search = root.querySelector("[data-pack-search]");
  const clear = root.querySelector("[data-clear-search]");
  const list = root.querySelector(".cp-pack-list");
  const groups = Array.from(
    root.querySelectorAll(".cp-pack-section"),
    (section) => {
      const button = section.querySelector("[data-pack-fold]");
      const boxes = [...section.querySelectorAll("[data-pack-id]")];
      return {
        section,
        button,
        boxes,
        folder: button.querySelector("span").textContent,
        toggle: section.querySelector(".cpr-browser-compendia-group-toggle"),
        count: button.querySelector("small"),
        options: section.querySelector(".cp-pack-options"),
        folded: false,
      };
    },
  );
  const all = groups.flatMap((g) => g.boxes);
  function refresh() {
    const query = terms(search.value);
    clear.hidden = !search.value;
    let found = 0;
    for (const g of groups) {
      const shown = g.boxes.filter((box) => {
        const row = box.closest("label");
        row.hidden = !matchesPack(query, g.folder, row.textContent);
        return !row.hidden;
      });
      const selected = shown.filter((b) => b.checked).length;
      g.section.hidden = shown.length === 0;
      g.toggle.checked = shown.length > 0 && selected === shown.length;
      g.toggle.indeterminate = selected > 0 && selected < shown.length;
      g.count.textContent = selected + " / " + shown.length;
      g.options.hidden = g.folded;
      g.button.setAttribute("aria-expanded", String(!g.folded));
      found += shown.length;
    }
    root.querySelector("output").textContent =
      all.filter((b) => b.checked).length + " / " + all.length;
    root.querySelector("[data-no-packs]").hidden = found !== 0;
  }
  for (const g of groups) {
    g.toggle.addEventListener("change", () => {
      for (const b of g.boxes)
        if (!b.closest("label").hidden) b.checked = g.toggle.checked;
      g.folded = false;
    });
    g.button.addEventListener("click", () => {
      g.folded = !g.folded;
      refresh();
    });
  }
  root.addEventListener("change", refresh);
  search.addEventListener("input", () => {
    for (const g of groups) g.folded = false;
    refresh();
    list.scrollTop = 0;
  });
  search.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") ev.preventDefault();
  });
  clear.addEventListener("click", () => {
    search.value = "";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    search.focus();
  });
  refresh();
  list.scrollTop = scrollTop;
}
