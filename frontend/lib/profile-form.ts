// Converts between a profile and the text and toggles in its form.

import { ALLERGENS } from "./format";
import type { Diet, Profile, ProfileIn } from "./types";

export interface ProfileForm {
  address: string;
  city: string;
  diet: Diet;
  allergens: string[];
  otherAllergens: string;
  budget: string;
  location: { lat: number; lng: number } | null;
}

export const emptyProfileForm: ProfileForm = {
  address: "",
  city: "",
  diet: "veg",
  allergens: [],
  otherAllergens: "",
  budget: "",
  location: null,
};

export function toForm(profile: Profile): ProfileForm {
  const isKnown = (name: string) => name in ALLERGENS;
  return {
    address: profile.address,
    city: profile.city,
    diet: profile.diet,
    allergens: profile.allergens.filter(isKnown),
    otherAllergens: profile.allergens
      .filter((name) => !isKnown(name))
      .map((name) => name.replaceAll("_", " "))
      .join(", "),
    budget: profile.default_budget?.toString() ?? "",
    location: { lat: profile.lat, lng: profile.lng },
  };
}

export function toProfile(form: ProfileForm): ProfileIn {
  const others = form.otherAllergens
    .split(",")
    .map((name) => name.trim())
    .filter(Boolean);
  return {
    address: form.address.trim(),
    city: form.city,
    diet: form.diet,
    allergens: [...form.allergens, ...others],
    default_budget: form.budget ? Number(form.budget) : null,
    lat: form.location?.lat ?? null,
    lng: form.location?.lng ?? null,
  };
}
