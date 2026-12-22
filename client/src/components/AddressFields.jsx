import { Field } from "./ui.jsx";

export const emptyAddress = { fullName: "", phone: "", address: "", city: "", postalCode: "", country: "" };

export function AddressFields({ form }) {
  return (
    <div className="grid max-w-xl gap-x-4 gap-y-5 sm:grid-cols-2">
      <Field label="Full name" autoComplete="name" className="sm:col-span-2" {...form.field("fullName")} />
      <Field label="Phone number" type="tel" autoComplete="tel" hint="Only for the courier." className="sm:col-span-2" {...form.field("phone")} />
      <Field label="Street address" autoComplete="street-address" className="sm:col-span-2" {...form.field("address")} />
      <Field label="City" autoComplete="address-level2" {...form.field("city")} />
      <Field label="Postal code" optional autoComplete="postal-code" {...form.field("postalCode")} />
      <Field label="Country" autoComplete="country-name" className="sm:col-span-2" {...form.field("country")} />
    </div>
  );
}
