// Compute totals

function computeTotal(values) {
  let sum = 0;
  for (const value of values) {
    sum += value;
  }
  return sum;
}

module.exports = { computeTotal };