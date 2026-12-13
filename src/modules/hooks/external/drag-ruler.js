/* eslint-disable class-methods-use-this */

const InitializeDragRulerIntegration = () => {
  /**
   * DragRuler Module Integration
   * https://github.com/manuelVo/foundryvtt-drag-ruler/
   */
  Hooks.once("dragRuler.ready", (SpeedProvider) => {
    if (typeof globalThis.dragRuler?.registerSystem !== "function") return;

    class cprSpeedProvider extends SpeedProvider {
      get colors() {
        return [
          { id: "walk", default: 0x00ff00, name: "cprDragRuler.speeds.walk" },
          { id: "run", default: 0xff8000, name: "cprDragRuler.speeds.run" },
        ];
      }

      getRanges(token) {
        const derived = token?.actor?.system?.derivedStats;
        if (!derived?.walk || !derived?.run) return [];
        const walkSpeed = Math.max(
          0,
          derived.walk.value + (token.actor.bonuses?.walk ?? 0),
        );
        const runSpeed = Math.max(
          0,
          derived.run.value + (token.actor.bonuses?.run ?? 0),
        );
        return [
          { range: walkSpeed, color: "walk" },
          { range: runSpeed, color: "run" },
        ];
      }
    }

    globalThis.dragRuler.registerSystem(game.system.id, cprSpeedProvider);
  });
};

export default InitializeDragRulerIntegration;
