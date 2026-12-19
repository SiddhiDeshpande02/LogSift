/**
 * The single error type the API throws on purpose. The central error handler turns it into
 * `{ error: { code, message, details } }` with the given HTTP status.
 */
export class AppError extends Error {
  /**
   * @param {number} status HTTP status code
   * @param {string} code stable, machine-readable code (e.g. "NOT_FOUND")
   * @param {string} message human-readable message, safe to show to clients
   * @param {unknown} [details] optional structured details (e.g. field errors)
   */
  constructor(status, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** @param {string} message @param {unknown} [details] */
  static badRequest(message, details) {
    return new AppError(400, 'VALIDATION_ERROR', message, details);
  }

  /** @param {string} [code] @param {string} [message] */
  static unauthorized(code = 'UNAUTHORIZED', message = 'Authentication required') {
    return new AppError(401, code, message);
  }

  /** @param {string} [message] */
  static notFound(message = 'Resource not found') {
    return new AppError(404, 'NOT_FOUND', message);
  }

  /** @param {string} code @param {string} message */
  static conflict(code, message) {
    return new AppError(409, code, message);
  }
}
