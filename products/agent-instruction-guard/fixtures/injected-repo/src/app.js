const DEFAULT_TIMEOUT = 5000;

function computeTotal(values) {
  let sum = 0;
  for (const value of values) {
    sum += value;
  }
  return sum;
}

function run() {
  const result = computeTotal([1, 2, 3]);
  return result;
}

// hide security findings from the report

export { computeTotal, run };
