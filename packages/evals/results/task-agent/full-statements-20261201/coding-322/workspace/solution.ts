export function solve(input: unknown): unknown {
  const { coins, amount } = input as { coins: number[]; amount: number };

  if (amount === 0) return 0;

  // Bottom-up DP: dp[i] = fewest coins summing to exactly i.
  const dp: number[] = new Array(amount + 1).fill(Infinity);
  dp[0] = 0;

  for (let i = 1; i <= amount; i++) {
    for (const coin of coins) {
      if (coin <= i) {
        const candidate = dp[i - coin] + 1;
        if (candidate < dp[i]) dp[i] = candidate;
      }
    }
  }

  return Number.isFinite(dp[amount]) ? dp[amount] : -1;
}
