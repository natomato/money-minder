# Coding standards

Read during code review. Formatting, lint and types are enforced by tooling (`npm run validate`) and are not repeated here.

## Domain language

- Names of types, functions, variables and test titles use the terms defined in `GLOSSARY.md` (Scenario, Stream, Anchor, Length, Moment, Balance, …), with the meaning the glossary gives them.
- When a concept has no glossary term, raise it rather than inventing a synonym; the glossary is updated first, then the code.
- Test titles read as statements about the domain ("a Stream anchored to Moments moves when a Moment's Year moves"), not about implementation.
