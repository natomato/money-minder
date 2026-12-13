# Coding standards

Read during code review. Formatting, lint and types are enforced by tooling (`npm run validate`) and are not repeated here.

## Domain language

- Names of types, functions, variables and test titles use the terms defined in `GLOSSARY.md` (Scenario, Stream, Anchor, Length, Moment, Balance, …), with the meaning the glossary gives them.
- When a concept has no glossary term, raise it rather than inventing a synonym; the glossary is updated first, then the code.
- Test titles read as statements about the domain ("a Stream anchored to Moments moves when a Moment's Year moves"), not about implementation.

## Domain rules live in the pure modules

- Domain rules live once, in the pure modules under `app/scenario/`. The projection resolves Moments and Streams. The edit module decides which edits are allowed, the defaults, and which Moments go with a deleted Stream.
- Routes, components and the Scenario store call those modules and show what they return. Flag any route or component that works out a domain rule again, such as which Moments may be an input or whether an Anchor defaults to Inclusive, even if it agrees with the module today.
