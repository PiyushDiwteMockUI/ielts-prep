# How essays are marked

Each essay is marked against the four public IELTS Writing criteria, each on a 0 to 9 scale in whole bands, then averaged.

## Criteria
- **Task Achievement (Task 1) / Task Response (Task 2)** (`ta`)
  - Task 1: covers the requirements; a clear overview of the main trends, differences or stages; key features selected and supported with accurate data; no opinion or speculation; at least 150 words.
  - Task 2: answers every part of the question; a clear position held throughout; main ideas extended and supported; a conclusion that follows; at least 250 words.
- **Coherence and Cohesion** (`cc`): logical order and clear progression; paragraphing with one central topic each; linking words and reference used accurately and not mechanically.
- **Lexical Resource** (`lr`): range of vocabulary, precision, collocation, awareness of style; spelling and word formation.
- **Grammatical Range and Accuracy** (`gra`): mix of simple and complex structures; how many sentences are error-free; punctuation.

## Band anchors (summary, in our own words)
- **5**: addresses the task only partly; position or overview unclear; limited or repetitive linking; limited vocabulary with noticeable errors that can strain the reader; frequent grammar errors, complex sentences mostly inaccurate.
- **6**: addresses all parts though some more fully than others; relevant position or overview, but some ideas underdeveloped; coherent with some faulty or mechanical linking; adequate vocabulary with some errors that do not block meaning; mix of simple and complex forms with some errors.
- **7**: addresses all parts; clear position or clear overview throughout; main ideas extended and supported; logical organisation with a range of cohesive devices; sufficient vocabulary for flexibility and precision, some less common items, occasional errors; a variety of complex structures, frequent error-free sentences.
- **8**: fully developed response; ideas sequenced logically, paragraphing used well; wide vocabulary used fluently and precisely with rare errors; wide range of structures, most sentences error-free.

- **4**: responds only minimally or in the wrong format; position or overview hard to find; ideas listed with no clear progression, little or no paragraphing; basic, repetitive vocabulary with errors that strain the reader; very few complex sentences, errors in most sentences.
- **3**: does not really address the task; ideas not organised; very limited words; errors distort the meaning.
- **9**: fully answers every part with fully developed ideas; cohesion is unnoticeable; vocabulary and grammar are natural, precise and flexible, with only rare slips.

## Checks to run on every essay, in this order
1. Task first. Task 2: how many questions does the prompt ask, and is each one answered? Is the writer's position stated and the same from start to finish? "Discuss both views and give your opinion" with no opinion, or a two-part question with one part missing, cannot reach 6 for Task Response. Task 1: is there an overview with the main features and no figures, are the key features selected (not every number listed), is every figure quoted correct against the chart, and is there no opinion?
2. Is the introduction a paraphrase, or a copy of the prompt? Copied words do not count towards the word total.
3. Does each body paragraph have one central idea, developed with a reason or an example? Unsupported generalisations hold Task Response at 6.
4. Linking: is it varied and accurate, or a mechanical "Firstly, Secondly, Thirdly" on every sentence? Mechanical linking holds Coherence and Cohesion at 6.
5. Vocabulary: range, precision, collocation, spelling and word formation. Memorised "advanced" phrases used wrongly lower the band; they do not raise it.
6. Grammar: count the sentences with no errors. Under about half error-free points to 5 or 6; frequent error-free sentences with real complex structures points to 7.
7. Bullet points or notes in place of paragraphs count against Task Achievement / Task Response and Coherence and Cohesion.

## Rules
- Under the word minimum: Task Achievement / Task Response cannot be higher than 5 when the essay is clearly short (under 130 words for Task 1, under 220 for Task 2).
- Off-topic or memorised text: `ta` no higher than 4.
- Task 1 that gives opinions or has no overview: `ta` no higher than 5.
- Overall for the task = mean of the four criteria, rounded down to the nearest half band.
- Be strict and consistent. Do not inflate. When between two bands, give the lower.

## Result file
`marking/results/<id>.json`:
```
{"status":"done",
 "bands":{"ta":6,"cc":6,"lr":6,"gra":5,"overall":5.5},
 "summary":"3 to 5 plain sentences: the band, the main strength, the two changes that would raise the band most.",
 "comments":[{"quote":"an exact phrase or sentence copied character for character from the essay","comment":"what is wrong or good, and how to fix it"}],
 "improved":"the learner's own essay rewritten to about one band higher, keeping their ideas"}
```
8 to 14 comments, spread through the essay, each `quote` an exact substring of the essay (10 to 160 characters) so the app can highlight it. Plain text only, British English.
