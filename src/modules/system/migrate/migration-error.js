export default class MigrationError extends Error {
  /**
   * Extend the base Error class with information
   * related to the failed migration.
   *
   * @param {Object} data - extra data associated with this error
   * @param {string} message - the error message
   * @param {Object} options - additional options
   * @override
   */
  constructor(data = {}, message = "", options = {}) {
    super(message, options);
    const safeOptions = options && typeof options === "object" ? options : {};
    this.name = "MigrationError";
    this.type = safeOptions.type || "MigrationScriptError";
    const DataModelValidationError =
      foundry?.data?.validation?.DataModelValidationError;
    if (
      DataModelValidationError &&
      safeOptions.cause instanceof DataModelValidationError
    ) {
      this.type = "DataModelValidationError";
    }

    this.data = data && typeof data === "object" ? data : {};

    // Preserve caller-supplied migrationData while filling any missing defaults.
    const runner = game.cpr?.MigrationRunner;
    this.data.migrationData = {
      MigrationScript: runner?.currentMigration ?? null,
      currentVersion: runner?.currentDataModelVersion ?? null,
      newVersion: runner?.newDataModelVersion ?? null,
      errorPhase: null, // This is applied in the migration app.
      ...(this.data.migrationData &&
      typeof this.data.migrationData === "object"
        ? this.data.migrationData
        : {}),
    };

    this.data.message = this.message;
    this.data.originError = {
      message: safeOptions.cause?.message,
      stack: this.sanitizeStackTrace(safeOptions.cause?.stack || ""),
    };
    this.data.stack = this.sanitizeStackTrace(this.stack || "");
  }

  /**
   * Sanitize the stack trace of an error by removing the
   * user's host information.
   *
   * @param {string} trace - The error's stack trace.
   * @returns {string} - The sanitized stack trace.
   */
  // eslint-disable-next-line class-methods-use-this
  sanitizeStackTrace(trace) {
    return trace.replace(
      /\b(https?|wss?):\/\/([^/:]+)(:\d+)?/g,
      (match, protocol, host, port) => {
        return `${protocol}://host${port || ""}`;
      },
    );
  }
}
