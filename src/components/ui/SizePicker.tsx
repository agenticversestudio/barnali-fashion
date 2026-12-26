"use client";

const COMMON = ["XS", "S", "M", "L", "XL", "XXL", "3XL"];

/** Size the customer usually wears: tap a common size, or type anything else (e.g. "Blouse 36"). */
export function SizePicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <div className="flex flex-wrap gap-1.5 mb-2" role="group" aria-label="Customer size">
        {COMMON.map((s) => {
          const on = value.trim().toUpperCase() === s;
          return (
            <button
              key={s}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? "" : s)}
              className={`min-h-9 min-w-11 px-3 rounded-lg border text-sm font-bold transition-colors ${
                on ? "bg-plum text-white border-plum" : "bg-ivory text-ink border-line hover:border-plum"
              }`}
            >
              {s}
            </button>
          );
        })}
      </div>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={30}
        placeholder="Or type the size, e.g. Blouse 36"
        className="w-full p-2.5 bg-ivory border border-line rounded-xl font-medium text-ink focus:outline-none focus:ring-2 focus:ring-plum/30 focus:border-plum"
      />
    </div>
  );
}
