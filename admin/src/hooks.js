import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { useSelector } from "react-redux";
import { useSearchParams } from "react-router-dom";
import { errorMessage, fieldErrors, useReadQuery, useWriteMutation } from "./services/api.js";

export const useUser = () => useSelector((s) => s.auth.user);
/** Decides what to show. The server checks the same permission again on every request. */
export function useCan() {
  const permissions = useUser()?.permissions || [];
  return (permission) => permissions.includes(permission);
}

export const useStore = () => useReadQuery({ url: "/settings" }, { refetchOnMountOrArgChange: 300 }).data?.settings;

export function useTitle(title) {
  const name = useStore()?.storeName || "Store";
  useEffect(() => {
    document.title = `${title} - ${name} admin`;
  }, [title, name]);
}

export function useMoney() {
  const { currency = "USD", currencyDigits: digits = 2 } = useStore() || {}; // Shell loads the settings before any page
  return useMemo(() => {
    const unit = 10 ** digits;
    const options = { style: "currency", currency, currencyDisplay: "narrowSymbol" };
    const usual = Math.min(digits, new Intl.NumberFormat(undefined, options).resolvedOptions().maximumFractionDigits);
    const shown = (minor) => (minor % unit ? digits : usual);
    const money = (minor) => new Intl.NumberFormat(undefined, { ...options, minimumFractionDigits: shown(minor), maximumFractionDigits: shown(minor) }).format(minor / unit);
    money.currency = currency;
    money.compact = (minor) => new Intl.NumberFormat(undefined, { ...options, notation: "compact", minimumFractionDigits: 0, maximumFractionDigits: 1 }).format(minor / unit);
    /** For averages, where cents say nothing */
    money.round = (minor) => money(minor < 100 * unit ? minor : Math.round(minor / unit) * unit);
    /** 1999 -> "19.99" for an input */
    money.toText = (minor) => (minor === null || minor === undefined ? "" : (minor / unit).toFixed(shown(minor)));
    /** "19.99" -> 1999, "" -> null, anything else -> NaN */
    money.toMinor = (text) => {
      const value = String(text).trim();
      if (!value) return null;
      return new RegExp(`^\\d+(\\.\\d{1,${digits || 1}})?$`).test(value) ? Math.round(Number(value) * unit) : NaN;
    };
    return money;
  }, [currency, digits]);
}

export function useForm(initial) {
  const [values, setValues] = useState(initial);
  const [start, setStart] = useState(initial); // what is saved, to notice changes
  const [errors, setErrors] = useState({});
  const set = useCallback((name, value) => {
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((e) => (e[name] ? { ...e, [name]: undefined } : e));
  }, []);
  const field = (name) => ({ name, value: values[name] ?? "", error: errors[name], onChange: (e) => set(name, e.target.value) });
  const check = (name) => ({ name, checked: Boolean(values[name]), onChange: (e) => set(name, e.target.checked) });
  /** Shows each message by its field and moves to the first. Returns false when none of them has a place on the page. */
  const showErrors = (found) => {
    setErrors(found);
    return new Promise((resolve) => {
      requestAnimationFrame(() => {
        const first = document.querySelector('[aria-invalid="true"], [data-field-error]');
        first?.focus();
        first?.scrollIntoView({ block: "center" });
        resolve(Boolean(first));
      });
    });
  };
  const fail = async (error) => {
    const found = fieldErrors(error);
    // A message for a field that isn't shown would otherwise be lost, and the save would seem to do nothing.
    if (!Object.keys(found).some((k) => k in values) || !(await showErrors(found))) toast.error(errorMessage(error));
  };
  const dirty = JSON.stringify(values) !== JSON.stringify(start);
  const reset = () => {
    setValues(start);
    setErrors({});
  };
  const saved = (next) => setStart(next ?? values); // `next`: values just put in place with setValues
  return { values, set, setValues, errors, setErrors, showErrors, field, check, fail, dirty, reset, saved };
}

/** Runs a write, then reports the outcome. Returns the result, or null if it failed. */
export function useAction() {
  const [write, { isLoading }] = useWriteMutation();
  const run = async (request, success, onError) => {
    try {
      const result = await write(request).unwrap();
      if (success) toast.success(success);
      return result;
    } catch (error) {
      if (onError) onError(error);
      else toast.error(errorMessage(error));
      return null;
    }
  };
  return [run, isLoading];
}

/** Filters kept in the address bar, so a filtered list can be shared and survives going back. */
export function useFilters() {
  const [params, setParams] = useSearchParams();
  const values = Object.fromEntries([...params].filter(([, v]) => v));
  const set = (changes) => {
    const next = new URLSearchParams(params);
    if (!("page" in changes)) next.delete("page");
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };
  return [values, set];
}
