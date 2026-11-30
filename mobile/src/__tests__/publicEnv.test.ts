/// <reference types="node" />
// (Node's types for this file's fs/path reads; TypeScript 6 no longer loads @types/* on its own.)
//
// Every `process.env.EXPO_PUBLIC_*` read is inlined into the published JS bundle, so its value
// is public to anyone who has the app. This pins the full set of names the app may read, and
// the names the OTA publish and the EAS build profiles inject, so a credential cannot be added
// to either without a deliberate edit here.
//
// The set is compared WHOLE (not "doesn't contain X"): if the scan stopped finding the reads
// it is meant to see, the expected names would go missing and this would fail too.

import * as fs from 'fs';
import * as path from 'path';

const MOBILE = path.resolve(__dirname, '..', '..');
const REPO = path.resolve(MOBILE, '..');

// Neither is a credential: the API's base URL and the postal code the app opens on.
const ALLOWED = ['EXPO_PUBLIC_API_URL', 'EXPO_PUBLIC_DEFAULT_PLZ'];

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sourceFiles(full);
    return /\.(ts|tsx|js|jsx)$/.test(entry.name) ? [full] : [];
  });
}

function envReads(file: string): string[] {
  const text = fs.readFileSync(file, 'utf8');
  const re = /process\.env(?:\.|\[\s*['"])(EXPO_PUBLIC_[A-Z0-9_]+)/g;
  return [...text.matchAll(re)].map((m) => m[1]);
}

describe('public (bundle-inlined) environment variables', () => {
  it('the app reads only the allowed EXPO_PUBLIC_ names', () => {
    const files = [
      ...sourceFiles(path.join(MOBILE, 'src')),
      path.join(MOBILE, 'App.tsx'),
      path.join(MOBILE, 'index.ts'),
    ];
    const names = new Set(files.flatMap(envReads));
    expect([...names].sort()).toEqual([...ALLOWED].sort());
  });

  it('the OTA publish workflow injects no EXPO_PUBLIC_ variable', () => {
    const workflow = fs.readFileSync(path.join(REPO, '.github', 'workflows', 'eas-update.yml'), 'utf8');
    // A YAML key (`NAME:`), i.e. a value set for a step — a mention in a comment is not one.
    const injected = [...workflow.matchAll(/^\s*(EXPO_PUBLIC_[A-Z0-9_]+)\s*:/gm)].map((m) => m[1]);
    expect(injected).toEqual([]);
  });

  it('the EAS build profiles set only allowed EXPO_PUBLIC_ names', () => {
    const eas = JSON.parse(fs.readFileSync(path.join(MOBILE, 'eas.json'), 'utf8'));
    const names = Object.values(eas.build as Record<string, { env?: Record<string, string> }>)
      .flatMap((profile) => Object.keys(profile.env ?? {}))
      .filter((name) => name.startsWith('EXPO_PUBLIC_'));
    expect(names.length).toBeGreaterThan(0); // the production profile sets the API URL
    expect(names.filter((name) => !ALLOWED.includes(name))).toEqual([]);
  });
});
