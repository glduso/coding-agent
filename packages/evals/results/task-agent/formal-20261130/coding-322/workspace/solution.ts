type CoinChangeInput = {
  coins: number[];
  amount: number;
};

function parseInput(input: unknown): CoinChangeInput {
  if (typeof input !== 'object' || input === null) {
    throw new TypeError('input must be an object with coins and amount');
  }
  const raw = input as { coins?: unknown; amount?: unknown };
  if (!Array.isArray(raw.coins)) {
    throw new TypeError('coins must be an array of numbers');
  }
  const coins = raw.coins.map((coin, index) => {
    if (typeof coin !== 'number' || !Number.isFinite(coin)) {
      throw new TypeError(`coins[${index}] must be a finite number`);
    }
    return coin;
  });
  const amount = raw.amount;
  if (typeof amount !== 'number' || !Number.isFinite(amount) || !Number.isInteger(amount)) {
    throw new TypeError('amount must be an integer');
  }
  if (amount < 0) {
    throw new RangeError('amount must be nonnegative');
  }
  return { coins, amount };
}

export function solve(input: unknown): unknown {
  const { coins, amount } = parseInput(input);

  if (amount === 0) return 0;

  // Only positive integer coins smaller than the amount can ever participate.
  const usable = Array.from(
    new Set(coins.filter((coin) => Number.isInteger(coin) && coin > 0 && coin <= amount)),
  );

  if (usable.length === 0) return -1;

  // dp[a] = fewest coins summing exactly to a, or Infinity when impossible.
  const dp = new Array<number>(amount + 1).fill(Infinity);
  dp[0] = 0;

  for (let a = 1; a <= amount; a += 1) {
    for (const coin of usable) {
      if (coin > a) continue;
      const previous = dp[a - coin];
      if (previous !== Infinity && previous + 1 < dp[a]) {
        dp[a] = previous + 1;
      }
    }
  }

  return dp[amount] === Infinity ? -1 : dp[amount];
}
