import React from 'react';
import { DRIVERS, partnerOf, type DriverId } from '../sim/roster';
import { PictureChoice } from './PictureChoice';

interface DriverChoiceProps {
  driver: DriverId;
  onChange: (driver: DriverId) => void;
}

/** "Who is playing?" on the start card, true whatever is started next (on Arthur's tour the player and their partner first sit behind him): one card for every finished driver of the roster (src/sim/roster.ts). */
export const DriverChoice: React.FC<DriverChoiceProps> = ({ driver, onChange }) => (
  <PictureChoice
    name="driver"
    legend="Who is playing?"
    options={DRIVERS.map((row) => ({
      id: row.drives.id,
      title: row.name,
      note: row.drives.id === driver ? 'You' : row.id === partnerOf(driver) ? 'Rides with you' : 'In the street',
      picture: row.drives.portrait,
    }))}
    chosen={driver}
    onChange={onChange}
  />
);
