// lib/bonusTiers.js
// Tiered top-up bonus — bigger top-ups get a bigger bonus. Adjust the
// thresholds/percentages here; nothing else in the code needs to change.
// (checked highest-first, so order matters)

const TIERS = [
  { min: 100, percent: 15 },
  { min: 50, percent: 10 },
  { min: 20, percent: 5 },
  { min: 0, percent: 0 },
];

function bonusFor(amount) {
  const tier = TIERS.find((t) => amount >= t.min) || { percent: 0 };
  const bonusAmount = Math.round(amount * tier.percent) / 100;
  return { percent: tier.percent, bonusAmount };
}

module.exports = { TIERS, bonusFor };
