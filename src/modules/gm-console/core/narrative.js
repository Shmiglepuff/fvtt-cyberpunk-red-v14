// Running the 70s, p. 3. Either column can be omitted. Zero is a valid code.
export const security = [-2, -1, -1, 0, 0, 1, 1, 1, 2, 3, 4];
export const utility = [4, 3, 2, 1, 1, 0, 0, 0, -1, -2, -2];
export const difficulties = { simple: 6, brief: 8, power: 10, long: 12 };

export function narrativeDV({
  task,
  securityCode = "",
  utilityCode = "",
  defender = false,
}) {
  const column = (values, code) => {
    if (code === "") return 0;
    if (!/^(?:[0-9]|10)$/.test(String(code))) throw RangeError("Invalid code");
    return values[Number(code)];
  };
  if (!Object.hasOwn(difficulties, task)) throw RangeError("Invalid task");
  return (
    difficulties[task] +
    column(security, securityCode) +
    column(utility, utilityCode) +
    (defender ? 2 : 0)
  );
}
