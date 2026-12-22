import { matchedData, validationResult } from "express-validator";
import AppError from "../utils/AppError.js";

/**
 * Runs the chains, then exposes only validated fields as req.valid.{body,query,params}.
 * Controllers read from there and never from req.body, so unexpected fields are dropped.
 */
export const validate = (...chains) => [
  ...chains.flat(),
  (req, res, next) => {
    const result = validationResult(req);
    if (!result.isEmpty()) {
      const details = result.array({ onlyFirstError: true }).map((e) => ({ field: e.path, message: e.msg }));
      return next(new AppError(422, details[0]?.message || "Some fields need attention.", "VALIDATION", details));
    }
    const pick = (location) => matchedData(req, { locations: [location], includeOptionals: false });
    req.valid = { body: pick("body"), query: pick("query"), params: pick("params") };
    next();
  },
];
