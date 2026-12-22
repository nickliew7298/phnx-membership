// lib/branches.js
// Canonical branch/outlet list — used to tag wallet transactions and to
// scope staff accounts. Add a new branch here when a new location opens;
// nothing else needs to change.
//
// Only two branches are actually open right now (Dec 2026): UBD PHNXStar
// and PHNXGrill Gadong. The `id` values are kept as the original brand-name
// slugs (not renamed to match) so any staff/wallet records already tagged
// with these ids in production storage stay valid — only the display
// labels changed. Gelatiamo isn't open yet, so it's left out of this list
// until it is (add it back here when that day comes).

const BRANCHES = [
  { id: "phnx-grill", label: "PHNXGrill Gadong" },
  { id: "phoenix-star", label: "UBD PHNXStar" },
];

function isValidBranch(id) {
  return BRANCHES.some((b) => b.id === id);
}

function branchLabel(id) {
  const b = BRANCHES.find((b) => b.id === id);
  return b ? b.label : id;
}

module.exports = { BRANCHES, isValidBranch, branchLabel };
