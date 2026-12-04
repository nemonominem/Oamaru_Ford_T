import type { GameStateInput } from '../../sim/gameState';

export interface QaScenarioCheck {
  id: string;
  title: string;
  purpose: string;
  reachableInPlay: boolean;
  issueIds: string[];
}

export interface QaScenarioInitialSpeech {
  speaker?: string;
  role?: string;
  location?: string;
  text: string;
  isScolding?: boolean;
  priority?: 'ambient' | 'interrupt' | 'demo' | 'queue';
}

export interface QaScenarioDefinition {
  id: string;
  title: string;
  purpose: string;
  reachableInPlay: boolean;
  issueIds: string[];
  state: GameStateInput;
  checks: QaScenarioCheck[];
  initialSpeech?: QaScenarioInitialSpeech;
}

export interface QaScenarioSummary {
  id: string;
  title: string;
  purpose: string;
  reachableInPlay: boolean;
  issueIds: string[];
  checks: QaScenarioCheck[];
}
