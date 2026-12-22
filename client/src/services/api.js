import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import { signedIn, signedOut } from "../store/authSlice.js";

export const API_ORIGIN = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
export const mediaUrl = (url) => (url?.startsWith("/media/") ? API_ORIGIN + url : url);

const baseQuery = fetchBaseQuery({
  baseUrl: `${API_ORIGIN}/api/v1`,
  credentials: "include", // sends the HttpOnly refresh cookie, which this code can't read
  prepareHeaders: (headers, { getState }) => {
    headers.set("X-Client", "storefront");
    const { token } = getState().auth;
    if (token) headers.set("Authorization", `Bearer ${token}`);
    return headers;
  },
});

// Requests that fail together share one refresh, because each refresh token works once.
let refreshing = null;
export function refreshSession(api, extra) {
  refreshing ??= Promise.resolve(baseQuery({ url: "/auth/refresh", method: "POST" }, api, extra))
    .then((result) => {
      if (result.data) api.dispatch(signedIn(result.data));
      else if (result.error?.status === 401) api.dispatch(signedOut());
      return Boolean(result.data);
    })
    .finally(() => (refreshing = null));
  return refreshing;
}

async function queryWithRefresh(args, api, extra) {
  const result = await baseQuery(args, api, extra);
  const expired = result.error?.status === 401 && result.error.data?.code === "UNAUTHENTICATED";
  if (!expired || !(await refreshSession(api, extra))) return result;
  return baseQuery(args, api, extra);
}

const post = (url) => ({ query: (body) => ({ url, method: "POST", body }) });

export const api = createApi({
  baseQuery: queryWithRefresh,
  tagTypes: ["Order", "Orders", "Wishlist", "Product", "Notifications", "Returns"],
  refetchOnMountOrArgChange: 60, // prices and stock are never shown more than a minute out of date after a page change
  endpoints: (build) => ({
    settings: build.query({ query: () => "/settings", transformResponse: (r) => r.settings, keepUnusedDataFor: 3600 }),
    categories: build.query({ query: () => "/categories", transformResponse: (r) => r.categories, keepUnusedDataFor: 600 }),
    products: build.query({ query: (params) => ({ url: "/products", params }) }),
    product: build.query({ query: (slug) => `/products/${slug}`, providesTags: ["Product"] }),
    quote: build.query({ query: (body) => ({ url: "/cart/quote", method: "POST", body }), transformResponse: (r) => r.quote, keepUnusedDataFor: 0 }),

    register: build.mutation(post("/auth/register")),
    login: build.mutation(post("/auth/login")),
    logout: build.mutation({ query: () => ({ url: "/auth/logout", method: "POST" }) }),
    verifyEmail: build.mutation(post("/auth/verify-email")),
    verifyCode: build.mutation(post("/auth/verify-code")),
    resendVerification: build.mutation(post("/auth/resend-verification")),
    forgotPassword: build.mutation(post("/auth/forgot-password")),
    resetPassword: build.mutation(post("/auth/reset-password")),

    createOrder: build.mutation({ ...post("/orders"), invalidatesTags: ["Orders"] }),
    trackOrder: build.mutation(post("/orders/track")),
    orders: build.query({ query: (page) => ({ url: "/orders", params: { page } }), providesTags: ["Orders"] }),
    order: build.query({ query: (id) => `/orders/${id}`, providesTags: ["Order"] }),
    cancelOrder: build.mutation({ query: (id) => ({ url: `/orders/${id}/cancel`, method: "POST" }), invalidatesTags: ["Order", "Orders"] }),
    payOrder: build.mutation(post("/payments/create")),
    returns: build.query({ query: () => "/returns", transformResponse: (r) => r.returns, providesTags: ["Returns"] }),
    requestReturn: build.mutation({ ...post("/returns"), invalidatesTags: ["Order", "Returns"] }),
    review: build.mutation({ query: ({ id, ...body }) => ({ url: `/products/${id}/reviews`, method: "POST", body }), invalidatesTags: ["Product"] }),

    updateProfile: build.mutation({ query: (body) => ({ url: "/account/profile", method: "PATCH", body }) }),
    changePassword: build.mutation(post("/account/password")),
    deleteAccount: build.mutation(post("/account/delete")),
    requestEmailChange: build.mutation(post("/account/email")),
    confirmEmailChange: build.mutation(post("/account/email/confirm")),
    signOutEverywhere: build.mutation(post("/account/sign-out-everywhere")),
    exportData: build.mutation({ query: () => "/account/export" }),
    saveAddress: build.mutation({
      query: ({ id, ...body }) => ({ url: `/account/addresses${id ? `/${id}` : ""}`, method: id ? "PUT" : "POST", body }),
    }),
    removeAddress: build.mutation({ query: (id) => ({ url: `/account/addresses/${id}`, method: "DELETE" }) }),
    wishlist: build.query({ query: () => "/account/wishlist", transformResponse: (r) => r.products, providesTags: ["Wishlist"] }),
    toggleWishlist: build.mutation({
      query: ({ id, saved }) => ({ url: `/account/wishlist/${id}`, method: saved ? "DELETE" : "PUT" }),
      invalidatesTags: ["Wishlist"],
    }),
    notifications: build.query({ query: () => "/notifications", providesTags: ["Notifications"] }),
    readNotifications: build.mutation({ query: () => ({ url: "/notifications/read", method: "POST" }), invalidatesTags: ["Notifications"] }),
    contact: build.mutation(post("/contact")),
    subscribe: build.mutation(post("/newsletter")),
    confirmNewsletter: build.mutation(post("/newsletter/confirm")),
    unsubscribe: build.mutation(post("/newsletter/unsubscribe")),
    stockAlert: build.mutation({ query: ({ id, email }) => ({ url: `/products/${id}/stock-alert`, method: "POST", body: { email } }) }),
  }),
});

export const {
  useSettingsQuery, useCategoriesQuery, useProductsQuery, useProductQuery, useQuoteQuery,
  useRegisterMutation, useLoginMutation, useLogoutMutation, useVerifyEmailMutation, useVerifyCodeMutation, useResendVerificationMutation,
  useForgotPasswordMutation, useResetPasswordMutation,
  useCreateOrderMutation, useTrackOrderMutation, useOrdersQuery, useOrderQuery, useCancelOrderMutation, usePayOrderMutation,
  useReturnsQuery, useRequestReturnMutation, useReviewMutation,
  useUpdateProfileMutation, useChangePasswordMutation, useDeleteAccountMutation, useExportDataMutation,
  useRequestEmailChangeMutation, useConfirmEmailChangeMutation, useSignOutEverywhereMutation,
  useSaveAddressMutation, useRemoveAddressMutation, useWishlistQuery, useToggleWishlistMutation,
  useNotificationsQuery, useReadNotificationsMutation, useContactMutation, useStockAlertMutation, useLazyProductsQuery,
  useSubscribeMutation, useConfirmNewsletterMutation, useUnsubscribeMutation,
} = api;

export const errorMessage = (error) =>
  error?.data?.message || "We couldn't reach the store. Check your connection and try again.";
/** { fieldName: message } for the form that caused the error */
export const fieldErrors = (error) => Object.fromEntries((error?.data?.details || []).filter((d) => d.field).map((d) => [d.field, d.message]));
