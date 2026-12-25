"use client";

import { Icon } from "@/components/icon";
import { ALLERGENS, CITIES, DIETS } from "@/lib/format";
import type { ProfileForm } from "@/lib/profile-form";
import { DietMark } from "./diet-mark";
import { LocationField } from "./location-field";

interface Props {
  form: ProfileForm;
  onChange: (form: ProfileForm) => void;
}

/** The delivery and food questions shared by sign-up and the profile page. */
export function ProfileFields({ form, onChange }: Props) {
  const change = (part: Partial<ProfileForm>) => onChange({ ...form, ...part });

  function toggleAllergen(name: string) {
    const allergens = form.allergens.includes(name)
      ? form.allergens.filter((other) => other !== name)
      : [...form.allergens, name];
    change({ allergens });
  }

  return (
    <>
      <section className="space-y-4">
        <h2 className="text-xl">Where should food arrive?</h2>
        <label className="block">
          <span className="font-semibold">Address</span>
          <textarea
            required
            minLength={3}
            maxLength={300}
            rows={2}
            autoComplete="street-address"
            value={form.address}
            onChange={(event) => change({ address: event.target.value })}
            className="field mt-1 block"
          />
        </label>
        <label className="block">
          <span className="font-semibold">City</span>
          <select
            required
            value={form.city}
            // A saved map point belongs to the old city, so drop it.
            onChange={(event) => change({ city: event.target.value, location: null })}
            className="field mt-1 block"
          >
            <option value="" disabled>
              Choose a city
            </option>
            {CITIES.map((city) => (
              <option key={city}>{city}</option>
            ))}
          </select>
        </label>
        <LocationField
          city={form.city}
          location={form.location}
          onChange={(location) => change({ location })}
        />
      </section>

      <fieldset>
        <legend className="mb-2 font-display text-xl font-bold">What do you eat?</legend>
        <div className="grid gap-2 sm:grid-cols-[repeat(auto-fit,minmax(max(11rem,40%),1fr))]">
          {DIETS.map(({ value, label, hint }) => (
            <label
              key={value}
              className="choice gap-3 py-2 has-checked:border-ink has-checked:bg-turmeric-soft has-checked:ring-1"
            >
              <input
                type="radio"
                name="diet"
                value={value}
                checked={form.diet === value}
                onChange={() => change({ diet: value })}
                className="sr-only"
              />
              <DietMark diet={value} />
              <span className="leading-tight">
                <span className="block font-semibold">{label}</span>
                <span className="text-sm text-ink-soft">{hint}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="space-y-3">
        <legend className="mb-2 font-display text-xl font-bold">Anything you are allergic to?</legend>
        <div className="flex flex-wrap gap-2">
          {Object.entries(ALLERGENS).map(([name, label]) => (
            <label
              key={name}
              className="choice min-h-11 gap-1.5 font-semibold has-checked:border-chilli has-checked:bg-chilli has-checked:text-white"
            >
              <input
                type="checkbox"
                checked={form.allergens.includes(name)}
                onChange={() => toggleAllergen(name)}
                className="sr-only"
              />
              {form.allergens.includes(name) && <Icon name="blocked" className="size-4" />}
              {label}
            </label>
          ))}
        </div>
        <label className="block">
          <span className="font-semibold">Other allergies</span>
          <input
            type="text"
            maxLength={300}
            value={form.otherAllergens}
            onChange={(event) => change({ otherAllergens: event.target.value })}
            aria-describedby="other-allergies-hint"
            className="field mt-1 block"
          />
        </label>
        <p id="other-allergies-hint" className="text-sm text-ink-soft">
          Separate them with commas. Menus do not label fish or anything typed here, so Genie can
          only check dish names for those.
        </p>
      </fieldset>

      <label className="block">
        <span className="font-display text-xl font-bold">Usual budget per order</span>
        <span className="mt-2 flex items-center gap-2">
          <span aria-hidden="true" className="text-lg font-semibold">
            ₹
          </span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={100000}
            step={1}
            value={form.budget}
            onChange={(event) => change({ budget: event.target.value })}
            aria-describedby="budget-hint"
            className="field max-w-40"
          />
        </span>
        <span id="budget-hint" className="mt-1 block text-sm text-ink-soft">
          Optional. Genie asks you a second time before going over it.
        </span>
      </label>
    </>
  );
}
