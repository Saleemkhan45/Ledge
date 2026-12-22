export const PERMISSIONS = Object.freeze({
  dashboard: ["dashboard.read"],
  products: ["products.read", "products.create", "products.update", "products.delete"],
  categories: ["categories.manage"],
  inventory: ["inventory.read", "inventory.adjust"],
  orders: ["orders.read", "orders.update", "orders.cancel"],
  returns: ["returns.read", "returns.update"],
  refunds: ["refunds.create"],
  payments: ["payments.read"],
  customers: ["customers.read", "customers.update"],
  coupons: ["coupons.read", "coupons.manage"],
  reviews: ["reviews.moderate"],
  notifications: ["notifications.send"],
  reports: ["reports.read"],
  settings: ["settings.manage"],
  staff: ["staff.manage"],
  audit: ["audit.read"],
});

export const ALL_PERMISSIONS = Object.freeze(Object.values(PERMISSIONS).flat());

/** Only a super admin's role carries these, so they cannot be granted one by one. */
export const SUPER_ADMIN_ONLY = Object.freeze(["staff.manage", "audit.read", "settings.manage"]);
export const GRANTABLE_PERMISSIONS = Object.freeze(ALL_PERMISSIONS.filter((p) => !SUPER_ADMIN_ONLY.includes(p)));

export const ROLE_PERMISSIONS = Object.freeze({
  customer: [],
  super_admin: ALL_PERMISSIONS,
  manager: GRANTABLE_PERMISSIONS,
  inventory_staff: ["products.read", "products.create", "products.update", "categories.manage", "inventory.read", "inventory.adjust"],
  order_staff: ["orders.read", "orders.update", "orders.cancel", "products.read"],
  support_staff: ["orders.read", "returns.read", "returns.update", "customers.read", "reviews.moderate", "products.read"],
});

export const ROLES = Object.freeze(Object.keys(ROLE_PERMISSIONS));
export const STAFF_ROLES = Object.freeze(ROLES.filter((r) => r !== "customer"));

export const isStaff = (user) => STAFF_ROLES.includes(user?.role);

/** Role permissions plus individually granted extras. A customer never has any. */
export function permissionsFor(user) {
  if (!isStaff(user)) return [];
  const extras = (user.permissions || []).filter((p) => GRANTABLE_PERMISSIONS.includes(p));
  return [...new Set([...ROLE_PERMISSIONS[user.role], ...extras])];
}

export const can = (user, permission) => permissionsFor(user).includes(permission);
