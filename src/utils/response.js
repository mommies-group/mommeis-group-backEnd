export class AppError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

export const sendSuccess = (res, data, status = 200) =>
  res.status(status).json({
    success: true,
    data,
    message: "Request completed successfully",
  });

export const sendError = (res, status, code) =>
  res.status(status).json({
    success: false,
    message: "Request failed",
    error: { code },
  });

export const asyncHandler = (handler) => (req, res, next) =>
  Promise.resolve(handler(req, res, next)).catch(next);
