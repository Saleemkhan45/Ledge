import multer from "multer";
import AppError from "../utils/AppError.js";
import { env } from "../config/env.js";

export function notFoundHandler(req, res, next) {
  next(new AppError(404, "This address doesn't exist.", "NOT_FOUND"));
}

function normalize(error) {
  if (error instanceof AppError) return error;
  if (error?.code === 11000) {
    const field = Object.keys(error.keyPattern || {})[0] || "value";
    return new AppError(409, `That ${field} is already in use.`, "DUPLICATE", [{ field, message: "Already in use." }]);
  }
  if (error?.name === "ValidationError" && error.errors) {
    const details = Object.values(error.errors).map((e) => ({ field: e.path, message: e.message }));
    return new AppError(422, "Some fields need attention.", "VALIDATION", details);
  }
  if (error?.name === "CastError") return new AppError(400, "That ID isn't valid.", "BAD_ID");
  if (error instanceof multer.MulterError) {
    const message = error.code === "LIMIT_FILE_SIZE" ? "Images must be 5 MB or smaller." : "Those files couldn't be accepted.";
    return new AppError(400, message, "UPLOAD");
  }
  if (error?.type === "entity.parse.failed") return new AppError(400, "The request body isn't valid JSON.", "BAD_JSON");
  if (error?.type === "entity.too.large") return new AppError(413, "The request is too large.", "TOO_LARGE");
  return null;
}

// eslint-disable-next-line no-unused-vars -- Express recognises error handlers by their four arguments
export function errorHandler(error, req, res, next) {
  const known = normalize(error);
  if (!known || known.status >= 500) {
    console.error(
      JSON.stringify({ level: "error", requestId: req.id, method: req.method, path: req.path, message: error?.message, stack: error?.stack })
    );
  }
  const status = known?.status || 500;
  res.status(status).json({
    success: false,
    code: known?.code || "INTERNAL",
    message: known?.message || "Something went wrong on our side. Try again in a moment.",
    details: known?.details,
    requestId: req.id,
    ...(!env.isProd && !known ? { debug: error?.message } : {}),
  });
}
