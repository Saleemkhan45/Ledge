let keepAlive = null;

/** On Vercel a function can be paused as soon as its answer is sent; this hook keeps it awake for work still running. */
export const setKeepAlive = (fn) => {
  keepAlive = fn;
};

/** Marks work that finishes after the answer, such as an email. */
export const inBackground = (promise) => {
  keepAlive?.(promise);
  return promise;
};
