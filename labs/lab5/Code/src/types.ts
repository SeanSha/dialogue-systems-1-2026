import type { Hypothesis, SpeechStateExternalEvent } from "speechstate";
import type { ActorRef } from "xstate";


export type DMEvents = SpeechStateExternalEvent | { type: "CLICK" } | { type: "DONE" };

export interface Entity {
  category: string;
  text: string;
  confidenceScore: number;
  offset: number;
  length: number;
}

export interface Intent {
  category: string;
  confidenceScore: number;
}

export interface NLUObject {
  entities: Entity[];
  intents: Intent[];
  projectKind: string;
  topIntent: string;
}
export interface DMContext {
  spstRef: ActorRef<any, any>;
  lastResult: Hypothesis[] | null;
  person: string | null;
  day: string | null;
  time: string | null;
  wholeDay: boolean | null;
  interpretation: NLUObject | null;
}