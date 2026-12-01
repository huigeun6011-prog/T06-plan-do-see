// A small ring that turns (always, also under prefers-reduced-motion: human's choice). Color comes from currentColor.
export function Spinner() {
  return (
    <svg className="pd-spin" viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="10" cy="10" r="7" strokeDasharray="30 14" />
    </svg>
  );
}
