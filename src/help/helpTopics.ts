import gettingStartedMd from './topics/getting-started.md?raw';
import drivingModelTMd from './topics/driving-model-t.md?raw';
import controlsReferenceMd from './topics/controls-reference.md?raw';
import camerasMd from './topics/cameras.md?raw';
import recordingsMd from './topics/recordings.md?raw';
import worldMd from './topics/world.md?raw';
import raceAndFreeDriveMd from './topics/race-and-free-drive.md?raw';
import oamaru1914Md from './topics/oamaru-1914.md?raw';
import settingsMd from './topics/settings.md?raw';
import troubleshootingMd from './topics/troubleshooting.md?raw';
import { getCameraHintRows, getDrivingBindings } from '../sim/controlSchemes';
import { CompiledHelpDocument, compileHelpMarkdown } from './markdown';
import { SETTINGS_HELP_SCHEMA } from './settingsSchema';
import { whosWhoMarkdown } from './whosWho';

export type HelpTopicId =
  | 'getting-started'
  | 'driving-model-t'
  | 'controls-reference'
  | 'cameras'
  | 'recordings'
  | 'world'
  | 'race-and-free-drive'
  | 'whos-who'
  | 'oamaru-1914'
  | 'settings'
  | 'troubleshooting';

export interface HelpTopic {
  readonly id: HelpTopicId;
  readonly navLabel: string;
  readonly summary: string;
  readonly doc: CompiledHelpDocument;
}

interface RawTopicSpec {
  id: HelpTopicId;
  navLabel: string;
  summary: string;
  raw: string;
}

const RAW_TOPICS: readonly RawTopicSpec[] = [
  {
    id: 'getting-started',
    navLabel: 'Getting Started',
    summary: 'Three driving modes, Pause sheet, passengers, and errands.',
    raw: gettingStartedMd,
  },
  {
    id: 'driving-model-t',
    navLabel: 'Driving the Model T',
    summary: 'Simple vs Authentic 1914, starting sequence, planetary gears, and cooling.',
    raw: drivingModelTMd,
  },
  {
    id: 'controls-reference',
    navLabel: 'Controls Reference',
    summary: 'Live driving & camera bindings for keyboard, touch, and gamepad.',
    raw: controlsReferenceMd,
  },
  {
    id: 'cameras',
    navLabel: 'Cameras & Head-Look',
    summary: 'Driver, Chase, Bonnet, Orbit views, Mouse Look, and mobile gyro.',
    raw: camerasMd,
  },
  {
    id: 'recordings',
    navLabel: 'Recordings & Postcards',
    summary: 'Shared Record Angle, Photo Mode, postcards, and WebM clips.',
    raw: recordingsMd,
  },
  {
    id: 'world',
    navLabel: 'World & Weather',
    summary: 'Otago weather conditions, daylight presets, clock hour, and season date.',
    raw: worldMd,
  },
  {
    id: 'race-and-free-drive',
    navLabel: 'Race & Free Drive',
    summary: 'Oamaru Motor Carnival, 1914 rules, Free drive, and Journal.',
    raw: raceAndFreeDriveMd,
  },
  {
    id: 'whos-who',
    navLabel: 'Who’s Who',
    summary: 'The people and animals of the game, and the real 1914 behind them.',
    raw: whosWhoMarkdown(),
  },
  {
    id: 'oamaru-1914',
    navLabel: 'Oamaru in 1914',
    summary: 'Historical town plan, gas lighting, 1.067 m rail, and dry-town context.',
    raw: oamaru1914Md,
  },
  {
    id: 'settings',
    navLabel: 'Settings Explained',
    summary: 'Audio, visual quality, HUD modes, and full settings directory.',
    raw: settingsMd,
  },
  {
    id: 'troubleshooting',
    navLabel: 'Troubleshooting',
    summary: 'Fixes for sound, frame rate, and touch controls.',
    raw: troubleshootingMd,
  },
];

export const HELP_TOPICS: readonly HelpTopic[] = RAW_TOPICS.map((spec) => ({
  id: spec.id,
  navLabel: spec.navLabel,
  summary: spec.summary,
  doc: compileHelpMarkdown(spec.raw),
}));

export const HELP_TOPICS_BY_ID: Readonly<Record<HelpTopicId, HelpTopic>> = HELP_TOPICS.reduce(
  (acc, topic) => {
    acc[topic.id] = topic;
    return acc;
  },
  {} as Record<HelpTopicId, HelpTopic>
);

export interface ResolvedHelpTarget {
  topicId: HelpTopicId;
  sectionId: string | null;
}

const VALID_TOPIC_IDS = new Set<string>(HELP_TOPICS.map((t) => t.id));

export function resolveHelpAnchor(
  anchor?: string | null,
  fallbackTopicId: HelpTopicId = 'getting-started'
): ResolvedHelpTarget {
  if (!anchor) {
    return { topicId: fallbackTopicId, sectionId: null };
  }
  const trimmed = anchor.trim().replace(/^help#?/i, '');
  if (!trimmed) {
    return { topicId: fallbackTopicId, sectionId: null };
  }

  if (trimmed.startsWith('#')) {
    const targetSection = trimmed.slice(1);
    if (VALID_TOPIC_IDS.has(targetSection)) {
      return { topicId: targetSection as HelpTopicId, sectionId: null };
    }
    for (const topic of HELP_TOPICS) {
      if (topic.doc.sections.some((sec) => sec.id === targetSection)) {
        return { topicId: topic.id, sectionId: targetSection };
      }
    }
    return { topicId: fallbackTopicId, sectionId: targetSection || null };
  }

  const [rawTopic, rawSection] = trimmed.split('#');
  const topicId = VALID_TOPIC_IDS.has(rawTopic)
    ? (rawTopic as HelpTopicId)
    : fallbackTopicId;
  return {
    topicId,
    sectionId: rawSection ? rawSection.trim() : null,
  };
}

export interface HelpSearchSectionHit {
  readonly topicId: HelpTopicId;
  readonly sectionId: string;
  readonly title: string;
}

export interface HelpSearchTopicResult {
  readonly topic: HelpTopic;
  readonly matchingSections: readonly HelpSearchSectionHit[];
}

const LIVE_CONTROLS_SEARCH_TEXT = (() => {
  const parts: string[] = [];
  for (const device of ['keyboard', 'touch', 'gamepad'] as const) {
    for (const mode of ['standard', 'authentic'] as const) {
      for (const b of getDrivingBindings(mode, device)) {
        parts.push(b.action, b.summaryText, ...b.glyphs);
      }
    }
    for (const row of getCameraHintRows(device, true, false)) {
      parts.push(row.label, ...row.glyphs);
    }
  }
  return parts.join(' ').toLowerCase();
})();

export function searchHelpResults(query: string): readonly HelpSearchTopicResult[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return HELP_TOPICS.map((topic) => ({
      topic,
      matchingSections: topic.doc.sections
        .filter((s) => s.level === 2)
        .map((s) => ({
          topicId: topic.id,
          sectionId: s.id,
          title: s.title,
        })),
    }));
  }

  const settingsMatchesByTopic = new Set<HelpTopicId>();
  const settingsMatchesBySection = new Set<string>();
  let anySettingMatched = false;
  for (const entry of SETTINGS_HELP_SCHEMA) {
    if (
      entry.label.toLowerCase().includes(q) ||
      entry.hint.toLowerCase().includes(q) ||
      entry.tab.toLowerCase().includes(q)
    ) {
      anySettingMatched = true;
      const target = resolveHelpAnchor(entry.helpAnchor);
      settingsMatchesByTopic.add(target.topicId);
      if (target.sectionId) {
        settingsMatchesBySection.add(`${target.topicId}#${target.sectionId}`);
      }
    }
  }

  const liveControlsMatched = LIVE_CONTROLS_SEARCH_TEXT.includes(q);
  const results: HelpSearchTopicResult[] = [];

  for (const topic of HELP_TOPICS) {
    const matchingSections: HelpSearchSectionHit[] = [];
    for (const sec of topic.doc.sections) {
      if (sec.level !== 2) continue;
      const secKey = `${topic.id}#${sec.id}`;
      const matched =
        sec.title.toLowerCase().includes(q) ||
        sec.plainText.includes(q) ||
        settingsMatchesBySection.has(secKey) ||
        (topic.id === 'controls-reference' && sec.id === 'live-bindings' && liveControlsMatched) ||
        (topic.id === 'settings' && sec.id === 'settings-directory' && anySettingMatched);
      if (matched) {
        matchingSections.push({
          topicId: topic.id,
          sectionId: sec.id,
          title: sec.title,
        });
      }
    }

    const topicMatches =
      topic.navLabel.toLowerCase().includes(q) ||
      topic.summary.toLowerCase().includes(q) ||
      topic.doc.plainText.includes(q) ||
      settingsMatchesByTopic.has(topic.id) ||
      matchingSections.length > 0;

    if (topicMatches) {
      results.push({ topic, matchingSections });
    }
  }

  return results;
}

export function searchHelpTopics(query: string): readonly HelpTopic[] {
  return searchHelpResults(query).map((res) => res.topic);
}
