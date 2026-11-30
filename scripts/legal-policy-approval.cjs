'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const POLICY_FILES = Object.freeze(['privacy.html', 'terms.html', 'cancellation.html']);
const STAGING_RELATIVE = path.join('owner-review-legal', 'publication-staging');
const APPROVAL_RELATIVE = path.join(STAGING_RELATIVE, 'approval.json');

function sha256File(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function evaluatePolicyApproval(root) {
  const approvalPath = path.join(root, APPROVAL_RELATIVE);
  if (!fs.existsSync(approvalPath)) return { approved: false, reason: 'approval record missing' };
  let record;
  try { record = JSON.parse(fs.readFileSync(approvalPath, 'utf8')); }
  catch { return { approved: false, reason: 'approval record is not valid JSON' }; }
  if (record.status !== 'owner_approved') return { approved: false, reason: 'owner approval not recorded' };
  if (!record.approvalReference || typeof record.approvalReference !== 'string') {
    return { approved: false, reason: 'approval reference missing' };
  }
  if (!record.approvedAt || Number.isNaN(Date.parse(record.approvedAt))) {
    return { approved: false, reason: 'approval timestamp missing or invalid' };
  }
  const stage = path.join(root, STAGING_RELATIVE);
  const expected = {};
  for (const name of POLICY_FILES) {
    const file = path.join(stage, name);
    if (!fs.existsSync(file)) return { approved: false, reason: `staged policy missing: ${name}` };
    const actualHash = sha256File(file);
    const html = fs.readFileSync(file, 'utf8');
    if (/\[Effective date pending owner approval\]/i.test(html)) {
      return { approved: false, reason: `effective date placeholder remains: ${name}` };
    }
    if (record.documentHashes?.[name] !== actualHash) {
      return { approved: false, reason: `approval does not match exact staged version: ${name}` };
    }
    expected[name] = actualHash;
  }
  return { approved: true, approvalReference: record.approvalReference, approvedAt: record.approvedAt, documentHashes: expected };
}

function approvedPolicyPages(root) {
  const approval = evaluatePolicyApproval(root);
  if (!approval.approved) return null;
  const stage = path.join(root, STAGING_RELATIVE);
  return Object.fromEntries(POLICY_FILES.map(name => [name, fs.readFileSync(path.join(stage, name), 'utf8')]));
}

function publicLegalHtml(html) {
  return html
    .replace(/<!--\s*MH_POLICY_REVIEW_PENDING:[\s\S]*?-->/gi, '')
    .replace(/<meta\s+name=["']robots["']\s+content=["'][^"']*noindex[^"']*["']\s*\/?>/gi, '')
    .replace(/\s*<meta\s+name=["']robots["']\s+content=["'][^"']*["']\s*\/?>/gi, '');
}

module.exports = { POLICY_FILES, STAGING_RELATIVE, APPROVAL_RELATIVE, sha256File, evaluatePolicyApproval, approvedPolicyPages, publicLegalHtml };
