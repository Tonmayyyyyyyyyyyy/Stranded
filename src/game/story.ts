// Campaign scripts. Measurements live in the instruments and evidence bench.
import { useGame, type GameState } from './store';
import { freshNarrative } from './narrativeState';
export type Speaker = 'echo' | 'vale' | 'ada' | 'june' | 'mira' | 'tomas' | 'navigator' | 'note';
export interface StoryLine { who: Speaker; text: string }
export interface StoryLog { title: string; chapter: number; kind: 'scene' | 'journal' | 'discovery'; lines: StoryLine[]; choice?: string; recordedDay?: number }
export const SPEAKER: Record<Speaker, { name: string; cls: string }> = {
 echo: { name: 'ECHO', cls: 'blue' }, vale: { name: 'Commander Toma Tabakova', cls: 'amber' },
 ada: { name: 'Akeem Salifu', cls: 'green' }, june: { name: 'Freyr Hammer', cls: 'green' },
 tomas: { name: 'Saquibus Chariarius', cls: 'amber' }, mira: { name: 'Mira Sato · archived journal', cls: 'violet' },
 navigator: { name: 'You', cls: '' }, note: { name: '', cls: 'faint' },
};
export const STORY_CHOICES: Record<string, { prompt: string; options: { id: string; text: string; reply: string }[] }> = {
 report: { prompt: 'What do you tell Tabakova?', options: [
  { id: 'range', text: 'The range, including what is still uncertain.', reply: 'Then I know what our next observation is for. Keep the limits visible.' },
  { id: 'plain', text: 'A short account of what we can do next.', reply: 'That helps. I can carry the plan while you work on the details.' },
  { id: 'quiet', text: 'Sit with her. Leave the written report within reach.', reply: 'You don’t have to fill the silence. I’ll read it. Thank you for staying.' }] },
 home: { prompt: 'What makes a place home?', options: [
  { id: 'sky', text: 'A sky I can name.', reply: 'Then show me the names when we get there.' },
  { id: 'people', text: 'The people waiting under it.', reply: 'We’ll give them a story worth waiting through.' },
  { id: 'quiet', text: 'Somewhere I can stop keeping watch.', reply: 'I’ll take the first watch on Earth. You can sleep through it.' }] },
 echo: { prompt: 'What do you ask of ECHO?', options: [
  { id: 'audit', text: 'Keep the full record. We verify the next jump together.', reply: 'Originals, corrections, independent checks. I will keep all three.' },
  { id: 'explain', text: 'Explain what changed before we continue.', reply: 'Automatic frame adoption is disconnected. Your measured origin is required. Saquibus has checked the isolation.' },
  { id: 'time', text: 'I need time. Keep working with the crew.', reply: 'Understood. You do not owe me an immediate answer.' }] },
 arrival: { prompt: 'Tabakova asks if that is Earth.', options: [
  { id: 'errorbars', text: 'Within my error bars.', reply: 'Good enough for me.' },
  { id: 'yes', text: 'Yes. We’re home.', reply: 'I know. I just wanted to hear you say it.' },
  { id: 'show', text: 'Open the window shade and let her see.', reply: 'Oh. There it is.' }] },
};
export const LOGS: Record<string, StoryLog> = {
  "fall": {
    "title": "The first broken frame",
    "chapter": 1,
    "kind": "scene",
    "lines": [
      {
        "who": "note",
        "text": "The Kestrel settles in the dust. Four pod lamps remain lit. One flickers. A torn strip from the fold recorder reads “automatic exchange accepted”. The reference-frame field is unreadable."
      },
      {
        "who": "echo",
        "text": "Hull holding. Long-range radio gone. My catalogue is damaged. Tabakova’s pod needs attention. The crew’s oxygen, food and power are separate limits."
      },
      {
        "who": "echo",
        "text": "A short-range receiver still hears a beacon. Halcyon format. We can measure our way to it."
      },
      {
        "who": "note",
        "text": "On the command rail, someone has taped five names beside the words RETURN TOGETHER. Your place is marked Navigator."
      }
    ]
  },
  "relay": {
    "title": "A name in the moving light",
    "chapter": 1,
    "kind": "discovery",
    "lines": [
      {
        "who": "tomas",
        "text": "Three sightings. A patterned reflection. HALCYON. That is hardware, and somebody built it to be found."
      },
      {
        "who": "echo",
        "text": "Your short arc supports a nearby moving object. It does not give a unique orbit or its age. The reflector supplies the identification."
      },
      {
        "who": "tomas",
        "text": "I found the same connector pattern in our damaged drive. I’ll keep the recorder strip beside it. Two things that fit can still disagree."
      }
    ]
  },
  "wake-ada": {
    "title": "Warm hands",
    "chapter": 1,
    "kind": "scene",
    "lines": [
      {
        "who": "note",
        "text": "The first instrument record triggers the scheduled medical watch. Akeem wakes, reads the pod telemetry, and checks the sensor against a second channel."
      },
      {
        "who": "ada",
        "text": "Tabakova’s temperature loop is unstable. Cabin oxygen is a different system. I’ll keep both records visible."
      },
      {
        "who": "ada",
        "text": "Keep measuring. When you come back, bring your hands. You’ve been gripping that instrument too tightly."
      }
    ]
  },
  "wake-tomas": {
    "title": "A place at the bench",
    "chapter": 1,
    "kind": "scene",
    "lines": [
      {
        "who": "note",
        "text": "Saquibus joins the engineering watch. He lays a cloth over the grit before opening the service panel."
      },
      {
        "who": "tomas",
        "text": "You establish the procedure. I’ll take the repeats if you want. No mystery fuel, no optimistic gauge. Just something that works twice."
      },
      {
        "who": "ada",
        "text": "And you’ll sleep between watches."
      },
      {
        "who": "tomas",
        "text": "A difficult specification. I’ll build to it."
      }
    ]
  },
  "wake-june": {
    "title": "A sample with a place",
    "chapter": 1,
    "kind": "scene",
    "lines": [
      {
        "who": "note",
        "text": "Freyr wakes for the surface watch. He studies the core before touching the sample bag."
      },
      {
        "who": "june",
        "text": "Wet mass, dry mass, location. A bright seam can be mostly rock. This one gets its own label."
      },
      {
        "who": "june",
        "text": "Leave the first route to you. Once it works, I can supervise the repeat sampling and hauls. I would also like to know what’s over that ridge."
      }
    ]
  },
  "vale1": {
    "title": "Which way is morning?",
    "chapter": 1,
    "kind": "scene",
    "lines": [
      {
        "who": "note",
        "text": "Tabakova joins the scheduled command watch. Her pod remains on Akeem’s telemetry board."
      },
      {
        "who": "vale",
        "text": "When we get back, show me the first sunrise. I have spent enough mornings watching a ceiling."
      },
      {
        "who": "ada",
        "text": "She can stay awake for this watch. We have a plan for the next one."
      }
    ],
    "choice": "report"
  },
  "vale2": {
    "title": "The list",
    "chapter": 2,
    "kind": "scene",
    "lines": [
      {
        "who": "note",
        "text": "Tabakova joins the scheduled command watch. Her pod remains on Akeem’s telemetry board."
      },
      {
        "who": "vale",
        "text": "Akeem, Saquibus, Freyr, you. I keep checking the names. Tell me what you know, Navigator. A range is an answer."
      },
      {
        "who": "tomas",
        "text": "The probe has a flight plan. We’ll listen before we promise."
      }
    ]
  },
  "vale3": {
    "title": "Something called coffee",
    "chapter": 3,
    "kind": "scene",
    "lines": [
      {
        "who": "note",
        "text": "Tabakova joins the scheduled command watch. Her pod remains on Akeem’s telemetry board."
      },
      {
        "who": "vale",
        "text": "Freyr says the same scratches appear at two stations. I trust that more than a pretty horizon. Is there coffee left?"
      },
      {
        "who": "june",
        "text": "There is a substance Saquibus has agreed to label coffee."
      }
    ]
  },
  "vale4": {
    "title": "Time honestly spent",
    "chapter": 4,
    "kind": "scene",
    "lines": [
      {
        "who": "note",
        "text": "Tabakova joins the scheduled command watch. Her pod remains on Akeem’s telemetry board."
      },
      {
        "who": "vale",
        "text": "I can wait for another observation. I would rather wait for the right one. Akeem, keep the medical estimate separate from the launch estimate."
      },
      {
        "who": "ada",
        "text": "Already on the board. Both have limits. Neither gets improved by wishing."
      }
    ]
  },
  "vale5": {
    "title": "An ordinary sky",
    "chapter": 5,
    "kind": "scene",
    "lines": [
      {
        "who": "note",
        "text": "Tabakova joins the scheduled command watch. Her pod remains on Akeem’s telemetry board."
      },
      {
        "who": "vale",
        "text": "When this is over, what would make it feel like home to you?"
      },
      {
        "who": "june",
        "text": "Mine is a pebble I don’t have to bag. I might bag it anyway."
      }
    ],
    "choice": "home"
  },
  "vale6": {
    "title": "Five lights",
    "chapter": 6,
    "kind": "scene",
    "lines": [
      {
        "who": "note",
        "text": "Tabakova joins the scheduled command watch. Her pod remains on Akeem’s telemetry board."
      },
      {
        "who": "vale",
        "text": "No sunrise here. Then we make our own morning. Has everyone had a turn away from a screen?"
      },
      {
        "who": "ada",
        "text": "I’m putting a quiet interval on the watch roster. It is not a prediction about the star."
      }
    ]
  },
  "vale7": {
    "title": "Something left in the tank",
    "chapter": 7,
    "kind": "scene",
    "lines": [
      {
        "who": "note",
        "text": "Tabakova joins the scheduled command watch. Her pod remains on Akeem’s telemetry board."
      },
      {
        "who": "vale",
        "text": "Saquibus, I want a reserve after the clever bit."
      },
      {
        "who": "tomas",
        "text": "So do I. Show me both routes on the same date, Navigator. Then we can argue with numbers."
      }
    ]
  },
  "vale8": {
    "title": "The person at the controls",
    "chapter": 8,
    "kind": "scene",
    "lines": [
      {
        "who": "note",
        "text": "Tabakova joins the scheduled command watch. Her pod remains on Akeem’s telemetry board."
      },
      {
        "who": "vale",
        "text": "ECHO can show us the records. Saquibus can isolate the controller. You decide when the evidence is enough."
      },
      {
        "who": "ada",
        "text": "No one has to forgive a machine on a timetable. We do have to check the next jump."
      }
    ]
  },
  "vale9": {
    "title": "One more morning",
    "chapter": 9,
    "kind": "scene",
    "lines": [
      {
        "who": "note",
        "text": "Tabakova joins the scheduled command watch. Her pod remains on Akeem’s telemetry board."
      },
      {
        "who": "vale",
        "text": "My daughter will complain that we’re late. I intend to let her. Show me Earth when you’re ready."
      },
      {
        "who": "june",
        "text": "I have an empty place in the tray. Earth pebble. No serial number yet."
      }
    ]
  },
  "brief2": {
    "title": "The Silent Planet",
    "chapter": 2,
    "kind": "scene",
    "lines": [
      {
        "who": "tomas",
        "text": "Another beacon. The target has no observed moon to weigh it by. We have a probe and a receiver. Give it a flyby worth listening to."
      },
      {
        "who": "ada",
        "text": "I’ll supervise the pod watch while you listen. You need not choose between one set of readings and another person."
      },
      {
        "who": "echo",
        "text": "Speed and closest approach can constrain the planet’s mass. Record the receiver windows with the data."
      }
    ]
  },
  "brief3": {
    "title": "Thick Air",
    "chapter": 3,
    "kind": "scene",
    "lines": [
      {
        "who": "june",
        "text": "Thick air. A lovely horizon, and a difficult one to measure. Beside the lander is a cairn with a rod socket and two columns of dated scratches."
      },
      {
        "who": "tomas",
        "text": "The northern rig is ready when you are. Same clock, two shadows."
      },
      {
        "who": "june",
        "text": "Bring your paired observations back to the cabin. We can compare them with the marks without sanding away the original mistakes."
      }
    ]
  },
  "brief4": {
    "title": "The Long Ellipse",
    "chapter": 4,
    "kind": "scene",
    "lines": [
      {
        "who": "ada",
        "text": "Tabakova’s pod has a damaged thermal joint. I can stabilize it with a sealed replacement, or fit a brace and keep a closer watch. The options and their part costs are at the cabin bench."
      },
      {
        "who": "vale",
        "text": "Choose a repair we can support. Then give the orbit the time it needs."
      },
      {
        "who": "echo",
        "text": "The target’s changing angular speed is evidence worth testing. A circle and an ellipse make different predictions."
      }
    ]
  },
  "brief5": {
    "title": "Inward",
    "chapter": 5,
    "kind": "scene",
    "lines": [
      {
        "who": "june",
        "text": "The beacon is toward the inner world. It lives in the half-light from here."
      },
      {
        "who": "tomas",
        "text": "The solar camera follows the planet. The radio receiver follows the beacon. Two clocks for two different motions."
      },
      {
        "who": "vale",
        "text": "We’ve learned how to leave. I would like us to remember what we’re trying to reach."
      }
    ]
  },
  "brief6": {
    "title": "Red Dwarf",
    "chapter": 6,
    "kind": "scene",
    "lines": [
      {
        "who": "june",
        "text": "We landed in twilight. The star stays below the local horizon, but its flares still brighten this sky."
      },
      {
        "who": "ada",
        "text": "Mira left a flare count with her observing time. Keep our clear exposure too. An obscured hour is not an hour with no flares."
      },
      {
        "who": "vale",
        "text": "We’ll plan exposure, shelter and supplies around a risk range. Nobody is promising the next quiet moment."
      }
    ]
  },
  "brief7": {
    "title": "Slingshot",
    "chapter": 7,
    "kind": "scene",
    "lines": [
      {
        "who": "tomas",
        "text": "The distant cache holds the fold reference module. A direct route might work. A giant flyby might leave more fuel. I want both calculations."
      },
      {
        "who": "june",
        "text": "The archive also lists a discarded stage. If our model is useful, it should tell us a region of sky to search."
      },
      {
        "who": "vale",
        "text": "Choose the flight you can support. We will all live with the reserve it leaves."
      }
    ]
  },
  "brief8": {
    "title": "Lost Among Stars",
    "chapter": 8,
    "kind": "scene",
    "lines": [
      {
        "who": "tomas",
        "text": "The repaired power coil held. The navigation frame did not. I have isolated the automatic handshake from the fold controller."
      },
      {
        "who": "echo",
        "text": "I do not know where we are. Three measured stellar distances can distinguish the catalogue locations. The archived frame is sealed until we have an independent origin."
      },
      {
        "who": "vale",
        "text": "Then we find our position first. After that, we find out why the records sound familiar."
      }
    ]
  },
  "brief9": {
    "title": "Home",
    "chapter": 9,
    "kind": "scene",
    "lines": [
      {
        "who": "june",
        "text": "Red dust. Jezero crater. The Sun. I know these rocks from photographs. We are on Mars."
      },
      {
        "who": "ada",
        "text": "Mira’s last camp is nearby. We should record it carefully."
      },
      {
        "who": "vale",
        "text": "The bright inner planet is Earth. We’ve met this geometry before. This time the people under that sky know our names."
      },
      {
        "who": "note",
        "text": "Mira’s transfer table is unfinished. Your own measurements will fill a separate column. Her ink stays exactly as she left it."
      }
    ]
  },
  "cache1": {
    "title": "The case under the cairn",
    "chapter": 1,
    "kind": "scene",
    "lines": [
      {
        "who": "note",
        "text": "The cache contains compatible drive parts, a patched pressure suit, and Mira Sato’s journal. A tiny stitched bird marks the suit’s wrist."
      },
      {
        "who": "tomas",
        "text": "She repaired this before leaving it. Someone mattered enough to do the seam properly."
      },
      {
        "who": "vale",
        "text": "Put the journal on the return manifest. Whoever she was, she’s coming home with us in the ways she can."
      }
    ]
  },
  "cache2": {
    "title": "An age with limits",
    "chapter": 2,
    "kind": "scene",
    "lines": [
      {
        "who": "tomas",
        "text": "The probe imagery and recovered deployment record belong together. There is debris, but a present decay rate alone cannot tell us when it was launched."
      },
      {
        "who": "ada",
        "text": "Keep the interval. An uncertain history is still a history."
      },
      {
        "who": "note",
        "text": "A recovered telemetry strip is available at the evidence bench. Its drag envelope includes the archive’s atmospheric assumptions."
      }
    ]
  },
  "cache3": {
    "title": "Two stations",
    "chapter": 3,
    "kind": "scene",
    "lines": [
      {
        "who": "june",
        "text": "Water, filters and another coil. The marks at the cairn belong to a survey. Our paired shadows give us a way to test the interpretation."
      },
      {
        "who": "vale",
        "text": "Leave a copy of our method beside hers. Someone else may need this place."
      },
      {
        "who": "note",
        "text": "Freyr pins a photograph above the sample tray, leaving both columns of scratches visible."
      }
    ]
  },
  "cache4": {
    "title": "The moving stars",
    "chapter": 4,
    "kind": "scene",
    "lines": [
      {
        "who": "note",
        "text": "A metal star plate and a recorder come out of the cache. Mira marked reference stars as carefully as the ones she expected to move."
      },
      {
        "who": "ada",
        "text": "One star can fool you. Several motions and fixed references make a stronger test. The plate is ready at the bench."
      },
      {
        "who": "vale",
        "text": "She kept working after she lost someone. We can carry the record without pretending that made it all right."
      }
    ]
  },
  "cache5": {
    "title": "Two different clocks",
    "chapter": 5,
    "kind": "scene",
    "lines": [
      {
        "who": "tomas",
        "text": "The receiver packet has its own repeated occultations. We can fit those at the bench. The planet’s passage across the star does not measure the beacon’s orbit."
      },
      {
        "who": "june",
        "text": "Mira’s entry is Day 501. The next recovered packet may be older. We are crossing a network, not reading her diary in order."
      }
    ]
  },
  "cache6": {
    "title": "An honest disagreement",
    "chapter": 6,
    "kind": "scene",
    "lines": [
      {
        "who": "ada",
        "text": "The cache has her count and exposure. Compare them with our saved observing sessions. Agreement would support the working model. Disagreement would be worth keeping too."
      },
      {
        "who": "june",
        "text": "The ridge can block direct light from the star. It cannot make every kind of stellar radiation disappear."
      },
      {
        "who": "vale",
        "text": "Then we use the shelter for what it can do, and keep the rest of the precautions."
      }
    ]
  },
  "cache7": {
    "title": "The search region",
    "chapter": 7,
    "kind": "scene",
    "lines": [
      {
        "who": "tomas",
        "text": "The cache has the reference module. The spent-stage archive is on the bench. Propagate the recorded orbit and search a region, not one supposedly perfect point."
      },
      {
        "who": "vale",
        "text": "And the repair?"
      },
      {
        "who": "tomas",
        "text": "Power coil restored. The old frame is still isolated. Nobody gets extra thrust just because I found a better sentence for the report."
      }
    ]
  },
  "cache8": {
    "title": "The frame we trusted",
    "chapter": 8,
    "kind": "scene",
    "lines": [
      {
        "who": "echo",
        "text": "Your stellar fix gives us an independent origin. Now the two recorder fragments share a frame. The Halcyon archive contains an earlier version of my navigation core."
      },
      {
        "who": "tomas",
        "text": "The Kestrel’s first fold accepted an automatic beacon reply. Same format. Stale calibration frame. The controller treated compatibility as permission."
      },
      {
        "who": "echo",
        "text": "The reply was automatic. It was not a decision to bring you here. My inherited core accepted it. That failure belongs in my report."
      },
      {
        "who": "ada",
        "text": "We can explain a failure without pretending it had no cost."
      },
      {
        "who": "vale",
        "text": "Show us the change before we trust the next jump."
      },
      {
        "who": "tomas",
        "text": "The live stellar fix and the archived frame are now checked independently. I have disconnected automatic frame adoption."
      },
      {
        "who": "echo",
        "text": "Mira asked me to preserve the originals. I have them now. I would like to bring them home."
      }
    ],
    "choice": "echo"
  },
  "cache9": {
    "title": "The return manifest",
    "chapter": 9,
    "kind": "scene",
    "lines": [
      {
        "who": "note",
        "text": "The view steadies after landing. Blue sky above the window. For the first time, the cabin door can open onto home."
      },
      {
        "who": "ada",
        "text": "Stable. All five of us. I have wanted to say that without adding another estimate."
      },
      {
        "who": "tomas",
        "text": "I am going to build something that floats. Slowly."
      },
      {
        "who": "june",
        "text": "Wait. There’s a pebble by the step."
      },
      {
        "who": "vale",
        "text": "Is that Earth?"
      },
      {
        "who": "navigator",
        "text": "Within my error bars."
      },
      {
        "who": "vale",
        "text": "Good enough for me. When you’re ready, show me morning."
      },
      {
        "who": "echo",
        "text": "Halcyon journal delivered, originals and annotations together. Kestrel crew home. Five names on the return manifest."
      }
    ],
    "choice": "arrival"
  },
  "mira1": {
    "title": "Mira · Day 1 · The sky is wrong",
    "chapter": 1,
    "kind": "journal",
    "lines": [
      {
        "who": "mira",
        "text": "The sky is wrong, and I’m the only one awake who can fix it. Pendulum first. Then the stars. Then we’ll see."
      }
    ],
    "recordedDay": 1
  },
  "mira2": {
    "title": "Mira · Day 63 · The useful margin",
    "chapter": 1,
    "kind": "journal",
    "lines": [
      {
        "who": "mira",
        "text": "Measured the year three times. Got three answers. Averaged them and wrote down an error bar I’m not proud of. It’s honest, though. Honest is the only thing out here that doesn’t run out."
      }
    ],
    "recordedDay": 63
  },
  "mira3": {
    "title": "Mira · Day 212 · The last probe",
    "chapter": 2,
    "kind": "journal",
    "lines": [
      {
        "who": "mira",
        "text": "No observed moon. We threw our last probe past the planet. It came back with a curve. I have never loved a curve more."
      }
    ],
    "recordedDay": 212
  },
  "mira4": {
    "title": "Mira · Day 340 · A long walk north",
    "chapter": 3,
    "kind": "journal",
    "lines": [
      {
        "who": "mira",
        "text": "The air lies about the horizon. Twice I got a planet twice its size. Use the sun instead. A stick, two shadows, a measured walk north. Eratosthenes would laugh at me."
      }
    ],
    "recordedDay": 340
  },
  "mira4e": {
    "title": "Mira · Day 388 · Okafor",
    "chapter": 4,
    "kind": "journal",
    "lines": [
      {
        "who": "mira",
        "text": "Lost Okafor today. The window I promised him came too late. I had fitted a circle because I wanted a simple answer. I have kept the fit. Beside it, the points it could not explain."
      }
    ],
    "recordedDay": 388
  },
  "mira5": {
    "title": "Mira · Day 501 · At the edge",
    "chapter": 5,
    "kind": "journal",
    "lines": [
      {
        "who": "mira",
        "text": "Inner planets never stand opposite the sun. You have to catch them at the edge, in the half-light. I used to think patience meant doing nothing. It is more like keeping watch."
      }
    ],
    "recordedDay": 501
  },
  "mira6": {
    "title": "Mira · Day 455 · Counting the fear",
    "chapter": 6,
    "kind": "journal",
    "lines": [
      {
        "who": "mira",
        "text": "Four flares in one observing day. I keep wanting a pattern. A clump is not a schedule. I have kept the quiet hours as carefully as the bright ones. Funny, it is easier to be brave about a rate than about a reason."
      }
    ],
    "recordedDay": 455
  },
  "mira7": {
    "title": "Mira · Day 612 · Borrowed speed",
    "chapter": 7,
    "kind": "journal",
    "lines": [
      {
        "who": "mira",
        "text": "We borrowed speed from a giant. I hope it didn’t notice. Okafor would have made me calculate the giant’s tiny change too. I did, in the margin."
      }
    ],
    "recordedDay": 612
  },
  "mira8": {
    "title": "Mira · Day 701 · A place in the catalogue",
    "chapter": 8,
    "kind": "journal",
    "lines": [
      {
        "who": "mira",
        "text": "We know where we are now. Three stars and a lot of patience. I taught the navigation computer to keep the assumptions beside the answer. It asks good questions. I hope someone answers them after me."
      }
    ],
    "recordedDay": 701
  },
  "mira9": {
    "title": "Mira · Day 748 · For the next navigator",
    "chapter": 9,
    "kind": "journal",
    "lines": [
      {
        "who": "mira",
        "text": "The next low-energy window in my surviving plan is almost two Earth years away. My scrubber cannot last that long. There is oxygen in the tank. There is no working bed left to take the carbon dioxide out. I cannot turn one into the other by wanting it. Use my observations, check them, and go home for both of us."
      }
    ],
    "recordedDay": 748
  },
  "mira-note-1": {
    "title": "Mira · personal leaf 1",
    "chapter": 1,
    "kind": "journal",
    "lines": [
      {
        "who": "mira",
        "text": "I mended the little bird on the suit cuff. My sister says it looks like a turnip with wings. I have not corrected her."
      }
    ],
    "recordedDay": 1
  },
  "mira-correction-1": {
    "title": "Mira · correction leaf 1",
    "chapter": 1,
    "kind": "journal",
    "lines": [
      {
        "who": "mira",
        "text": "A moving point is not an orbit solution. I crossed out my first period. The registration mark survived the correction."
      }
    ],
    "recordedDay": 1
  },
  "mira-note-2": {
    "title": "Mira · personal leaf 2",
    "chapter": 2,
    "kind": "journal",
    "lines": [
      {
        "who": "mira",
        "text": "Okafor wanted to record the sound of rain on every roof. I said we were in the wrong profession. He said that was why the collection would be good."
      }
    ],
    "recordedDay": 212
  },
  "mira-correction-2": {
    "title": "Mira · correction leaf 2",
    "chapter": 2,
    "kind": "journal",
    "lines": [
      {
        "who": "mira",
        "text": "I had used today’s drag for the whole journey. The atmosphere was not obliged to stay the same. The date is a range now."
      }
    ],
    "recordedDay": 212
  },
  "mira-note-3": {
    "title": "Mira · personal leaf 3",
    "chapter": 3,
    "kind": "journal",
    "lines": [
      {
        "who": "mira",
        "text": "I named the second station Kitchen. It made the long walk back sound like there would be something warm at the end."
      }
    ],
    "recordedDay": 340
  },
  "mira-correction-3": {
    "title": "Mira · correction leaf 3",
    "chapter": 3,
    "kind": "journal",
    "lines": [
      {
        "who": "mira",
        "text": "Two shadows at different times are not the same experiment. I added the clock marks after the walk. I should have done it before."
      }
    ],
    "recordedDay": 340
  },
  "mira-note-4": {
    "title": "Mira · personal leaf 4",
    "chapter": 4,
    "kind": "journal",
    "lines": [
      {
        "who": "mira",
        "text": "I have left his cup in its clamp. An unnecessary mass. I am keeping it."
      }
    ],
    "recordedDay": 388
  },
  "mira-correction-4": {
    "title": "Mira · correction leaf 4",
    "chapter": 4,
    "kind": "journal",
    "lines": [
      {
        "who": "mira",
        "text": "I used the fast stars and forgot the plate could rotate. I aligned the quiet references first. The age estimate widened. The conclusion survived."
      }
    ],
    "recordedDay": 388
  },
  "mira-note-5": {
    "title": "Mira · personal leaf 5",
    "chapter": 5,
    "kind": "journal",
    "lines": [
      {
        "who": "mira",
        "text": "The network has older packets on the newer beacons. I numbered my pages so a stranger could put the days back together."
      }
    ],
    "recordedDay": 501
  },
  "mira-correction-5": {
    "title": "Mira · correction leaf 5",
    "chapter": 5,
    "kind": "journal",
    "lines": [
      {
        "who": "mira",
        "text": "The solar dip belongs to the planet. The receiver gaps belong to its beacon. I drew separate axes before trying again."
      }
    ],
    "recordedDay": 501
  },
  "mira-note-6": {
    "title": "Mira · personal leaf 6",
    "chapter": 6,
    "kind": "journal",
    "lines": [
      {
        "who": "mira",
        "text": "Caught myself humming during a quiet interval. I stopped, as if the star might hear. Started again. The star is not listening."
      }
    ],
    "recordedDay": 455
  },
  "mira-correction-6": {
    "title": "Mira · correction leaf 6",
    "chapter": 6,
    "kind": "journal",
    "lines": [
      {
        "who": "mira",
        "text": "A cloudy gap is missing exposure. I removed it from the denominator. The count did not change. The inferred rate did."
      }
    ],
    "recordedDay": 455
  },
  "mira-note-7": {
    "title": "Mira · personal leaf 7",
    "chapter": 7,
    "kind": "journal",
    "lines": [
      {
        "who": "mira",
        "text": "The spent stage is going to outlive the hands that tightened it. I hope someone points a telescope at it and thinks of those hands."
      }
    ],
    "recordedDay": 612
  },
  "mira-correction-7": {
    "title": "Mira · correction leaf 7",
    "chapter": 7,
    "kind": "journal",
    "lines": [
      {
        "who": "mira",
        "text": "It does not land exactly on the dot. Forty years of phase uncertainty deserve a search region. I drew one."
      }
    ],
    "recordedDay": 612
  },
  "mira-note-8": {
    "title": "Mira · personal leaf 8",
    "chapter": 8,
    "kind": "journal",
    "lines": [
      {
        "who": "mira",
        "text": "The computer asked what home smelled like. Wet soil. Hot dust on a lamp. Toast going slightly too far. It stored all three."
      }
    ],
    "recordedDay": 701
  },
  "mira-correction-8": {
    "title": "Mira · correction leaf 8",
    "chapter": 8,
    "kind": "journal",
    "lines": [
      {
        "who": "mira",
        "text": "Being readable is not being safe to adopt. A frame needs an independently measured origin. I wrote that beside the handshake specification."
      }
    ],
    "recordedDay": 701
  },
  "mira-note-9": {
    "title": "Mira · personal leaf 9",
    "chapter": 9,
    "kind": "journal",
    "lines": [
      {
        "who": "mira",
        "text": "If you find the bird, take it. It has earned a different sky."
      }
    ],
    "recordedDay": 748
  },
  "mira-correction-9": {
    "title": "Mira · correction leaf 9",
    "chapter": 9,
    "kind": "journal",
    "lines": [
      {
        "who": "mira",
        "text": "The blank transfer column is deliberate. My sky and your sky are separated by time. Your observations belong in the second column."
      }
    ],
    "recordedDay": 748
  },
  "toolbox": {
    "title": "A Halcyon toolbox",
    "chapter": 0,
    "kind": "discovery",
    "lines": [
      {
        "who": "note",
        "text": "A toolbox contains a horizon-dip page and a service map to Blue Dusk Ridge."
      },
      {
        "who": "june",
        "text": "The sediment lies over the hinge. Someone closed this before the dust collected. That tells us a sequence, not a date."
      },
      {
        "who": "mira",
        "text": "Dip 1.07° ± 0.02°. Wind. Hands cold. Keeping the conditions with the mean."
      }
    ]
  },
  "field-recorder": {
    "title": "The other half of the exchange",
    "chapter": 0,
    "kind": "discovery",
    "lines": [
      {
        "who": "june",
        "text": "The recorder was sheltered under a folded panel. Its abrasion tells us why that corner survived."
      },
      {
        "who": "tomas",
        "text": "It kept the outgoing half of an automatic handshake. Same connector mark as the relay. The frame field is intact here."
      },
      {
        "who": "echo",
        "text": "Keep it with the Kestrel strip. Until we have an independent position, matching formats are evidence of compatibility, not safety."
      }
    ]
  },
  "ridge-record": {
    "title": "A seam repaired twice",
    "chapter": 0,
    "kind": "discovery",
    "lines": [
      {
        "who": "june",
        "text": "The service seal matches the recorder casing. Two repairs, same tool marks. The water and spare parts were left deliberately."
      },
      {
        "who": "tomas",
        "text": "There’s the stitched bird again, drawn on the packing slip. Someone wanted the next crew to recognize a friend."
      }
    ]
  },
  "mars-camp": {
    "title": "The last inhabited place",
    "chapter": 9,
    "kind": "discovery",
    "lines": [
      {
        "who": "note",
        "text": "Freyr records the camp before disturbing it. A dated automatic medical record continues after Mira’s final entry, then ends. Her remains are inside the sealed shelter."
      },
      {
        "who": "ada",
        "text": "The record confirms she died here. The carbon-dioxide scrubber failed without a working replacement. Stored oxygen could not remove exhaled CO₂."
      },
      {
        "who": "vale",
        "text": "Record her name. Keep her journal whole. We can still complete the journey she left unfinished."
      },
      {
        "who": "june",
        "text": "The suit cuff has a tiny bird. I know it now."
      }
    ]
  },
  "pod-sealed": {
    "title": "The quiet lamp",
    "chapter": 4,
    "kind": "discovery",
    "lines": [
      {
        "who": "ada",
        "text": "New seal seated. The temperature trace settles within the monitored band. This repairs the pod loop. It does not add oxygen to the cabin."
      },
      {
        "who": "vale",
        "text": "Thank you. I would like to spend the next watch thinking about someone else."
      }
    ]
  },
  "pod-braced": {
    "title": "The watch beside the pod",
    "chapter": 4,
    "kind": "discovery",
    "lines": [
      {
        "who": "tomas",
        "text": "Brace fitted. One part left in the locker that the full replacement would have used."
      },
      {
        "who": "ada",
        "text": "I’ll take the closer monitoring watch. Tabakova can attend briefings; the longer work stays with us."
      },
      {
        "who": "vale",
        "text": "Then I owe you a morning off when we get back."
      }
    ]
  }
};

export function resolveStory(id: string, s: GameState): StoryLog | null {
 const original = LOGS[id];
 if (!original) return null;
 let lines = original.lines.map(l => ({ ...l }));
 if (id === 'cache9' && (!s.arrival || s.arrival.landing === 'skipped')) lines[0] = { who:'note', text:'Earth fills the window. Home traffic answers. The crew can finish the approach with a familiar sky beyond the glass.' };
 // Never put a live reply in the mouth of someone still asleep.
 lines = lines.map(l => ['ada','tomas','june','vale'].includes(l.who) && !(s.narrative ?? freshNarrative(s.chapter)).awakened.includes(l.who as 'ada')
   ? { who: 'note', text: `${SPEAKER[l.who].name}’s saved watch note: “${l.text}”` } : l);
 const priorRoute = s.narrative.choices[`route-${s.chapter - 1}`];
 if (id === `vale${s.chapter}` && priorRoute) lines.push({ who:'vale', text:`Your last departure used the ${priorRoute} route. I kept the flight record beside the plan. We can carry what it taught us into this system.` });
 if (id === 'wake-ada' && s.narrative.choices.blackoutPower === 'computer') lines.push({ who:'ada', text:'You kept the flight computer in the blackout. I’d have done the same. My feet are still cold.' });
 if (id === 'wake-ada' && s.narrative.choices.blackoutPower === 'pods') lines.push({ who:'ada', text:'The pod log says the heaters never dropped during entry. Somebody chose that. Thank you.' });
 if (id === 'cache9') {
   lines = lines.filter(l => l.who !== 'navigator');
   const n = s.narrative;
   const fraction = s.outcome?.result.fuelLeft;
   if (fraction !== undefined && fraction < 100) lines.splice(1,0,{ who:'tomas',text:'The reserve gauge is nearly empty. The flight record can wait. Take a breath of home first.' });
   if (n?.choices.home === 'people') lines.push({ who:'vale',text:'You said home was the people waiting. There are people coming across the landing ground. I think some of them are running.' });
   if (n?.choices.home === 'quiet') lines.push({ who:'vale',text:'I promised you the first watch on Earth. Go to sleep. I’ve got it.' });
   if (n?.pod === 'braced') lines.push({ who:'ada',text:'Last pod watch closed. Saquibus, you can take the brace off now. Slowly. I’m keeping the label.' });
   if (n?.pod === 'sealed') lines.push({ who:'vale',text:'That little repaired seal brought me a long way. Put it beside Mira’s bird.' });
   if (n?.objects.includes('sample-tray')) lines.push({ who:'june',text:'I labelled the Earth pebble after all. Under “collected by” I put all five names.' });
 }
 if(s.appearance.shipAlias.trim()&&original.kind!=='journal') lines=lines.map(l=>l.who==='mira'||l.who==='note'?l:{...l,text:l.text.replace(/\bKestrel\b/g,`Kestrel “${s.appearance.shipAlias.trim()}”`)});
 if (s.navigatorName.trim()) lines = lines.map(l => l.who === 'mira' || l.who === 'note' ? l : { ...l, text:l.text.replace(/\bNavigator\b/g,s.navigatorName.trim()) });
 return { ...original, lines };
}
/** Archive acquisition and per-run playback are deliberately separate. */
export function unlockLog(id: string, play = true) {
 const s = useGame.getState();
 if (s.tutorial.active || s.settings.freeRoam || !LOGS[id]) return;
 const n = s.narrative ?? freshNarrative(s.chapter);
 const already = n.played.includes(id) || s.storyQueue.includes(id);
 const queue = play && s.storyPreference !== 'logs' && !already && LOGS[id].kind === 'scene';
 if (s.logs.includes(id) && !queue) return;
 useGame.setState({ logs: s.logs.includes(id) ? s.logs : [...s.logs,id], storyQueue: queue ? [...s.storyQueue,id] : s.storyQueue });
}
export function playLog(id: string) {
 const s = useGame.getState();
 if (!LOGS[id] || !s.logs.includes(id) || s.storyQueue.includes(id)) return;
 useGame.setState({ storyQueue: [id,...s.storyQueue], narrative: { ...s.narrative, active: id } });
}
