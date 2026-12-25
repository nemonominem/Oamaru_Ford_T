import React from 'react';
import { DRIVERS, type DriverId } from '../sim/roster';

interface DriverChoiceProps {
  driver: DriverId;
  onChange: (driver: DriverId) => void;
}

const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';

/** "Who is playing?" on the start card, true whatever is started next (on Arthur's tour the player first sits beside him): one card for every finished driver of the roster (src/sim/roster.ts). */
export const DriverChoice: React.FC<DriverChoiceProps> = ({ driver, onChange }) => {
  if (DRIVERS.length < 2) return null; // nothing to choose
  return (
    <fieldset data-testid="driver-choice" className="min-w-0">
      <legend className="mb-2 text-sm font-semibold text-[#F6F1E7]">Who is playing?</legend>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-3">
        {DRIVERS.map((row) => {
          const chosen = row.drives.id === driver;
          return (
            <label
              key={row.id}
              data-testid={`driver-${row.drives.id}`}
              className={`flex min-h-[64px] cursor-pointer items-center gap-3 rounded-xl border p-2 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#E8C073] ${
                chosen ? 'border-[#D4A656] bg-[#D4A656]/18' : 'border-white/15 bg-white/7 hover:bg-white/14'
              }`}
            >
              <input
                type="radio"
                name="driver"
                value={row.drives.id}
                checked={chosen}
                onChange={() => onChange(row.drives.id)}
                className="sr-only"
              />
              <img
                src={`${base}${row.drives.portrait}`}
                alt=""
                width={56}
                height={56}
                className="h-14 w-14 shrink-0 rounded-lg object-cover"
              />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-[#F6F1E7]">{row.name}</span>
                <span className="block text-xs leading-snug text-[#CFC5B4]">{chosen ? 'You' : 'Waiting in the street'}</span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
};
