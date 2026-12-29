# Changesets

Every pull request that changes the package adds a changeset:

```
npx changeset
```

Pick `@agentico-ai/voice-sdk`, choose patch, minor or major, and write one line for the changelog. When the pull request merges, the release workflow opens a "Version Packages" pull request. Merging that one publishes to npm.
