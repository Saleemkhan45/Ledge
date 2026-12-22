import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import { signedIn, signedOut } from "../store.js";

export const API_ORIGIN = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
export const mediaUrl = (url) => (url?.startsWith("/media/") ? API_ORIGIN + url : url);

const baseQuery = fetchBaseQuery({
  baseUrl: `${API_ORIGIN}/api/v1`,
  credentials: "include",
  prepareHeaders: (headers, { getState }) => {
    headers.set("X-Client", "admin");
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

/**
 * Admin screens overlap heavily: an order changes stock, payments, reports and alerts.
 * So there is one read and one write, and every write refreshes whatever is on screen.
 */
export const api = createApi({
  baseQuery: queryWithRefresh,
  tagTypes: ["Data"],
  refetchOnMountOrArgChange: true,
  endpoints: (build) => ({
    read: build.query({ query: ({ url, ...params }) => ({ url, params }), providesTags: ["Data"] }),
    write: build.mutation({
      query: ({ url, method = "POST", body }) => ({ url, method, body }),
      invalidatesTags: (result) => (result ? ["Data"] : []),
    }),
    auth: build.mutation({ query: ({ url, body }) => ({ url: `/auth${url}`, method: "POST", body }) }),
    text: build.mutation({ query: ({ url, ...params }) => ({ url, params, responseHandler: "text" }) }),
  }),
});

export const { useReadQuery, useWriteMutation, useAuthMutation, useTextMutation } = api;

export const errorMessage = (error) => error?.data?.message || "The server didn't answer. Check your connection and try again.";
export const fieldErrors = (error) => Object.fromEntries((error?.data?.details || []).filter((d) => d.field).map((d) => [d.field, d.message]));
