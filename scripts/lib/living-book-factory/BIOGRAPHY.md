# Contributive biography — source boundaries

A book biography is a projection, not a new registrar. A copy, a mission
and a book may refer to the same act by its source-scoped stable identity.
A reviewed editorial reference remains independent of service observations.

## Public contributive service adapter

The existing public GET /3code/api/copies/:id provides copy declarations
and currently accepted contributions (at most 100 per copy). It is not
a complete historical journal. The observation only imports the copy UUID,
campaign/mission association, date and contribution UUID of already-public
records; no title, contribution text, private pending record, code, sender
or management secret is copied. A declaration is not a John registration;
receipt is not integration, and the receipt timestamp is not the review date.

A book must explicitly declare its associations in
`projections/contributive-bindings.json`:

```json
{"schema":"living-book.contributive-bindings/v1","book_id":"example","copies":[]}
```

Each copy entry specifies copy_id, campaign_id and mission_id (UUID or null
for a copy without mission). Do not assign a common campaign wholesale to a
book or infer an association from its name. For a reviewed binding:

```sh
node scripts/ops/observe-living-book-contributions.mjs /path/to/project /tmp/new-observation.json
```

The collector performs only GET requests to the fixed service origin,
refuses redirect/scope mismatch/revocation, and writes a new file outside
the project. Review it before adopting it as
`projections/contributive-observation.json`. Both files are required
together. The snapshot is date-stamped, not a live count. A subsequent
successful observation reflects withdrawal of previously visible material;
a failed refresh must not be presented as a fresh observation. The source
registry remains responsible for history and rights. The versioned reviewed
projection is not an immutable copy of private contributions.

The Factory consumes the paired inputs without network I/O during builds;
source event IDs are stable, duplicate IDs are rejected, total counts remain
unknown. The displayed date and coverage describe the exact observation.
Editorial integrations and John registrations require separate evidence.
The existing public service is a declarative pilot, not the canonical John
registrar. The John read adapter remains pending a documented public event
contract; no synthetic John events or allocation side effects.

At initial implementation the live campaign list contained only the shared
Marche du Soleil campaign, which is not sufficient to bind any book or copy.
The local integration test uses the real service with a temporary SQLite
database and does not create any operational copy or campaign.
