import { STREET_NAMES, occupantOf } from './harbourStreet';
import { variedLine } from './linePools';
import { TrialMode } from './types';

export type BadDrivingReason =
  | 'impact'
  | 'speeding'
  | 'skid'
  | 'offroad'
  | 'hornSpam'
  | 'livestock'
  | 'piperHit'
  | 'speedTrap'
  | 'kiwiGrudge'
  | 'kiwiGrudgeRemembered'
  | 'grudgeShout'
  | 'kiwiCleared'
  | 'beerBarrel';

export interface StreetDialogueEvent {
  id: number;
  speaker: string;
  location: string;
  text: string;
  isScolding: boolean;
  isPassengerLine?: boolean;
}

interface LineEntry {
  role: string;
  text: string;
}

const CASUAL_DISCUSSIONS: LineEntry[] = [
  {
    role: 'Gentleman',
    text: 'Did you see the price of Otago wool at the Loan & Mercantile?',
  },
  {
    role: 'Lady',
    text: 'My word, Mr. Ford’s touring car runs far quieter than the traction engine!',
  },
  {
    role: 'Dockworker',
    text: 'The coastal steamer’s unloading fresh timber out on Sumpter Wharf right now.',
  },
  {
    role: 'Newsboy',
    text: 'Oamaru Mail! Read all about the 1914 Victorian Circuit Trial!',
  },
  {
    role: 'Lady',
    text: 'One ought to take a motoring spin up past the Opera House and Courthouse sometime.',
  },
  {
    role: 'Gentleman',
    text: 'Mind those bluestone cobbles down by the Harbour Board corner.',
  },
  {
    role: 'Constable',
    text: 'Easy there, driver. Keep a sensible pace past folks on foot, if you please.',
  },
  {
    role: 'Dockworker',
    text: `The ${occupantOf('national-mortgage-store')} have forty wagonloads of wheat waiting in ${STREET_NAMES.harbour}.`,
  },
  {
    role: 'Lady',
    text: 'The Whitestone carving on the Bank of New South Wales portico is a credit to the town.',
  },
  {
    role: 'Gentleman',
    text: 'See if she climbs Cape Wanbrow ridge in High gear, or if you need the Low pedal!',
  },
  {
    role: 'Gentleman',
    text: 'No public bars in Oamaru since 1906—half the lads just caught the south train from Humber Street!',
  },
  {
    role: 'Constable',
    text: 'Carry on, {sir}. Keeping an eye out for brown-paper carpetbags and contraband sly grog.',
  },
];

const RACE_SPECTATOR_CHEERS: LineEntry[] = [
  {
    role: 'Newsboy',
    text: 'Go on, Henry Ford! Give that burgundy roadster your exhaust smoke!',
  },
  {
    role: 'Gentleman',
    text: 'Capital cornering! Keep that planetary clutch pinned in High down the straight!',
  },
  {
    role: 'Lady',
    text: 'Splendid driving! Hold your line and watch for loose cargo ahead on the course!',
  },
  {
    role: 'Dockworker',
    text: 'That’s the spirit, driver—don’t let the horse or the wharf goose show you a clean pair of heels!',
  },
  {
    role: 'Constable',
    text: 'Clear course ahead on the circuit! Hold your line, competitor!',
  },
  {
    role: 'Gentleman',
    text: 'Well driven! That little motorcar sounds splendid at full song!',
  },
  {
    role: 'Lady',
    text: 'Bravo, driver! That brass radiator looks grand—give her a brisk run to the finish!',
  },
  {
    role: 'Dockworker',
    text: 'Hear that engine echo past us? I’d happily take a turn at that wheel myself.',
  },
  {
    role: 'Newsboy',
    text: 'Go on, driver! Save a grand burst of throttle for the finish line!',
  },
];

const RACE_CONSTABLE_LINES: LineEntry[] = [
  {
    role: 'Constable',
    text: 'Clear circuit for the Trial! Mind the spectators and the brewery dray ahead!',
  },
  {
    role: 'Constable',
    text: 'Course is marshalled right round the circuit—carry on safely at full racing pace!',
  },
  {
    role: 'Constable',
    text: 'My pocket-watch stays in my waistcoat for the Carnival—mind the crowd and course!',
  },
  {
    role: 'Constable',
    text: 'Streets are closed by Council order for the Motor Carnival—hold your line, {sir}!',
  },
  {
    role: 'Constable',
    text: 'No furious-driving summonses today, competitor—just mind the horses and kerbs!',
  },
  {
    role: 'Constable',
    text: 'Way is clear ahead for the Carnival, {sir}—keep a steady wheel and enjoy the run!',
  },
  {
    role: 'Constable',
    text: 'On you go, competitor! The course is clear for the Motor Carnival—mind the spectators and hold your line!',
  },
  {
    role: 'Constable',
    text: 'My notebook stays shut for the Trial, competitor—keep a steady wheel on the course!',
  },
  {
    role: 'Constable',
    text: 'Carry on smoothly, driver—the Trial has the road today, so keep both hands on the wheel!',
  },
];

const SCOLDING_LINES: Record<BadDrivingReason, LineEntry[]> = {
  impact: [
    {
      role: 'Constable',
      text: 'Halt there! Watch where you’re steering—a motorcar is not a battering ram!',
    },
    {
      role: 'Dockworker',
      text: 'Oi! Mind what you’re doing—that crash gave half the street a fright!',
    },
    {
      role: 'Gentleman',
      text: 'Good heavens, {man}! Keep both hands on the wheel before you wreck us all!',
    },
    {
      role: 'Constable',
      text: 'Steady on, motorist! The stonework is not built for bumping!',
    },
    {
      role: 'Dockworker',
      text: 'Watch your brass lamps, {sir}—the street won’t step out of your way!',
    },
    {
      role: 'Lady',
      text: 'Oh, my word! Steer clear before you knock someone off their feet!',
    },
    {
      role: 'Gentleman',
      text: 'Blasted nuisance! A motorcar is meant to steer, not shove through the street!',
    },
    {
      role: 'Constable',
      text: 'Easy there, {sir}! Mind the town property and keep a proper lookout!',
    },
  ],
  speeding: [
    {
      role: 'Constable',
      text: 'Slow down at once! That speed is sheer recklessness in Oamaru streets!',
    },
    {
      role: 'Lady',
      text: 'Oh mercy! Slow that motorcar down before you run someone over!',
    },
    {
      role: 'Gentleman',
      text: 'This is a public street, not a racetrack! Ease off that hand throttle!',
    },
    {
      role: 'Constable',
      text: 'Ease off, {sir}! That headlong pace is far too brisk for Oamaru streets!',
    },
    {
      role: 'Lady',
      text: 'Goodness me, driver—pedestrians cannot leap out of your way like sparrows!',
    },
    {
      role: 'Dockworker',
      text: 'Whoa up there, {sir}! You’re tearing through the town like a southerly gale!',
    },
    {
      role: 'Gentleman',
      text: 'Have a care, {sir}! The town is not a cinder track for your amusement!',
    },
    {
      role: 'Constable',
      text: 'Check that pace at once, driver—the street is shared by everyone!',
    },
    {
      role: 'Constable',
      text: 'Steady down, {sir}! We need no fixed number—it is the Magistrate who decides whether that pace is furious!',
    },
    {
      role: 'Constable',
      text: 'Ease off that throttle, driver! Never mind a number—the Magistrate shall judge whether you were driving furiously in these circumstances!',
    },
  ],
  skid: [
    {
      role: 'Gentleman',
      text: 'Steady on! You’re skidding sideways and nearly spinning the motorcar right round!',
    },
    {
      role: 'Lady',
      text: 'Gracious! Control that rear axle—the whole tail is sliding about!',
    },
    {
      role: 'Newsboy',
      text: 'Whoa! Look at him fishtailing round the bend—someone fetch the constable!',
    },
    {
      role: 'Gentleman',
      text: 'Hold her straight, {sir}! Your back wheels have quite forgotten which way is forward!',
    },
    {
      role: 'Lady',
      text: 'Heavens above! A motorcar ought to advance nose-first, not sideways like a crab!',
    },
    {
      role: 'Newsboy',
      text: 'Ooh, look at that wobble! That motorcar’s tail is slewing sideways every which way!',
    },
    {
      role: 'Gentleman',
      text: 'Pray keep the rear wheels behind the front ones, {sir}—this is motoring, not skating!',
    },
    {
      role: 'Lady',
      text: 'Mercy me! That motorcar slid wide enough to sweep my parasol!',
    },
    {
      role: 'Newsboy',
      text: 'Cor! That motorcar slid so wide I nearly lost my stack of papers!',
    },
  ],
  offroad: [
    {
      role: 'Constable',
      text: 'Keep off the grass verge! Return to the formed road immediately!',
    },
    {
      role: 'Dockworker',
      text: 'Wrong way, driver! Keep those wheels back on the road!',
    },
    {
      role: 'Constable',
      text: 'This verge is not a carriageway, {sir}! Get those motor wheels back onto the road!',
    },
    {
      role: 'Dockworker',
      text: 'Steady on, driver! You’re churning up the turf like a stray plough!',
    },
    {
      role: 'Constable',
      text: 'Keep those rubber tyres on the carriageway, {sir}—the town turf is no track!',
    },
    {
      role: 'Dockworker',
      text: 'Steady on, driver! You’ll bog your back axle off the road!',
    },
    {
      role: 'Constable',
      text: 'Kindly return to the formed road, {sir}! Motorcars are not intended for cross-country excursions!',
    },
    {
      role: 'Dockworker',
      text: 'Steady on, driver! One soft patch and you’ll be hauling those tyres out with a rope!',
    },
    {
      role: 'Constable',
      text: 'Kindly steer back to the road, {sir}—my boots are not here to push you out of a bog!',
    },
  ],
  hornSpam: [
    {
      role: 'Gentleman',
      text: 'Stop blasting that confounded brass horn right in our ears!',
    },
    {
      role: 'Lady',
      text: 'We can hear you coming perfectly well—no need to deafen all of Oamaru!',
    },
    {
      role: 'Gentleman',
      text: 'Give that rubber bulb a rest, {sir}! Oamaru isn’t hard of hearing!',
    },
    {
      role: 'Lady',
      text: 'One squeeze is quite sufficient, driver—pray spare the rest of the street!',
    },
    {
      role: 'Gentleman',
      text: 'Desist with that infernal brass hooter, {sir}—we have ears of our own!',
    },
    {
      role: 'Lady',
      text: 'Mercy me, driver—this is a respectable street, not a foggy harbour!',
    },
    {
      role: 'Gentleman',
      text: 'A single toot warns the street, {sir}—a continuous recital is merely bad manners!',
    },
    {
      role: 'Lady',
      text: 'Good heavens, driver—that endless honking is setting my hatpins vibrating!',
    },
    {
      role: 'Gentleman',
      text: 'Pray spare the brass reed, {sir}—nobody here requires a fanfare to step aside!',
    },
  ],
  livestock: [
    {
      role: 'Dockworker',
      text: 'Steady on! You’ve got the whole Merino flock bolted and bleating right and left!',
    },
    {
      role: 'Constable',
      text: 'Ease up there, driver! You’re spooking the sheep and setting every collie in town barking!',
    },
    {
      role: 'Dockworker',
      text: 'Mind those ewes, driver! You’ve got half the flock scattering in all directions!',
    },
    {
      role: 'Constable',
      text: 'Slow down by the stock, {sir}! It’ll take three shepherds to gather those sheep!',
    },
    {
      role: 'Dockworker',
      text: 'Hold hard, driver! You’ve scattered those prize sheep clean off the track!',
    },
    {
      role: 'Constable',
      text: 'Have a care for the livestock, {sir}—the shepherd’s dog can barely keep pace with them!',
    },
    {
      role: 'Dockworker',
      text: 'Easy on the pedal, {sir}! You’ll have half the flock climbing into the back seat!',
    },
    {
      role: 'Constable',
      text: 'Steady on, driver! Those startled sheep are darting straight across your headlamps!',
    },
    {
      role: 'Dockworker',
      text: 'Ease off the throttle, {sir}—you’ve sent the whole flock leaping over one another!',
    },
  ],
  piperHit: [
    {
      role: 'Gentleman',
      text: 'God gracious! You got him!',
    },
    {
      role: 'Lady',
      text: 'Good heavens above! You’ve bowled over poor Angus and his bagpipes!',
    },
    {
      role: 'Constable',
      text: 'God gracious, {man}! You actually ran down the Scottish piper—fetch Dr. Hargreaves!',
    },
    {
      role: 'Dockworker',
      text: 'Blimey! You got him! Look at that tartan flying and those drones wheezing!',
    },
    {
      role: 'Gentleman',
      text: 'Good gracious! You’ve silenced the bagpipes at last—straight onto his back!',
    },
    {
      role: 'Lady',
      text: 'Oh dear me! The poor piper is flat in his tartan and the drones have expired!',
    },
    {
      role: 'Constable',
      text: 'Bless my soul! You’ve flattened the piper—the drones gave one last mournful wheeze!',
    },
    {
      role: 'Dockworker',
      text: 'Oi, steady on! Poor Angus is only winded, though his Highland pride is properly bruised!',
    },
    {
      role: 'Lady',
      text: 'Well really, driver! Poor Angus is quite unhurt, merely left without enough puff for a single note!',
    },
  ],
  speedTrap: [
    {
      role: 'Constable',
      text: 'Hold on there! My pocket-watch clocked you at a furious pace on Thames North!',
    },
    {
      role: 'Constable',
      text: 'Steady down, motorist! That is a measured stretch of Thames Street, and I had my watch on you!',
    },
    {
      role: 'Constable',
      text: 'You’re in my notebook for furious driving, {sir}—save the throttle for the open Otago Downs!',
    },
    {
      role: 'Constable',
      text: 'Stop right there! That measured distance had you driving well past a reasonable pace, {sir}!',
    },
    {
      role: 'Constable',
      text: 'My pocket-watch never fibs, {sir}—that pace down Thames North earns a summons by Tuesday!',
    },
    {
      role: 'Constable',
      text: 'Pull up, {sir}! My pocket-watch tells a very brisk story about this measured stretch!',
    },
    {
      role: 'Constable',
      text: 'One moment, driver—I should like a quiet word beside my notebook about that pace!',
    },
    {
      role: 'Constable',
      text: 'Whoa there, {sir}! My pocket-watch scarcely kept up over that measured stretch!',
    },
    {
      role: 'Constable',
      text: 'Halt, motorist! I timed you along this measured stretch, and my watch disapproves.',
    },
  ],
  kiwiGrudge: [
    {
      role: 'Dockworker',
      text: 'Oi! That motorcar tried to flatten the night kiwi! Half Oamaru’s after your tyres now!',
    },
    {
      role: 'Constable',
      text: 'Stop that black touring car! All of Oamaru remembers a rogue who chases our nocturnal kiwi!',
    },
    {
      role: 'Gentleman',
      text: 'Good grief, {man}—best pull up beside Constable Finch on Thames North before half of Thames Street is riding on your running boards!',
    },
    {
      role: 'Dockworker',
      text: 'Oi, lads! Remember that black touring car and driver—we’ll describe him to the constable!',
    },
    {
      role: 'Constable',
      text: 'Halt, {sir}! Chasing a protected nocturnal kiwi means every ratepayer in Oamaru will remember you!',
    },
    {
      role: 'Gentleman',
      text: 'Most unseemly, {sir}! Kindly report to the constable before the entire town takes up the hue and cry!',
    },
    {
      role: 'Dockworker',
      text: 'Hold hard, driver! Nobody chases our night kiwi and expects the town to forget!',
    },
    {
      role: 'Constable',
      text: 'Pull up at once, {sir}! Chasing a nocturnal kiwi is no light matter, and the town has a sharp memory for that motorcar!',
    },
    {
      role: 'Gentleman',
      text: 'Shameful conduct, {sir}! Oamaru will not soon forget what those headlamps were chasing!',
    },
  ],
  kiwiGrudgeRemembered: [
    {
      role: 'Dockworker',
      text: 'Hold on—I recognise that Model T! You’re the blighter who chased our night kiwi! After him, lads!',
    },
    {
      role: 'Gentleman',
      text: 'Oamaru has a long memory, motorist! We haven’t forgotten that kiwi—surrender to Constable Finch!',
    },
    {
      role: 'Constable',
      text: 'There’s the kiwi-chaser back on the street! Pull up beside Constable Finch on Thames North at once!',
    },
    {
      role: 'Gentleman',
      text: 'I know those brass lamps anywhere! You’re the motorist who startled our kiwi—report to Constable Finch!',
    },
    {
      role: 'Dockworker',
      text: 'Look sharp, lads—that’s the very Model T that harried our night kiwi! Fetch Constable Finch at once!',
    },
    {
      role: 'Constable',
      text: 'Aha—there is the motorist who startled our night kiwi! Pull up and answer to the constable at once!',
    },
    {
      role: 'Gentleman',
      text: 'Not so fast, {sir}! The town still remembers who it was that harried our nocturnal kiwi!',
    },
    {
      role: 'Dockworker',
      text: 'Aye, I know that engine note—you’re the driver who chased our nocturnal kiwi!',
    },
    {
      role: 'Constable',
      text: 'Back again, motorist? My memory for a kiwi-chaser is sharper than my notebook.',
    },
  ],
  grudgeShout: [
    {
      role: 'Dockworker',
      text: 'Oi! That’s the kiwi-chaser! Pull over and own up to Constable Finch, you menace!',
    },
    {
      role: 'Gentleman',
      text: 'Shame on you, {sir}! The whole street saw what you did to that poor kiwi!',
    },
    {
      role: 'Dockworker',
      text: 'Hey! There goes the kiwi-chaser! Stop and face Constable Finch, you blighter!',
    },
    {
      role: 'Gentleman',
      text: 'Disgraceful conduct, {sir}! Every dog and ratepayer in town remembers you and that car!',
    },
    {
      role: 'Dockworker',
      text: 'Oi! There goes the one who chased our kiwi! Fetch the constable at once!',
    },
    {
      role: 'Gentleman',
      text: 'Outrageous behaviour, {sir}! Everyone in town knows your motor and what you did!',
    },
    {
      role: 'Dockworker',
      text: 'Hey, stop that motorcar! Own up to the constable for chasing our poor night kiwi!',
    },
    {
      role: 'Gentleman',
      text: 'Scoundrel! Leave our nocturnal kiwi well alone!',
    },
    {
      role: 'Dockworker',
      text: 'Oi, kiwi-chaser! You can’t outrun a town’s memory!',
    },
  ],
  kiwiCleared: [
    {
      role: 'Constable',
      text: 'Right then—I’ve noted the matter in my notebook and it’s closed. Leave our nocturnal kiwis well alone in future, {sir}!',
    },
    {
      role: 'Constable',
      text: 'Very good—I have your description noted down and the fuss is settled. Keep your headlamps off our kiwis henceforth, {sir}!',
    },
    {
      role: 'Constable',
      text: 'That will do—I’ve entered the particulars in my book and cleared the complaint. Kindly spare our night birds next outing!',
    },
    {
      role: 'Constable',
      text: 'Notebook signed and account squared, motorist. See you steer wide of every nocturnal kiwi from tonight onwards!',
    },
    {
      role: 'Constable',
      text: 'Quite enough, {sir}—the complaint is entered as settled in my pocket-book. Keep well clear of our night kiwis hereafter!',
    },
    {
      role: 'Constable',
      text: 'Very well, driver—we shall call the slate clean in my notebook tonight. Give every nocturnal kiwi a wide berth henceforth!',
    },
    {
      role: 'Constable',
      text: 'All noted in my pocket-book, {sir}, and the fuss is done. Give every night kiwi plenty of room hereafter!',
    },
    {
      role: 'Constable',
      text: 'Very good, {sir}—I’ve closed that entry in my notebook. Pray give every kiwi wide clearance.',
    },
    {
      role: 'Constable',
      text: 'Case shut and ink dry in my notebook, motorist. Keep your wheels wide of our kiwis.',
    },
  ],
  beerBarrel: [
    {
      role: 'Dockworker',
      text: 'Mind Jock’s North Otago Brewery dray! An oak cask just shook loose off the tailboard!',
    },
    {
      role: 'Gentleman',
      text: 'Good heavens—an oak cask rolling across the road! Mind your front axle!',
    },
    {
      role: 'Dockworker',
      text: 'Look out ahead! Another export cask just bounced straight off the dray tailboard!',
    },
    {
      role: 'Gentleman',
      text: 'Good grief—a runaway oak hogshead in the carriageway! Steer clear of the hoops!',
    },
    {
      role: 'Dockworker',
      text: 'Hold hard! Another export barrel bound for the wharf just tumbled off that dray!',
    },
    {
      role: 'Gentleman',
      text: 'Mercy on us—an oak export cask adrift in the street! Keep clear of the staves!',
    },
    {
      role: 'Dockworker',
      text: 'Watch out ahead! An export cask just hopped clean off the brewery dray—mind your steering!',
    },
    {
      role: 'Gentleman',
      text: 'Mind that loose export cask, {sir}! Oamaru’s been dry for years, yet out-of-town freight still rolls right at your wheels!',
    },
    {
      role: 'Dockworker',
      text: 'Steady on, driver! Those export casks are bound clear out of dry Oamaru—mind they don’t tangle your tyres!',
    },
  ],
};

/** The pool's entry at `cursor`, never the one this pool gave last (linePools.ts). */
function varied(key: string, pool: readonly LineEntry[], cursor: number): LineEntry {
  const text = variedLine(key, (c) => pool[c % pool.length].text, cursor);
  return pool.find((entry) => entry.text === text) ?? pool[cursor % pool.length];
}

export function pickCasualStreetLine(cursor: number, trialMode: TrialMode = 'pre-race'): LineEntry {
  if (trialMode === 'race') {
    return varied('cheer', RACE_SPECTATOR_CHEERS, cursor);
  }
  return varied('casual', CASUAL_DISCUSSIONS, cursor);
}

/** C-026: the crossing keeper. 'hold' as a car comes up to his flag, 'ran' when it drives past him. */
const CROSSING_KEEPER_LINES: Record<'hold' | 'ran', readonly string[]> = {
  hold: [
    'Hold there, driver! Train coming through.',
    'Stand clear of the line, if you please. She won’t stop for a Ford.',
    'Whoa, whoa! Wait for the train, if you would be so good.',
    'That’ll do, motorist. Pull up till the last wagon’s over.',
    'Road’s closed for the railway. You’ll be on your way in a minute.',
    'Keep back, all of you! Engine on the line.',
    'Hold your horses, {sir}. And the ones under that bonnet.',
  ],
  ran: [
    'Oi! Are you blind, {man}? That’s a red flag!',
    'Come back here! There’s a train on that line!',
    'Get off the rails, you lunatic!',
    'That’s an engine and a train of wagons, and you want to race it?',
    'I’ll have your number for that, motorist!',
    'Off the crossing! Off it, I say!',
  ],
};

export function pickCrossingKeeperLine(kind: 'hold' | 'ran', cursor: number): string {
  const pool = CROSSING_KEEPER_LINES[kind];
  return variedLine(`keeper:${kind}`, (c) => pool[c % pool.length], cursor);
}

export function pickScoldingLine(
  reason: BadDrivingReason,
  cursor: number,
  trialMode: TrialMode = 'pre-race'
): LineEntry {
  if (trialMode === 'race' && (reason === 'speeding' || reason === 'speedTrap')) {
    return varied('raceConstable', RACE_CONSTABLE_LINES, cursor);
  }
  return varied(`scold:${reason}`, SCOLDING_LINES[reason], cursor);
}
