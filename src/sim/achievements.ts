export type AchievementId =
  | 'first-start'
  | 'arthurs-apprentice'
  | 'harbour-master'
  | 'wanbrow-climber'
  | 'four-seasons'
  | 'oamaru-gentleman';

export interface AchievementSpec {
  id: AchievementId;
  title: string;
  subtitle: string;
  yearTag: string;
}

export const OAMARU_ACHIEVEMENTS: AchievementSpec[] = [
  {
    id: 'first-start',
    title: 'First Ignition',
    subtitle: "Retarded the spark and coaxed Henry's four-cylinder Model T into life.",
    yearTag: 'Harbour St Garage',
  },
  {
    id: 'arthurs-apprentice',
    title: "Arthur's Apprentice",
    subtitle: "Completed Mechanic Arthur's 6-step Ford Model T cockpit tour.",
    yearTag: 'Planetary Mastery',
  },
  {
    id: 'harbour-master',
    title: 'Oamaru Chauffeur',
    subtitle: 'Delivered a townsfolk passenger or chauffeur errand safely to their destination.',
    yearTag: 'Civic Service',
  },
  {
    id: 'wanbrow-climber',
    title: 'Cape Wanbrow Climber',
    subtitle: 'Scaled the 12% coastal grade to the Cape Wanbrow Summit Lookout.',
    yearTag: '12% Grade · Low Gear',
  },
  {
    id: 'four-seasons',
    title: 'Four Seasons in One Day',
    subtitle: 'Motored through Otago Coastal Rain or Winter Snow in open touring coachwork.',
    yearTag: '45.1°S Climate',
  },
  {
    id: 'oamaru-gentleman',
    title: 'Oamaru Gentleman',
    subtitle: 'Completed a full circuit lap with 90%+ Courtesy and intact citizens.',
    yearTag: 'Road Etiquette',
  },
];

const ACHIEVEMENTS_STORAGE_KEY = 'oamaru_1914_achievements_v1';

export type UnlockedAchievementsMap = Partial<Record<AchievementId, number>>;

export function loadUnlockedAchievements(): UnlockedAchievementsMap {
  try {
    const raw = window.localStorage.getItem(ACHIEVEMENTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const clean: UnlockedAchievementsMap = {};
    for (const spec of OAMARU_ACHIEVEMENTS) {
      const val = parsed[spec.id];
      if (typeof val === 'number' && Number.isFinite(val)) {
        clean[spec.id] = val;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveUnlockedAchievements(map: UnlockedAchievementsMap): void {
  try {
    window.localStorage.setItem(ACHIEVEMENTS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}
