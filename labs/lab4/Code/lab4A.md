# Lab 4 Part A: Speech recognition

I tried a few words with the Lab 4 dialogue system, and changed `dm.ts` so that the system speaks the confidence score aloud. The score is `lastResult[0].confidence`, a number between 0 and 1. It suggests how sure the recognizer is. It does not by itself say whether the spelling is right.

I first said Monday. It was transcribed as Monday, with a confidence of 0.675. I then said Hogwarts, Gothenburg, and Sean. All three were transcribed correctly, with scores of 0.104, 0.133, and 0.071. The words were right, but the scores were already very low.

The low scores seemed to have something to do with how common the word is, and with how short the utterance was. Monday is a common word, so the score was higher. Hogwarts, Gothenburg, and Sean are short and less common, and the system did not seem very sure. Accent may also push the score down, although in these three cases it did not make the recognizer pick the wrong word. This does not look like a fixed rule. A rare word can score higher if it is spoken clearly and in a longer phrase, and a common word can score lower if the speech is very short or the environment is noisy.

There also did not seem to be a score below which the result is simply nonsense. These names were around 0.07 to 0.13 and still correct. In the lab example, the incorrect transcription "France List" had a confidence of about 0.53. A low score seems to mean that the system is unsure, not that the utterance is useless.

A fixed line that throws the result away below some score may not be a very good guide, since it would reject things the recognizer had already got right, such as these three names. It seems more reasonable to use an explicit check only when the matter is actually important to confirm, and to keep a separate step for extremely low scores: ask "Did you say X?" instead of dropping the result. Even that still feels rather broad. Whether to confirm, and how low a score should trigger the question, would need to be decided for each task on its own.
