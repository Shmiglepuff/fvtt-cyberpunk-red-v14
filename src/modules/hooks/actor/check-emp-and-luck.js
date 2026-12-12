import SystemUtils from "../../utils/cpr-systemUtils.js";

const CheckEmpAndLuck = () => {
  /**
   * Warn if EMP or LUCK values exceed 2 digits (checking both stats independently
   * when both appear in the same form submission).
   */
  Hooks.on("preUpdateActor", (_, updatedData) => {
    const stats = updatedData.system?.stats;
    if (!stats?.emp && !stats?.luck) return;

    const candidates = [stats.emp, stats.luck].filter(Boolean);
    const hasTripleValue = candidates.some(
      (s) => s.value !== undefined && Number(s.value) > 99,
    );
    const hasTripleMax = candidates.some(
      (s) => s.max !== undefined && Number(s.max) > 99,
    );

    if (hasTripleValue) {
      SystemUtils.DisplayMessage("warn", "CPR.messages.tripleDigitStatValueWarn");
    }
    if (hasTripleMax) {
      SystemUtils.DisplayMessage("warn", "CPR.messages.tripleDigitStatMaxWarn");
    }
  });
};

export default CheckEmpAndLuck;
