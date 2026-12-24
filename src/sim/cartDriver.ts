/**
 * The one place that joins a man, his cart and his horse (U-068): he is put where the cart's row says (cartKinds.ts), built and
 * dressed as his own row says (people/carters.ts), and the horse's reins are led to wherever his fists are (harnessedHorse.ts).
 */
import type { BuiltCart } from './cartBodies';
import { CART_JOINT } from './cartKinds';
import type { HarnessedHorse } from './harnessedHorse';
import type { V3 } from './people/limbs';
import type { StreetPeople, StreetPerson } from './people/streetPerson';

export interface CartDriver {
  person: StreetPerson;
  /** One step of the simulation: ground covered, speed over it, and where something worth a look is (people/motion.ts). */
  drive: (now: { dt: number; elapsed: number; movedM: number; speedMps: number; lookYaw?: number }, watcherM: number) => void;
  /** His horse has taken fright or his cart was struck: for so many seconds he holds it in. */
  alarm: (sec: number) => void;
  /** The cart has been put somewhere else (a new race, a restored scene): he starts afresh. */
  reset: () => void;
}

export function putDriverOn(cart: BuiltCart, horse: HarnessedHorse, people: StreetPeople): CartDriver {
  const { person, reins } = people.carter(cart.id, cart.kind);
  const [x, y, z] = cart.kind.driver.at;
  person.group.position.set(x, y, z);
  cart.group.add(person.group);
  let alarmedS = 0;
  // His frame, the cart's and the horse's stand parallel, so a fist's place in one is its place in the other, moved.
  const atHorse = ([a, b, c]: V3): V3 => [a + x, b + y, c + z - CART_JOINT.horseZ];
  const leadReins = () => horse.setReins(atHorse(reins.reinEnds[1]), atHorse(reins.reinEnds[0]));
  leadReins();
  return {
    person,
    drive: (now, watcherM) => {
      alarmedS = Math.max(0, alarmedS - now.dt);
      person.act({ action: 'drive', ...now, alarmed: alarmedS > 0 }, watcherM);
      leadReins();
    },
    alarm: (sec) => {
      alarmedS = Math.max(alarmedS, sec);
    },
    reset: () => {
      alarmedS = 0;
      reins.reset();
    },
  };
}
