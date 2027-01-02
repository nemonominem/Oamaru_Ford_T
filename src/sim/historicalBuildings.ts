import { storePlace } from './harbourStreet';
import { worldX, worldZ } from './streetFrame';
import { TROOPERS_MEMORIAL } from './troopersMemorial';
import { FLOUR_MILL } from './terrain';
import { THAMES_CENTRE_X, behindKerb } from './thamesStreet';
import { TOWN_BUILDINGS } from './townBuildings';
import { KEEPER_HUT } from './railway';
import { HistoricalBuilding } from './types';

/** Where a building of the town stands. */
const placeOf = (title: string): { x: number; z: number } => {
  const { x, z } = TOWN_BUILDINGS.find((b) => b.title === title)!;
  return { x, z };
};

/** Where one reads the plaque of a building of Thames Street: before the middle of its front, in the middle of the street. */
const before = (title: string) => ({ approachX: THAMES_CENTRE_X, approachZ: Math.round(placeOf(title).z), approachYaw: 0 });

export const OAMARU_HISTORICAL_BUILDINGS: HistoricalBuilding[] = [
  {
    id: 'criterion-hotel',
    name: 'Criterion Hotel',
    yearBuilt: '1877',
    architect: 'Forrester & Lemon',
    style: 'Victorian Italianate Commercial',
    streetLocation: 'Tyne Street, corner of the wharf road',
    uniqueFeatures: [
      'Two-storey cast-iron lacework verandah and upper balcony wrapping the street corner',
      'Splayed corner entrance beneath bracketed limestone eaves',
      'Rusticated Oamaru stone ground floor with arched sash upper windows and keystones',
    ],
    description:
      'Constructed at the height of Oamaru’s grain and wool boom, the Criterion stands where the wharf road crosses Tyne Street; under Oamaru’s 1906–1960 no-licence era it traded as a temperance hotel.',
    x: -48,
    z: 23,
    approachX: -48,
    approachZ: 0,
    approachYaw: Math.PI / 2,
  },
  {
    id: 'loan-mercantile',
    name: "N.Z. Loan & Mercantile Agency",
    yearBuilt: '1882',
    architect: "Not known",
    style: 'Victorian Grain and Wool Store',
    streetLocation: 'Harbour Street, sea side, south end',
    uniqueFeatures: [
      "Three storeys of Oamaru stone, the tallest front of the street",
      "Two stores joined, together about 47 m of front",
      "Roof lights over the grain floors on the plan of 1911",
    ],
    description:
      "The largest store in the street on the plan of 1911, and the Loan and Mercantile Agency’s from the start.",
    ...storePlace('loan-mercantile-2'),
  },
  {
    id: 'national-mortgage',
    name: "National Mortgage & Agency Store",
    yearBuilt: '1878 (Sumpter’s store)',
    architect: "Not known",
    style: 'Victorian Grain Store',
    streetLocation: 'Harbour Street, corner of the wharf road',
    uniqueFeatures: [
      "Two storeys with pilasters and carved capitals under a heavy cornice",
      "Seen in its first years on a photograph of about 1882",
      "The Garrison Band had its room on the upper floor in 1911",
    ],
    description:
      "Sumpter’s store of 1878. On the street plan of March 1911 the National Mortgage and Agency Company has the store and the Garrison Band practises above it.",
    ...storePlace('national-mortgage-store'),
  },
  {
    id: 'harbour-board',
    name: "Oamaru Harbour Board Office",
    yearBuilt: '1876',
    architect: "Not known",
    style: 'Victorian Public Office',
    streetLocation: '2 Harbour Street',
    uniqueFeatures: [
      "Two storeys on a small plot at the north end of the street",
      "Carved tops on the front, seen on a photograph of about 1882",
      "The railway ground lies directly behind it",
    ],
    description:
      "From this small office the Harbour Board ran the port.",
    ...storePlace('harbour-board'),
  },
  {
    id: 'bank-of-nsw',
    name: 'Bank of New South Wales',
    yearBuilt: '1883',
    architect: 'R. A. Lawson',
    style: 'Victorian Neo-Classical Corinthian',
    streetLocation: '9 Thames Street (Thames & Itchen Corner)',
    uniqueFeatures: [
      'Grand Corinthian columned portico rising above monumental stone steps',
      'Alternating triangular and segmental window pediments along the piano nobile',
      'Full classical entablature and balustraded roof parapet',
    ],
    description:
      'Erected in 1883 for the Bank of New South Wales, its Corinthian temple portico marks the ceremonial entrance from Thames Street into the Harbour precinct.',
    ...placeOf('Bank of New South Wales'),
    ...before('Bank of New South Wales'),
  },
  {
    id: 'chief-post-office',
    name: 'Oamaru Chief Post Office',
    yearBuilt: '1884 / Tower 1894',
    architect: 'Forrester & Lemon',
    style: 'Victorian Italianate Civic',
    streetLocation: 'Thames Street Civic Boulevard',
    uniqueFeatures: [
      'Clock tower of 1894 over the Thames Street front; its clock and chimes started in 1903',
      'Grooved ground floor with deep arched windows under rough keystones',
      'Upper windows between round columns, a lion’s head over each window of the end blocks',
    ],
    description:
      "Built 1884 to Forrester and Lemon's design; the clock tower was added in 1894.",
    ...placeOf('Chief Post Office'),
    ...before('Chief Post Office'),
  },
  {
    id: 'oamaru-opera-house',
    name: 'Oamaru Town Hall and Opera House',
    yearBuilt: '1907',
    architect: 'J. M. Forrester',
    style: 'Edwardian Baroque Whitestone',
    streetLocation: 'Thames Street, west side',
    uniqueFeatures: [
      'Shields between scrolls over the windows of the upper floor',
      'Broad steps from the footpath to a row of doors',
      'Its own electric light, while the streets were still lit by gas',
    ],
    description:
      'Opened in 1907 as the municipal Oamaru Town Hall and Opera House, representing the Edwardian pinnacle of Oamaru limestone craftsmanship.',
    ...placeOf('Oamaru Town Hall & Opera House'),
    ...before('Oamaru Town Hall & Opera House'),
  },
  {
    id: 'oamaru-courthouse',
    name: 'Oamaru Courthouse',
    yearBuilt: '1882–83',
    architect: 'Forrester & Lemon',
    style: 'Victorian Neo-Classical',
    streetLocation: 'Thames Street, west side, beside the Opera House',
    uniqueFeatures: [
      'Portico of six Corinthian columns under a pediment, with steps in front',
      'Lower wings on both sides of the tall courtroom',
      'A low stone wall with iron railings towards the street',
    ],
    description:
      'Built 1882–83 to Forrester and Lemon’s design, between what are now the Opera House and the Athenaeum.',
    ...placeOf('Oamaru Courthouse'),
    ...before('Oamaru Courthouse'),
  },
  {
    id: 'bank-of-nz',
    name: 'Bank of New Zealand',
    yearBuilt: '1877–78, offices 1881',
    architect: 'Thomas Forrester (Forrester & Lemon)',
    style: 'Victorian Italianate',
    streetLocation: 'Corner of Thames and Itchen Streets',
    uniqueFeatures: [
      'Two storeys on the corner, cut-stone piers below and slender Ionic ones above',
      'A porch on Thames Street that carries a balcony, the bank’s name cut in the frieze over it',
      'One cornice runs on over a row of offices along Itchen Street, added in 1881',
    ],
    description:
      'Built for the Colonial Bank. The Bank of New Zealand took it over in 1895 and stayed until 1969. In 1911 Newton & Borton, solicitors, and the Union Steam Ship Company had offices in the row beside it.',
    ...placeOf('Bank of New Zealand'),
    approachX: -98,
    approachZ: -84,
    approachYaw: 0,
  },
  {
    id: 'union-bank',
    name: 'Union Bank of Australia',
    yearBuilt: 'Victorian Era',
    architect: 'Forrester & Lemon',
    style: 'Victorian Greek Revival',
    streetLocation: 'Tyne & Harbour North-West Block',
    uniqueFeatures: [
      'Heavy rusticated stone plinth with Doric-pilastered banking hall',
      'Round-headed banking chamber windows with projecting Gibbs stone surrounds',
      'Deeply bracketed cornice and carved classical pediment',
    ],
    description:
      'An early Whitestone financial landmark on the way from Thames Street to the wharf.',
    x: -49,
    z: -24,
    approachX: -49,
    approachZ: -2.2,
    approachYaw: Math.PI / 2,
  },
  {
    id: 'townsend-store',
    name: "F. H. Townsend",
    yearBuilt: 'On the plan of 1911',
    architect: "Not known",
    style: 'Victorian Single-Storey Store',
    streetLocation: 'Tyne Street, east side',
    uniqueFeatures: [
      "Sold coal and produce in 1911",
      "Runs through from Tyne Street to Harbour Street, with a cart door on each",
      "Plain walls towards Harbour Street, like all its neighbours on this side",
    ],
    description:
      "One of the row of low stores between Tyne Street and Harbour Street, each open to both.",
    ...storePlace('townsend'),
  },
  {
    id: 'craig-store',
    name: "J. Craig & Co.",
    yearBuilt: 'On the plan of 1911',
    architect: "Not known",
    style: 'Victorian Single-Storey Store',
    streetLocation: 'Tyne Street, east side',
    uniqueFeatures: [
      "Cement and timber store in 1911",
      "Roof lights along the ridge on the plan of 1911",
      "Runs through to Harbour Street",
    ],
    description:
      "Builders’ goods for the district: cement and timber, by the plan of March 1911.",
    ...storePlace('craig'),
  },
  {
    id: 'meek-store',
    name: "J. & T. Meek Grain Store",
    yearBuilt: 'On a photograph of about 1882',
    architect: "Not known",
    style: 'Victorian Classical Store',
    streetLocation: 'Harbour Street, corner of the wharf road',
    uniqueFeatures: [
      "One storey of channelled stone with round-headed openings",
      "Balustrade with urns and a rounded pediment that carried the first owner’s name, Anderson",
      "About 44 m deep, back to the railway ground",
    ],
    description:
      "Built as Anderson’s store. In 1911 it was J. and T. Meek’s, the millers who also had the five-storey elevator.",
    ...storePlace('meek-1'),
  },
  {
    id: 'national-bank',
    name: 'National Bank',
    yearBuilt: '1871',
    architect: 'R. A. Lawson',
    style: 'Victorian Neo-Classical',
    streetLocation: 'Thames Street, beside the Bank of New South Wales',
    uniqueFeatures: [
      'Corinthian portico with a pediment, carried by four fluted columns',
      'Rough corner stones and arched windows on both sides of the portico',
      'Cast-iron railings between the pedestals',
    ],
    description:
      'Built in 1871 for the Bank of Otago to the design of R. A. Lawson of Dunedin; the National Bank took it over with that bank.',
    ...placeOf('National Bank'),
    ...before('National Bank'),
  },
  {
    id: 'star-garter-inn',
    name: 'Star & Garter',
    yearBuilt: '1866–1868',
    architect: 'R. A. Lawson',
    style: 'Victorian Stone Hotel',
    streetLocation: '13–17 Itchen Street',
    uniqueFeatures: [
      'Two halves that mirror each other, sixteen piers and three balconies on carved brackets',
      'Balustrade with urns, a pediment in the middle and a round crest over each side door',
      'Dormers of a third floor behind the parapet',
    ],
    description:
      'Built in 1866–68 to R. A. Lawson’s design as Masonic Hall and hotel, the first stone hotel in Oamaru; in 1914 it had no liquor licence. Fire gutted it in February 1915. The front stands, without its balustrade.',
    ...placeOf('Star & Garter'),
    approachX: -53,
    approachZ: -66.5,
    approachYaw: -Math.PI / 2,
  },
  {
    id: 'chambers-offices',
    name: 'Chambers & Offices',
    yearBuilt: 'Victorian Era',
    architect: 'Oamaru Stone Masonry',
    style: 'Victorian Neo-Classical Palazzo',
    streetLocation: 'Itchen Street North Terrace',
    uniqueFeatures: [
      'Monumental columned portico with stone entrance steps facing Itchen Street',
      'Carved limestone urns crowning the central triangular pediment',
      'Ashlar stone ground level built from nearby Totara Whitestone',
    ],
    description:
      'Framed the northern boundary of the Victorian precinct opposite the harbour railway yards.',
    x: 14,
    z: -89,
    approachX: 14,
    approachZ: -68,
    approachYaw: -Math.PI / 2,
  },
  {
    id: 'stone-hall',
    name: 'Stone Hall',
    yearBuilt: 'Victorian Era',
    architect: 'Oamaru Stone Masonry',
    style: 'Victorian Classical Hall',
    streetLocation: 'Severn Street Western Terrace',
    uniqueFeatures: [
      'Fluted Corinthian temple columns overlooking Severn Street',
      'Steep corrugated-iron roof and carved Whitestone gable pediment',
      'Elevated limestone terrace foundation climbing the western hillside',
    ],
    description:
      'A stately limestone meeting hall standing along the western Severn Street grade, behind the Town Hall & Opera House.',
    x: -173,
    z: 18,
    approachX: -152,
    approachZ: 18,
    approachYaw: Math.PI,
  },
  {
    id: 'maude-store',
    name: "A. H. Maude’s Store",
    yearBuilt: '1875 and 1876',
    architect: "Not known",
    style: 'Early Victorian Warehouse',
    streetLocation: '4A and 4B Harbour Street',
    uniqueFeatures: [
      "Two bare gables to the street with no parapet before them",
      "Walls only 12 ft high",
      "Among the oldest stores of the street",
    ],
    description:
      "Built for A. H. Maude in two halves, a year apart. In 1911 one half was a grain store and in the other L. Lane made his emulsion.",
    ...storePlace('darling-3'),
  },
  {
    id: 'cape-wanbrow-lookout',
    name: 'Cape Wanbrow Signal Station',
    yearBuilt: 'c.1900',
    architect: 'Oamaru Harbour Board',
    style: 'Timber Harbour Signal Hut & Flag Shed',
    streetLocation: 'Cape Wanbrow Signal Ridge',
    uniqueFeatures: [
      'Small painted weatherboard harbour signal hut overlooking the breakwater, the basin and the beach',
      'Separate timber flag shed storing harbour code bunting (Culture Waitaki acc. 1930P, c.1900)',
      'Tall stayed timber flagstaff with yardarm and maritime signal flags visible from Sumpter Wharf',
    ],
    description:
      'Stood on Cape Wanbrow above Oamaru Harbour c.1900, recorded in a Culture Waitaki photograph (acc. 1930P) looking northwest over the port from the signal hut and its flag shed.',
    x: 42,
    z: 174,
    approachX: 42,
    approachZ: 196,
    approachYaw: -Math.PI / 2,
  },
  {
    id: 'steam-flour-mill',
    name: 'Steam Flour Mill',
    yearBuilt: 'Victorian Era',
    architect: 'Oamaru Stone Masonry',
    style: 'Victorian Industrial Limestone Mill',
    streetLocation: 'Thames Street North Extension',
    uniqueFeatures: [
      'Three-storey Whitestone milling hall with clerestory roof vents',
      'Loading stage facing Thames North beside Constable Finch’s speed-trap post',
      'Twin brick boiler chimney and iron sack hoist gantry',
    ],
    description:
      'Processed North Otago wheat on the northern approach outside the Harbour commercial precinct.',
    x: FLOUR_MILL.x,
    z: FLOUR_MILL.z,
    approachX: -101,
    approachZ: -124,
    approachYaw: Math.PI,
  },
  {
    id: 'thames-level-crossing',
    name: 'Thames Street Level Crossing',
    yearBuilt: 'Photographed in use, 1911',
    architect: 'New Zealand Railways',
    style: 'Main South Line, 3 ft 6 in gauge, on the level',
    streetLocation: 'Lower Thames Street, by the Itchen Street corner',
    uniqueFeatures: [
      'Rails laid flush in the road: no bridge over the street',
      'Crossing keepers worked it until 1963',
      'Trains from the south once backed from here into the first station, by 1914 the goods office',
    ],
    description:
      'The railway between Christchurch and Dunedin crossed lower Thames Street here on the level, with a keeper to hold the road traffic. The keeper’s hut and the exact line of the track are our reconstruction.',
    x: KEEPER_HUT.x,
    z: KEEPER_HUT.z,
    // Between the brewery dray's two tracks, so the visitor does not stand in its way.
    approachX: -104.1,
    approachZ: -116,
    approachYaw: 0,
  },
  {
    id: 'troopers-memorial',
    name: "Troopers' Memorial",
    yearBuilt: 'Unveiled 2 February 1905',
    architect: 'Bergamini & Reid, with changes by J. M. Forrester',
    style: 'South African War memorial, granite and marble on a bluestone base',
    streetLocation: 'Middle of Thames Street, where Severn and Coquet Streets met it',
    uniqueFeatures: [
      'Twelve metres high in life; drawn here at three quarters, to leave the road open on both sides',
      'Trooper on top carved by Carlo Bergamini after David Mickle Jack of North Otago',
      'Marble lion lying over a fountain basin, facing down the business street',
      'A lamp at each corner; in June 1914 the gasworks manager asked for two of them to be lit',
    ],
    description:
      'Unveiled by the Governor, Lord Plunket. W. G. Grave, a master at Waitaki Boys’ High School, raised most of its cost by cycling round North Otago for donations. It stood in the roadway at the top of Thames Street until 2008, when it was moved 40 metres south.',
    x: TROOPERS_MEMORIAL.x,
    z: TROOPERS_MEMORIAL.z,
    approachX: worldX(TROOPERS_MEMORIAL.frame, TROOPERS_MEMORIAL.x, TROOPERS_MEMORIAL.z + 14),
    approachZ: worldZ(TROOPERS_MEMORIAL.frame, TROOPERS_MEMORIAL.x, TROOPERS_MEMORIAL.z + 14),
    approachYaw: Math.PI + (TROOPERS_MEMORIAL.frame?.yaw ?? 0),
  },
];

/** Where one stops for a building with a plaque: errands and fares ask here, so they go where the building goes. */
export const stopBefore = (id: string): { x: number; z: number } => {
  const { approachX: x, approachZ: z } = OAMARU_HISTORICAL_BUILDINGS.find((b) => b.id === id)!;
  return { x, z };
};
