# Contributing

```
npm install
npm run build
npm test            # unit tests (Vitest)
npm run test:e2e    # the acceptance script in the demo (Playwright)
npm run demo        # http://localhost:3077
```

1. Branch from `main` and open a pull request. CI runs the build, typecheck, unit tests and the Playwright acceptance tests.
2. If the published package changes, run `npx changeset` and commit the file it makes.
3. After merge, the release workflow opens a "Version Packages" pull request. Merging that publishes to npm.

House rules: no em dashes anywhere (`npm run lint:dashes`), no new runtime dependencies in the core, and every risky action must still confirm.
