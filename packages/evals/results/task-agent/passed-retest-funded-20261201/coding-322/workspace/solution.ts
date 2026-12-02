export function solve(input: unknown): unknown {
  const { coins, amount } = input as { coins: number[]; amount: number };

  const target = Math.max(0, Math.floor(amount ?? 0));
  if (target === 0) return 0;

  const INF = Number.POSITIVE_INFINITY;
  const dp: number[] = new Array(target + 1).fill(INF);
  dp[0] = 0;

  for (let a = 1; a <= target; a++) {
    for (const coin of coins ?? []) {
      if (coin <= 0 || coin > a) continue;
      const prev = dp[a - coin];
      if (prev + 1 < dp[a]) dp[a] = prev + 1;
    }
  }

  return dp[target] === INF ? -1 : dp[target];
}
