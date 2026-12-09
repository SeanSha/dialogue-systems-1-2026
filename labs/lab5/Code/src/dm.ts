import { assign, createActor, setup } from "xstate";
import type { Settings } from "speechstate";
import { speechstate } from "speechstate";
import { createBrowserInspector } from "@statelyai/inspect";
import { KEY, NLU_KEY } from "./azure";
import type { DMContext, DMEvents } from "./types";

const inspector = createBrowserInspector();

const azureCredentials = {
  endpoint:
    "https://germanywestcentral.api.cognitive.microsoft.com/sts/v1.0/issuetoken",
  key: KEY,
};

const azureLanguageCredentials = {
  endpoint:
    "https://dlg5dec7k4n8p2w6r3.cognitiveservices.azure.com/language/:analyze-conversations?api-version=2024-11-15-preview",
  key: NLU_KEY,
  deploymentName: "appointment",
  projectName: "appointment",
};

const settings: Settings = {
  azureLanguageCredentials: azureLanguageCredentials,
  azureCredentials: azureCredentials,
  azureRegion: "germanywestcentral",
  asrDefaultCompleteTimeout: 0,
  asrDefaultNoInputTimeout: 5000,
  locale: "en-US",
  ttsDefaultVoice: "en-US-DavisNeural",
  bargeIn: false,
};

interface GrammarEntry {
  person?: string;
  day?: string;
  time?: string;
}

const grammar: { [index: string]: GrammarEntry } = {
  vlad: { person: "Vladislav Maraev" },
  bora: { person: "Bora Kara" },
  tal: { person: "Talha Bedir" },
  tom: { person: "Tom Södahl Bladsjö" },
  monday: { day: "Monday" },
  tuesday: { day: "Tuesday" },
  "10": { time: "10:00" },
  "11": { time: "11:00" },
  wednesday: { day: "Wednesday" },
  thursday: { day: "Thursday" },
  friday: { day: "Friday" },
  saturday: { day: "Saturday" },
  sunday: { day: "Sunday" },
  "9": { time: "09:00" },
  "12": { time: "12:00" },
  "13": { time: "13:00" },
  "14": { time: "14:00" },
  "15": { time: "15:00" },
  sean: { person: "Sean" },
};

function getPerson(utterance: string) {
  return (grammar[utterance.toLowerCase()] || {}).person;
}

function entityText(
  interpretation: DMContext["interpretation"],
  category: string,
) {
  return interpretation?.entities.find((entity) => entity.category === category)
    ?.text;
}

const whoIsFacts: { [name: string]: string } = {
  "taylor swift": "Taylor Swift is an American singer-songwriter.",
  "albert einstein": "Albert Einstein was a physicist who developed the theory of relativity.",
  "serena williams": "Serena Williams is an American tennis champion.",
  "jane austen": "Jane Austen was an English novelist who wrote Pride and Prejudice.",
  "lionel messi": "Lionel Messi is an Argentine footballer.",
  "marie curie": "Marie Curie was a physicist known for her work on radioactivity.",
  "nelson mandela": "Nelson Mandela was a South African leader who fought against apartheid.",
  "frida kahlo": "Frida Kahlo was a Mexican painter.",
  "david attenborough": "David Attenborough is a broadcaster known for nature documentaries.",
  "ada lovelace": "Ada Lovelace was a mathematician and an early computer programmer.",
};


function getDay(utterance: string) {
  return (grammar[utterance.toLowerCase()] || {}).day;
}

function getTime(utterance: string) {
  return (grammar[utterance.toLowerCase()] || {}).time;
}

const yesNoGrammar: { [index: string]: "yes" | "no" } = {
  yes: "yes",
  yeah: "yes",
  "of course": "yes",
  no: "no",
  nope: "no",
  "no way": "no",
};

function getYesNo(utterance: string) {
  return yesNoGrammar[utterance.toLowerCase()];
}


const dmMachine = setup({
  types: {
    context: {} as DMContext,
    events: {} as DMEvents,
  },
  actions: {
    "spst.speak": ({ context }, params: { utterance: string }) =>
      context.spstRef.send({
        type: "SPEAK",
        value: {
          utterance: params.utterance,
        },
      }),
    "spst.listen": ({ context }) =>
      context.spstRef.send({
        type: "LISTEN",
        value: { nlu: true },
      }),
  },
}).createMachine({
  context: ({ spawn }) => ({
    spstRef: spawn(speechstate, { input: settings }),
    lastResult: null,
    person: null,
    day: null,
    time: null,
    wholeDay: null,
    interpretation: null,
  }),
  id: "DM",
  initial: "Prepare",
  on: {
    ASR_NOINPUT: {
      actions: assign({ lastResult: null }),
    },
    CLICK: {
      target: ".Greeting",
      actions: assign( { 
        person: null,
        day: null,
        time: null,
        wholeDay: null,
        lastResult: null,
      }),
    },
  },
  states: {
    Prepare: {
      entry: ({ context }) => context.spstRef.send({ type: "PREPARE" }),
      on: { ASRTTS_READY: "WaitToStart" },
    },
    WaitToStart: {
      on: { CLICK: "Greeting" },
    },
    Greeting: {
      initial: "Prompt",
      on: {
        LISTEN_COMPLETE: [
          {
            target: "AnswerWhoIs",
            guard: ({ context }) => context.interpretation?.topIntent === "WhoIs",
          },
          {
            target: "CheckGrammar",
            guard: ({ context }) => !!context.lastResult,
          },
          { target: ".NoInput" },
        ],
      },
      states: {
        Prompt: {
          entry: { type: "spst.speak", params: { utterance: `How can I help you? You can book a meeting or ask who someone is.` } },
          on: { SPEAK_COMPLETE: "Ask" },
        },
        NoInput: {
          entry: {
            type: "spst.speak",
            params: { utterance: `I can't hear you!` },
          },
          on: { SPEAK_COMPLETE: "Prompt" },
        },
        Ask: {
          entry: { type: "spst.listen" },
          on: {
            RECOGNISED: {
              actions: assign(({ event }) => {
                const interpretation = event.nluValue ?? null;
                return {
                  lastResult: event.value,
                  person:
                    entityText(interpretation, "person") ||
                    getPerson(event.value[0].utterance) ||
                    null,
                  interpretation,
                };
              }),
            },
          },
        },
      },
    },
    AnswerWhoIs: {
      entry: {
        type: "spst.speak",
        params: ({ context }) => {
          const name = entityText(context.interpretation, "person");
          const fact = name ? whoIsFacts[name.toLowerCase()] : undefined
          return {
            utterance: fact ?? `I don't know much about ${name ?? "that person"}.`,
          };
        },
      },
      on: {
        SPEAK_COMPLETE: "Greeting"
      }
    },
    CheckGrammar: {
      entry: {
        type: "spst.speak",
        params: ({ context }) => ({
          utterance: context.person
          ? `OK, you are meeting ${context.person}.`
          : `Sorry, I don't know that person.`,
        }),
      },
      on: { 
        SPEAK_COMPLETE: [
          { target: "AskDay", guard: ({ context }) => !!context.person },
          { target: "Greeting"},
        ] 
      },
    },
    AskDay: {
      initial: "Prompt",
      on: {
        LISTEN_COMPLETE: [
          {target: "ConfirmDay", guard: ({ context }) => !!context.lastResult},
          {target: ".NoInput"},
        ],
      },
      states: {
        Prompt: {
          entry: { type: "spst.speak", params: { utterance: `On which day is your meeting?`} },
          on: { SPEAK_COMPLETE: "Ask" },
        },
        NoInput: {
          entry: { type: "spst.speak", params: { utterance: `I can't hear you!` } },
          on: { SPEAK_COMPLETE: "Prompt" },
        },
        Ask: {
          entry: { type: "spst.listen" },
          on: {
            RECOGNISED: {
              actions: assign(
                ({ event }) => {
                  const interpretation = event.nluValue ?? null;
                  return {
                    lastResult: event.value,
                    day:
                      entityText(interpretation, "day") ||
                      getDay(event.value[0].utterance) ||
                      null,
                    interpretation,
                  };
                }
              ),
            },
          },
        },
      }
    },
    ConfirmDay: {
      entry: {
        type: "spst.speak",
        params: ({ context }) => ({
          utterance: context.day
          ? `OK, ${context.day}.`
          : `Sorry, I don't know that day.`,
        }),
      },
      on: {
        SPEAK_COMPLETE: [
          { target: "AskWholeDay", guard: ({ context }) => !!context.day },
          { target: "AskDay" },
        ],
      },
    },
    AskWholeDay: {
      initial: "Prompt",
      on: {
        LISTEN_COMPLETE: [
          {target: "ConfirmWholeDay", guard: ({context}) => !!context.lastResult},
          {target: ".NoInput"},
        ],
      },
      states: {
        Prompt: {
          entry: { type: "spst.speak", params: { utterance: `Will it take the whole day?`} },
          on: { SPEAK_COMPLETE: "Ask"}
        },
        NoInput: {
          entry: {
            type: "spst.speak",
            params: { utterance: `I can't hear you!` },
          },
          on: { SPEAK_COMPLETE: "Prompt" },          
        },
        Ask: {
          entry: { type: "spst.listen" },
          on: {
            RECOGNISED: {
                actions: assign(({ event }) => {
                  const interpretation = event.nluValue ?? null;
                  const fromEntity = entityText(interpretation, "yesNo")?.toLowerCase();
                  const answer =
                    fromEntity === "yes" || fromEntity === "yeah" || fromEntity === "correct"
                      ? "yes"
                      : fromEntity === "no" || fromEntity === "nope" || fromEntity === "wrong"
                        ? "no"
                        : getYesNo(event.value[0].utterance);
                  return {
                    lastResult: event.value,
                    wholeDay: answer === "yes" ? true : answer === "no" ? false : null,
                    interpretation,
                  };
              }),
            },
          },
        },
      },
    },
    ConfirmWholeDay: {
      entry: {
        type: "spst.speak",
        params: ({ context }) => ({
          utterance:
            context.wholeDay === null
              ? `Sorry, please say yes or no.`
              : context.wholeDay
                ? `OK, the whole day.`
                : `OK, not the whole day.`,
        }),
      },
      on: {
        SPEAK_COMPLETE: [
          { target: "ConfirmAppointment", guard: ({ context }) => context.wholeDay === true },
          { target: "AskTime", guard: ({ context }) => context.wholeDay === false },
          { target: "AskWholeDay" },
        ],
      },
    },
    AskTime: {
      initial: "Prompt",
      on: {
        LISTEN_COMPLETE: [
          { target: "ConfirmTime", guard: ({ context }) => !!context.lastResult },
          { target: ".NoInput" },
        ],
      },
      states: {
        Prompt: {
          entry: { type: "spst.speak", params: { utterance: `What time is your meeting?` } },
          on: { SPEAK_COMPLETE: "Ask" },
        },
        NoInput: {
          entry: { type: "spst.speak", params: { utterance: `I can't hear you!` } },
          on: { SPEAK_COMPLETE: "Prompt" },
        },
        Ask: {
          entry: { type: "spst.listen" },
          on: {
            RECOGNISED: {
              actions: assign(({ event }) => {
                const interpretation = event.nluValue ?? null;
                return {
                  lastResult: event.value,
                  time:
                    entityText(interpretation, "time") ||
                    getTime(event.value[0].utterance) ||
                    null,
                  interpretation,
                };
              }),
            },
          },
        },
      },
    },
    ConfirmTime: {
      entry: {
        type: "spst.speak",
        params: ({ context }) => ({
          utterance: context.time
            ? `OK, ${context.time}.`
            : `Sorry, I don't know that time.`,
        }),
      },
      on: {
        SPEAK_COMPLETE: [
          { target: "ConfirmAppointment", guard: ({ context }) => !!context.time },
          { target: "AskTime" },
        ],
      },
    },
    ConfirmAppointment: {
      entry: {
        type: "spst.speak",
        params: ({ context }) => ({
          utterance: context.wholeDay
            ? `Do you want me to create an appointment with ${context.person} on ${context.day} for the whole day?`
            : `Do you want me to create an appointment with ${context.person} on ${context.day} at ${context.time}?`,
        }),
      },
      on: { SPEAK_COMPLETE: "Created" },
    },
    Created: {
      entry: {
        type: "spst.speak",
        params: { utterance: `Your appointment has been created!` },
      },
      on: { SPEAK_COMPLETE: "Done" },
    },
    Done: {
      on: {
        CLICK: "Greeting",
      },
    },
  },
});

const dmActor = createActor(dmMachine, {
  inspect: inspector.inspect,
}).start();

dmActor.subscribe((state) => {
  console.group("State update");
  console.log("State value:", state.value);
  console.log("State context:", state.context);
  console.groupEnd();
});

export function setupButton(element: HTMLButtonElement) {
  element.addEventListener("click", () => {
    dmActor.send({ type: "CLICK" });
  });
  dmActor.subscribe((snapshot) => {
    const meta: { view?: string } = Object.values(
      snapshot.context.spstRef.getSnapshot().getMeta(),
    )[0] || {
      view: undefined,
    };
    element.innerHTML = `${meta.view}`;
  });
}
