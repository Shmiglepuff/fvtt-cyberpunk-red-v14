import SystemUtils from "../../../modules/utils/cpr-systemUtils.js";

const text = (key) => SystemUtils.Localize("CPR.voltTour." + key);
const routes = {
  club: [
    ["template", '[data-b="club"]'],
    ["floors", "[data-levels]"],
  ],
  custom: [
    ["new", '[data-b="new"]'],
    ["room", '[data-b="tool-room"]'],
    ["door", '[data-b="tool-door"]'],
    ["light", '[data-b="tool-light"]'],
    ["entry", '[data-b="prop-entry"]'],
  ],
};

// Only remember progress on this client until the Foundry page reloads.
// Closing and reopening VOLT should not interrupt a lesson.
let progress = { route: "club", index: 0 };

const clamp = (n, min, max) => Math.max(min, Math.min(n, max));

// The guide only borrows the editor's controls. Never invoke map commands
// when explaining them, especially publish, party activation or replacement.
export class VoltTour {
  constructor(root) {
    this.root = root;
    this.layer = root.querySelector("[data-tour]");
    this.card = this.layer.querySelector(".vb-tour-card");
    this.ring = this.layer.querySelector(".vb-tour-ring");
    this.next = this.card.querySelector('[data-guide="next"]');
    this.route = progress.route;
    this.index = progress.index;
    this.layer.onclick = (event) => {
      const button = event.target.closest("button");
      if (!button) return;
      const { route, step, guide } = button.dataset;
      if (route) {
        this.route = route;
        this.show(0);
      } else if (step !== undefined) this.show(Number(step));
      else if (guide === "close" || guide === "try")
        this.close(guide === "try");
      else if (guide === "back") this.show(this.index - 1);
      else if (guide === "next") {
        if (this.index < this.steps.length - 1) this.show(this.index + 1);
        else {
          this.index = 0;
          this.close();
        }
      }
    };
    this.layer.onpointerdown = (event) => {
      if (event.target === this.layer) event.preventDefault();
    };
    this.layer.onkeydown = (event) => this.keydown(event);
  }

  get active() {
    return !this.layer.hidden;
  }

  open() {
    if (this.active) return;
    const root = this.root;
    this.launch = root.querySelector(
      root.classList.contains("vb-peek")
        ? '.vb-controls [data-b="tour"]'
        : '.vb-top [data-b="tour"]',
    );
    this.launch.setAttribute("aria-expanded", "true");
    this.scroll = Array.from(
      root.querySelectorAll(".vb-rail, [data-levels]"),
      (node) => [node, node.scrollTop, node.scrollLeft],
    );
    // Temporarily reveal the tools without closing the catalog, cancelling
    // asset replacement or losing a character's trial path in player view.
    this.preview = root.classList.contains("vb-peek");
    this.catalog = root.querySelector("[data-catalog]");
    this.palette = root.querySelector("[data-palette]");
    this.withCatalog = !this.catalog.hidden;
    if (this.preview) {
      this.viewLabel = root.querySelector('[data-b="preview"] span');
      this.previousLabel = this.viewLabel.textContent;
      this.viewLabel.textContent = text("playerView");
      root.classList.remove("vb-peek");
    }
    if (this.withCatalog) {
      this.catalog.hidden = true;
      this.palette.hidden = false;
      root.querySelector(".vb-layout").classList.remove("catalog");
    }
    this.layer.hidden = false;
    this.next.focus({ preventScroll: true });
    this.background = Array.from(
      root.querySelectorAll(":scope > .vb-top, :scope > .vb-layout"),
    );
    for (const el of this.background) el.inert = true;
    this.resize = new ResizeObserver(() => this.place());
    this.resize.observe(this.layer);
    this.resize.observe(this.card);
    this.show(this.index);
  }

  close(tryStep = false) {
    if (!this.active) return;
    progress = { route: this.route, index: this.index };
    this.resize.disconnect();
    const target = this.target;
    this.target = null;
    this.layer.hidden = true;
    for (const el of this.background) el.inert = false;
    if (this.withCatalog) {
      this.catalog.hidden = false;
      this.palette.hidden = true;
      this.root.querySelector(".vb-layout").classList.add("catalog");
    }
    if (this.preview) {
      this.viewLabel.textContent = this.previousLabel;
      this.root.classList.add("vb-peek");
    }
    for (const [node, top, left] of this.scroll) {
      node.scrollTop = top;
      node.scrollLeft = left;
    }
    this.launch.setAttribute("aria-expanded", "false");
    // "Back to map" reveals the actual tool. Never trigger its action.
    // Escape and X restore the exact previous scroll position and focus.
    if (tryStep && target?.offsetWidth && target.matches("button:enabled")) {
      target.scrollIntoView({
        block: "nearest",
        inline: "nearest",
        behavior: "instant",
      });
      target.focus({ preventScroll: true });
      target.classList.add("vb-tour-return");
      target.addEventListener(
        "blur",
        () => target.classList.remove("vb-tour-return"),
        { once: true },
      );
    } else this.launch.focus({ preventScroll: true });
  }

  keydown(event) {
    event.stopPropagation();
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const buttons = [...this.card.querySelectorAll("button:enabled")];
    const last = buttons.length - 1;
    if (event.key === "Tab") {
      const i = buttons.indexOf(event.target);
      if (event.shiftKey ? i !== 0 : i !== last) return;
      event.preventDefault();
      buttons[event.shiftKey ? last : 0].focus();
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      this.close();
      return;
    }
    const jump = {
      ArrowLeft: this.index - 1,
      ArrowRight: this.index + 1,
      Home: 0,
      End: this.steps.length - 1,
    };
    if (!Object.hasOwn(jump, event.key)) return;
    event.preventDefault();
    this.show(clamp(jump[event.key], 0, this.steps.length - 1));
  }

  show(index) {
    const saved = this.root.querySelector('[data-b="party"]');
    const copy =
      this.root.querySelector('[data-b="publish"]').dataset.copy === "true";
    this.steps = [
      ...routes[this.route],
      ["preview", '[data-b="preview"]'],
      saved
        ? ["view", '[data-b="view"]']
        : [copy ? "copy" : "publish", '[data-b="publish"]'],
      saved ? ["party", '[data-b="party"]'] : ["waiting", "[data-play]"],
      ["library", '[data-b="library"]'],
    ];
    this.index = index;
    const [key, selector] = this.steps[index];
    const total = this.steps.length;
    const dots = this.card.querySelector(".vb-tour-steps");
    if (dots.childElementCount !== total) {
      dots.replaceChildren(
        ...this.steps.map((_, i) => {
          const dot = this.root.ownerDocument.createElement("button");
          dot.type = "button";
          dot.dataset.step = i;
          return dot;
        }),
      );
    }
    for (const button of this.card.querySelectorAll("[data-route]"))
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.route === this.route),
      );
    for (const [i, dot] of [...dots.children].entries()) {
      dot.title = text(this.steps[i][0] + ".title");
      dot.setAttribute("aria-label", i + 1 + " · " + dot.title);
      dot.setAttribute("aria-current", i === index ? "step" : "false");
      dot.classList.toggle("passed", i < index);
    }
    this.card.querySelector("[data-count]").textContent = SystemUtils.Format(
      "CPR.voltTour.step",
      { current: index + 1, total },
    );
    this.card.querySelector("h2").textContent = text(key + ".title");
    this.card.querySelector("p").textContent = text(key + ".body");
    const back = this.card.querySelector('[data-guide="back"]');
    if (!index && back.matches(":focus"))
      this.next.focus({ preventScroll: true });
    back.disabled = index === 0;
    this.next.textContent = text(index + 1 === total ? "done" : "next");
    this.card.scrollTop = 0;
    if (this.target) this.resize.unobserve(this.target);
    this.target = this.root.querySelector(selector);
    this.resize.observe(this.target);
    this.place();
  }

  place() {
    if (
      !this.active ||
      !this.target?.isConnected ||
      !this.layer.offsetWidth ||
      !this.layer.getClientRects().length
    )
      return;
    const box = this.layer.getBoundingClientRect();
    const width = this.layer.clientWidth,
      height = this.layer.clientHeight;
    const scale = width / box.width;
    const rail = this.target.closest(".vb-rail");
    if (rail) {
      const r = rail.getBoundingClientRect(),
        t = this.target.getBoundingClientRect();
      if (t.top < r.top + 6 || t.bottom > r.bottom - 6)
        rail.scrollTop += ((t.top + t.bottom - r.top - r.bottom) / 2) * scale;
    }
    const rect = this.target.getBoundingClientRect();
    const x = (rect.left - box.left) * scale;
    const y = (rect.top - box.top) * scale;
    const w = rect.width * scale,
      h = rect.height * scale;
    Object.assign(this.ring.style, {
      left: x - 4 + "px",
      top: y - 4 + "px",
      width: w + 8 + "px",
      height: h + 8 + "px",
    });
    const cw = this.card.offsetWidth,
      ch = this.card.offsetHeight;
    const gap = 18,
      edge = 10;
    let left = x + (w - cw) / 2,
      top = y + (h - ch) / 2;
    if (x + w + gap + cw + edge <= width) left = x + w + gap;
    else if (x - gap - cw >= edge) left = x - gap - cw;
    else top = y + h / 2 < height / 2 ? y + h + gap : y - ch - gap;
    this.card.style.left = clamp(left, edge, width - cw - edge) + "px";
    this.card.style.top = clamp(top, edge, height - ch - edge) + "px";
  }
}
