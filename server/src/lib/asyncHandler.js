/**
 * Wrap an async Express handler so a rejected promise reaches the error handler.
 * Express 4 does not do this by itself; without it, a thrown AppError would hang the request.
 * @param {(req: import('express').Request, res: import('express').Response,
 *   next: import('express').NextFunction) => Promise<unknown>} handler
 * @returns {import('express').RequestHandler}
 */
export function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}
