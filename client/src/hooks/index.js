import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { useDispatch, useSelector } from "react-redux";
import { useLocation, useNavigate } from "react-router-dom";
import { errorMessage, fieldErrors, useLogoutMutation, useProductsQuery, useSettingsQuery, useToggleWishlistMutation } from "../services/api.js";
import { signedOut, userPatched } from "../store/authSlice.js";

export const useUser = () => useSelector((state) => state.auth.user);
export const useStoreName = () => useSettingsQuery().data?.storeName || "Ledge";

export function useTitle(title) {
  const storeName = useStoreName();
  useEffect(() => {
    document.title = title ? `${title} - ${storeName}` : storeName;
  }, [title, storeName]);
}

/** Formats integer minor units in the store's currency. Shows nothing until the currency is known. */
export function useMoney() {
  const { currency = "", currencyDigits: digits = 2 } = useSettingsQuery().data || {};
  return useMemo(() => {
    const unit = 10 ** digits;
    const options = { style: "currency", currency, currencyDisplay: "narrowSymbol" };
    const usual = currency ? Math.min(digits, new Intl.NumberFormat(undefined, options).resolvedOptions().maximumFractionDigits) : 0;
    const money = (minor) => {
      if (!currency) return "";
      const shown = minor % unit ? digits : usual;
      return new Intl.NumberFormat(undefined, { ...options, minimumFractionDigits: shown, maximumFractionDigits: shown }).format(minor / unit);
    };
    money.unit = unit;
    money.currency = currency;
    return money;
  }, [currency, digits]);
}

/** Today's data of these products, in this order. Anything no longer sold is left out. */
export function useProductsById(ids) {
  const key = [...ids].sort().join(","); // the same set in another order is one request
  const { data } = useProductsQuery({ ids: key }, { skip: !key });
  if (!key || !data) return [];
  return ids.map((id) => data.products.find((p) => p._id === id)).filter(Boolean);
}

export function useForm(initial) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const set = useCallback((name, value) => {
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((e) => (e[name] ? { ...e, [name]: undefined } : e));
  }, []);
  /** Props for a Field with this name */
  const field = (name) => ({ name, value: values[name] ?? "", error: errors[name], onChange: (e) => set(name, e.target.value) });
  /** Shows these errors next to their fields and goes to the first one. */
  const showErrors = (found) => {
    setErrors(found);
    requestAnimationFrame(() => document.querySelector('[aria-invalid="true"]')?.focus());
  };
  /** Shows server errors next to their fields. Anything without a visible field becomes a message. */
  const fail = (error, prefix = "") => {
    const found = Object.fromEntries(Object.entries(fieldErrors(error)).map(([k, v]) => [k.startsWith(prefix) ? k.slice(prefix.length) : k, v]));
    const known = Object.keys(found).filter((k) => k in values);
    if (known.length) showErrors(found);
    else toast.error(errorMessage(error));
  };
  return { values, set, setValues, errors, setErrors, showErrors, field, fail };
}

/** Ends the session on this device and goes to the home page. */
export function useSignOut() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [logout] = useLogoutMutation();
  return async () => {
    try {
      await logout().unwrap();
      navigate("/");
      dispatch(signedOut());
      toast.success("You're signed out.");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };
}

export function useWishlist(productId) {
  const user = useUser();
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const [toggle, { isLoading }] = useToggleWishlistMutation();
  const saved = Boolean(user?.wishlist?.includes(productId));
  const onToggle = async () => {
    if (!user) {
      toast("Sign in to save items to your wishlist.");
      navigate("/login", { state: { from: location } });
      return;
    }
    try {
      const { wishlist } = await toggle({ id: productId, saved }).unwrap();
      dispatch(userPatched({ wishlist }));
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };
  return { saved, isLoading, onToggle };
}
