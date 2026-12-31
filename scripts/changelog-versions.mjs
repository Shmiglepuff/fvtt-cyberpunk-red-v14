// Foundry's journal generator recognizes "Version x.y.z" headings.
// Normalize translated titles in memory only. Keep the original Markdown,
// section text and any date or hotfix suffix intact.
export function normalizeVersionHeadings(markdown) {
  return markdown.replace(
    /^(##[ \t]+)(?:Version|Версия|Versión|Versione):?[ \t]+(\d+\.\d+)(\.\d+)?(?=\s|$)/gm,
    (_, prefix, version, patch) =>
      prefix + "Version " + version + (patch ?? ".0"),
  );
}

// Compare the original Markdown with the actual embedded LevelDB records.
// Include repeated version sections (older translations sometimes share a title).
export function checkJournalPages(markdown, pages, label) {
  const versions = [
    ...markdown.matchAll(/^##[ \t]+[^\d\r\n]*?(\d+\.\d+)(\.\d+)?\b/gm),
  ]
    .map(([, v, patch]) => "v" + v + (patch ?? ".0"))
    .sort();
  const actual = pages
    .map((page) => {
      if (!page?.text?.content?.trim())
        throw Error(
          label + " missing or empty page: " + (page?.name ?? "unknown"),
        );
      return page.name;
    })
    .sort();
  if (
    !versions.length ||
    versions.length !== actual.length ||
    versions.some((v, i) => actual[i] !== v)
  ) {
    const missing = versions.filter((v) => !actual.includes(v));
    throw Error(
      label +
        " expected " +
        versions.length +
        " pages, found " +
        actual.length +
        "; missing or changed: " +
        missing.join(", "),
    );
  }
  return actual.length;
}
