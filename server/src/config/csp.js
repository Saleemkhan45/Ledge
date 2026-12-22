// The browser security policy for the shop and the admin. vercel.json sends the same text with the built pages,
// and a unit test keeps the two copies equal.
// Styles allow 'unsafe-inline' because the toast messages add a <style> element; scripts never run inline.
export const CSP_DIRECTIVES = {
  "default-src": ["'self'"],
  "script-src": ["'self'"],
  "style-src": ["'self'", "'unsafe-inline'"],
  "img-src": ["'self'", "data:", "blob:", "https://res.cloudinary.com"],
  "font-src": ["'self'"],
  "connect-src": ["'self'"],
  "worker-src": ["'self'", "blob:"],
  "object-src": ["'none'"],
  "base-uri": ["'self'"],
  "form-action": ["'self'"],
  "frame-ancestors": ["'none'"],
};

export const CSP = Object.entries(CSP_DIRECTIVES)
  .map(([name, values]) => [name, ...values].join(" "))
  .join("; ");
