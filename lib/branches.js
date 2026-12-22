// lib/branches.js
// Canonical branch/outlet list — used to tag wallet transactions and to
// scope staff accounts. Add a new branch here when a new location opens;
// nothing else needs to change.

const BRANCHES = [
  { id: "phnx-grill", label: "PHNX Grill" },
  { id: "phoenix-star", label: "Phoenix Star" },
  { id: "gelatiamo", label: "Gelatiamo" },
];

function isValidBranch(id) {
  return BRANCHES.some((b) => b.id === id);
}

function branchLabel(id) {
  const b = BRANCHES.find((b) => b.id === id);
  return b ? b.label : id;
}

module.exports = { BRANCHES, isValidBranch, branchLabel };
