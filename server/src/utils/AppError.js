/** An error whose message is safe to show to the person using the app. */
export default class AppError extends Error {
  constructor(status, message, code = "ERROR", details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const notFound = (what) => new AppError(404, `${what} not found.`, "NOT_FOUND");
