import TextUtils from "../../utils/TextUtils.js";

export default function registerTextEditorHelpers() {
  Handlebars.registerHelper("cprSanitizeText", (string) =>
    TextUtils.sanitizeEnrichedText(string),
  );

  Handlebars.registerHelper("cprSanitizeHTML", (string) => {
    if (typeof string !== "string") return "";
    return new Handlebars.SafeString(foundry.utils.cleanHTML(string));
  });

  Handlebars.registerHelper("cprTextTransform", (string, transform) => {
    const str = String(string ?? "");
    switch (transform) {
      case "upper":
        return str.toUpperCase();
      case "lower":
        return str.toLowerCase();
      default:
        return str;
    }
  });

  Handlebars.registerHelper(
    "cprProseMirror",
    (doc, name, enriched, options) => {
      const editable = options?.hash?.editable ?? true;
      const value = foundry.utils.getProperty(doc, name) ?? "";
      const element =
        foundry.applications.elements.HTMLProseMirrorElement.create({
          name,
          value,
          enriched: enriched ?? "",
          toggled: true,
          disabled: !editable,
        });
      return new Handlebars.SafeString(element.outerHTML);
    },
  );
}
