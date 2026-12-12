import { CPRRoll } from "../cpr-base-roll.js";

/**
 * Wrapper for a roll already evaluated on a RollTable (e.g. critical injuries).
 */
export class CPRTableRoll extends CPRRoll {
  static create(rollTitle, tableRoll, rollCard) {
    const rawFormula = tableRoll?.formula ?? tableRoll?._formula ?? "2d6";
    const { evalFormula, cprState } = CPRRoll.buildState(rawFormula, "", {
      rollTitle,
      rollCard,
    });
    const firstDice = tableRoll?.dice?.[0] ?? tableRoll?.terms?.[0];
    cprState.faces = Array.isArray(firstDice?.results)
      ? firstDice.results.map((die) => die.result)
      : [];
    const total = tableRoll?.total ?? 0;
    cprState.resultTotal = total;
    cprState.initialRoll = total;
    const roll = new CPRTableRoll(evalFormula, {}, { cprState });
    roll._tableRoll = tableRoll;
    return roll;
  }
}

export default CPRTableRoll;
