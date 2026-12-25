import React from 'react';

export interface PictureOption<Id extends string> {
  id: Id;
  title: string;
  note: string;
  /** Under public/. */
  picture: string;
}

interface PictureChoiceProps<Id extends string> {
  /** Names the radio group and its test ids. */
  name: string;
  legend: string;
  options: readonly PictureOption<Id>[];
  chosen: Id;
  onChange: (id: Id) => void;
}

const base = (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';

/** One question of the start card, answered by picking a card with a picture. Nothing is shown while there is nothing to choose. */
export function PictureChoice<Id extends string>({ name, legend, options, chosen, onChange }: PictureChoiceProps<Id>): React.ReactElement | null {
  if (options.length < 2) return null;
  return (
    <fieldset data-testid={`${name}-choice`} className="min-w-0">
      <legend className="mb-2 text-sm font-semibold text-[#F6F1E7]">{legend}</legend>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(8.5rem,1fr))] gap-3">
        {options.map((o) => (
          <label
            key={o.id}
            data-testid={`${name}-${o.id}`}
            className={`flex min-h-[64px] cursor-pointer items-center gap-3 rounded-xl border p-2 transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#E8C073] ${
              o.id === chosen ? 'border-[#D4A656] bg-[#D4A656]/18' : 'border-white/15 bg-white/7 hover:bg-white/14'
            }`}
          >
            <input type="radio" name={name} value={o.id} checked={o.id === chosen} onChange={() => onChange(o.id)} className="sr-only" />
            <img src={`${base}${o.picture}`} alt="" width={56} height={56} className="h-14 w-14 shrink-0 rounded-lg object-cover" />
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-[#F6F1E7]">{o.title}</span>
              <span className="block text-xs leading-snug text-[#CFC5B4]">{o.note}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
