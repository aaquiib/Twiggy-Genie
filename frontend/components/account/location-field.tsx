"use client";

import { useState } from "react";
import { Icon } from "@/components/icon";
import type { ProfileForm } from "@/lib/profile-form";

interface Props {
  city: string;
  location: ProfileForm["location"];
  onChange: (location: ProfileForm["location"]) => void;
}

/** Optional map point. Without one, delivery times are measured from the city centre. */
export function LocationField({ city, location, onChange }: Props) {
  const [finding, setFinding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function find() {
    setFinding(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setFinding(false);
        onChange({ lat: coords.latitude, lng: coords.longitude });
      },
      () => {
        setFinding(false);
        setError("Your browser did not share a location. You can continue without it.");
      },
      { timeout: 10000 },
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={find}
          disabled={finding || !city}
          className="btn btn-quiet bg-white"
        >
          <Icon name="pin" />
          {finding ? "Finding you…" : "Use my location"}
        </button>
        {location && (
          <button type="button" onClick={() => onChange(null)} className="btn underline">
            Use city centre
          </button>
        )}
      </div>
      <p aria-live="polite" className="text-sm text-ink-soft">
        {error ??
          (location
            ? "Delivery times are measured from your saved map point."
            : `Optional. Delivery times are measured from the centre of ${city || "your city"}.`)}
      </p>
    </div>
  );
}
