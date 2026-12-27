import React from 'react';
import { briefOf } from '../help/whosWho';
import { DRIVERS, type DriverId } from '../sim/roster';
import { PictureChoice } from './PictureChoice';

interface DriverChoiceProps {
  driver: DriverId;
  onChange: (driver: DriverId) => void;
}

/** "Who is playing?" on the start card: one card for every finished driver of the roster (src/sim/roster.ts), with the words that introduce them in the Who's Who. Who they are, never where they will be: that changes with the choice. */
export const DriverChoice: React.FC<DriverChoiceProps> = ({ driver, onChange }) => (
  <PictureChoice
    name="driver"
    legend="Who is playing?"
    options={DRIVERS.map((row) => ({
      id: row.drives.id,
      title: row.name,
      note: briefOf(row.id),
      picture: row.drives.portrait,
    }))}
    chosen={driver}
    onChange={onChange}
  />
);
