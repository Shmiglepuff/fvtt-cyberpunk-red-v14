export default class Progress {
  constructor({
    id = "cpr-default-progress",
    max = 100,
    label = game.i18n.localize("CPR.progress.default"),
    classes = [],
    closeWhenFull = false,
  } = {}) {
    this.id = id;
    this.value = 0;
    this.max = max;
    this.label = label;
    this.classes = classes;
    this.element = null;
    this.closeWhenFull = closeWhenFull;
  }

  static TEMPLATE = `templates/progress-bar.hbs`;

  get percent() {
    if (!Number.isFinite(this.max) || this.max <= 0) return 0;
    return Math.min(100, Math.max(0, Math.floor((this.value / this.max) * 100)));
  }

  advance(by = 1) {
    if (this.value >= this.max) return;
    this.value = Math.min(this.max, this.value + Math.abs(by));
    this.render();
  }

  close() {
    const bar = this.element;
    if (!bar || bar.hidden) return;
    bar.style.transition = "opacity 2s ease";
    bar.style.opacity = "0";
    window.setTimeout(() => {
      bar.hidden = true;
    }, 2000);
  }

  static async createElement(options = {}, parentElement = null) {
    const progress = new Progress(options);
    const rawTemplate = await foundry.applications.handlebars.renderTemplate(
      `systems/${game.system.id}/${this.TEMPLATE}`,
      progress,
    );
    const htmlTemplate = document.createElement("template");
    htmlTemplate.innerHTML = rawTemplate;
    const [element] = htmlTemplate.content.children;
    progress.element = element;
    if (parentElement) {
      parentElement.appendChild(element);
    }
    return progress;
  }

  render() {
    if (!this.element) return;

    const { element } = this;
    const progressBar = element.querySelector(".progress-bar");
    const label = element.querySelector(".progress-label");
    const currentCount = element.querySelector(".current-count");
    const maxCount = element.querySelector(".max-count");
    const percentLabel = element.querySelector(".progress-percent");

    if (progressBar) progressBar.style.width = `${this.percent}%`;
    if (label) label.textContent = game.i18n.localize(this.label);
    if (currentCount) currentCount.textContent = String(this.value);
    if (maxCount) maxCount.textContent = String(this.max);
    if (percentLabel) percentLabel.textContent = `${this.percent}%`;

    if (this.closeWhenFull && this.value >= this.max) {
      this.close();
    }
  }
}
