# Living Book Factory — site surfaces

Single source for shared homepage, navigation and participation renderers.
A consumer project keeps its manifest, public source documents, editorial
configuration and generated static pages in its own repository.

`node scripts/living-book.js render-site <project_dir> [--check]` invokes
the dependency-light Python renderer. Python 3 and PyYAML are required for
participation. Direct invocation of `render-site.py` is also supported for
consumers using the site layer without the Node rendering dependencies.

- `site/homepage.json`, schema `living-book-homepage/v2`: declared name,
  origin, navigation, footer, optional orientation and detail pages.
  `navigation_only: true` preserves an existing authored homepage; only
  the explicitly declared principal menus are projected.
- `site/participation.json`, schema `living-book.participation/v1`:
  references the manifest, optional institutional information, optional
  contribution categories/targets and additional reader-facing sections.
  Identity, publisher, editorial director and licence are read from
  `living-book.yml` or `manifest.yml` as explicitly selected. The
  contribution form prepares a local draft, with no automatic submission.
- `render-site.py` runs participation before navigation; `--check`
  verifies committed projections without writing them.
- No deployment, freezing or modification of historical book files is
  performed by these components.

Cogentia and Capable are the first consumers. Cogentia retains its distinct
launch homepage and the future experimenter path; Capable retains its
declared political/editorial extensions. External consumers should use an
explicit immutable Factory revision, not a local copy of these modules.
