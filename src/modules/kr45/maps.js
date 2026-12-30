// Paths are relative to the installed system, shared by the UI and release checks.
export const mapImages = Object.freeze({
  train: "images/kr45/train.jpg",
  track: "images/kr45/track.jpg",
  bar: "images/kr45/bar.jpg",
});

// Foundry v14 stores the background on a Level, not on the Scene.
export function mapLevel(src) {
  const initialLevel = "defaultLevel0000";
  return {
    initialLevel,
    levels: [
      {
        _id: initialLevel,
        name: "Основной уровень",
        elevation: { bottom: 0, top: 20, base: 0 },
        background: { src },
      },
    ],
  };
}

export function canRestoreMap(scene) {
  return (
    scene?.levels?.size === 1 &&
    !!scene.firstLevel &&
    !scene.firstLevel.background?.src
  );
}
