# Scenarios are self-contained

Every Scenario owns all of its data (Moments, Streams, Starting Balance, timeline). Nothing is shared at the household or user level, so editing one Scenario never changes another, and a Branch is a full independent copy. This costs some duplication: a fact that holds across Scenarios, such as annual living expenses, has to be updated in each one by hand. We accept that because such facts change rarely and a user has only a handful of Scenarios, while shared data would need rules for overriding, detaching and deleting shared items that this app doesn't need.
