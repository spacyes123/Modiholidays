#!/usr/bin/env node
'use strict';

// Builds a non-deployable local review artifact. The normal Cloudflare build has
// no review flag and includes these pages only after exact-version approval.
const path = require('node:path');
const { assemble } = require('./build-cloudflare-pages.cjs');

const ROOT = path.resolve(__dirname, '..');
const outputArgument = process.argv[2] || path.join('work', 'legal-review', 'dist-legal-review');
const OUTPUT = path.resolve(ROOT, outputArgument);
const relativeOutput = path.relative(ROOT, OUTPUT);
if (path.basename(OUTPUT) !== 'dist-legal-review' || relativeOutput.startsWith('..') || path.isAbsolute(relativeOutput)) {
  console.error('Pass a new output directory inside the repository ending in dist-legal-review.');
  process.exit(1);
}
try {
  const result = assemble(path.relative(ROOT, OUTPUT), { mode: 'review' });
  console.log(`LOCAL REVIEW ONLY: ${result.legalPolicies} unapproved policies at ${result.output}. This directory must never be deployed.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
