# Authored Lantern Vale coverage

With Node 24:

```sh
npm ci --prefix tools/coverage --ignore-scripts --no-audit --no-fund
npm run coverage
```

The report measures all six authored game modules and the local HTTP
preview server. It instruments authored TypeScript before emission.
It runs the original four suites plus app, audio and preview tests.
The app uses DOM and Canvas doubles and a deterministic input planner to
complete the first trail through the normal controls. The Web Audio test
checks scheduling without an audio device. The preview uses a real ephemeral
loopback listener and private static fixture files. These tests do not verify
browser rendering or device-level audio.

The job reports line and branch-alternative counts, with no percentage gate.
The shipped game, existing tests, root lock and existing workflows are unchanged.
