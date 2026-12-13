/**
 * Register Cyberpunk RED system fonts with Foundry's `CONFIG.fontDefinitions`.
 *
 * @param {string} systemId - Active Foundry system ID (e.g. "cyberpunk-red-core").
 */
export default function registerFonts(systemId) {
  const jostWeights = [100, 200, 300, 400, 500, 600, 700, 800, 900];
  const jostFonts = [
    ...jostWeights.map((weight) => ({
      urls: [`systems/${systemId}/fonts/Jost-${weight}.ttf`],
      weight,
    })),
    ...jostWeights.map((weight) => ({
      urls: [`systems/${systemId}/fonts/Jost-${weight}-italic.ttf`],
      weight,
      style: "italic",
    })),
  ];

  CONFIG.fontDefinitions.Jost = {
    editor: true,
    fonts: jostFonts,
  };

  CONFIG.fontDefinitions.Tektur = {
    editor: true,
    fonts: [
      {
        urls: [`systems/${systemId}/fonts/Tektur-Regular.ttf`],
        weight: 400,
      },
    ],
  };
}
