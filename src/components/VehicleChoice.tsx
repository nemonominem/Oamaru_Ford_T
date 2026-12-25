import React from 'react';
import { VEHICLE_SEATS } from '../sim/carSeats';
import { VEHICLE_SPECS, type VehicleId } from '../sim/vehicles/vehicleSpecs';
import { PictureChoice } from './PictureChoice';

interface VehicleChoiceProps {
  vehicle: VehicleId;
  onChange: (vehicle: VehicleId) => void;
}

/** "What do you drive?" on the start card: one card for every vehicle (src/sim/vehicles/vehicleSpecs.ts). */
export const VehicleChoice: React.FC<VehicleChoiceProps> = ({ vehicle, onChange }) => (
  <PictureChoice
    name="vehicle"
    legend="What do you drive? The lesson and the Race are always in the Ford."
    options={(Object.keys(VEHICLE_SPECS) as VehicleId[]).map((id) => ({
      id,
      title: VEHICLE_SPECS[id].name,
      note: `You and ${VEHICLE_SEATS[id].length} more`,
      picture: `vehicles/${id}.jpg`,
    }))}
    chosen={vehicle}
    onChange={onChange}
  />
);
