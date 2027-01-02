# What the EV Assistant and the Help Center know

One file per guide. Each file names its sources, the date of each source and the day we checked it. The app shows both.

- Change a file, then run `pnpm knowledge` and commit `packages/shared/src/guides.ts` too. A test fails when you forget.
- Every number needs a source in the same file. No source: leave it out. The assistant then says it does not know.
- `short` is what the assistant says in the chat. The list below it is shown on the guide's own page.
- `words` are what people may type. English matches from the start of a word, Khmer anywhere.
- `urgent: yes` makes a guide win over every other answer. Only for danger to people.
- A new guide needs a picture: `apps/web/public/guides/<id>.webp`, 132 px wide. A test checks this.
- The charging map reads `apps/web/public/stations.json`: the official list, under CC BY-SA. Keep its source, licence and list of changes when you update it.
- Rules of the app itself (plans, trade-in, trial, privacy) are not here: they are in `packages/shared/src/assistant.ts` and, with live numbers, in `apps/web/src/features/assistant/useTopics.tsx`.
- `questions.json` holds the questions we test with. They are written by the team. Replace them with real ones from drivers after the driver test.
- A Khmer speaker still has to read all Khmer texts here.
