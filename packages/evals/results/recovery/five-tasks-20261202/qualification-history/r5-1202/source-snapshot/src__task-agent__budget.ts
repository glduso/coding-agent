/** Bound tool attempts and expose the remaining allowance before the hard stop. */
export class EvaluationBudget {
	readonly limit: number;
	private used = 0;
	constructor(limit: number, initialUsed = 0) {
		if (!Number.isSafeInteger(limit) || limit <= 0) throw new Error("Evaluation tool budget must be positive");
		if (!Number.isSafeInteger(initialUsed) || initialUsed < 0)
			throw new Error("Initial tool use must be nonnegative");
		this.used = initialUsed;
		this.limit = limit;
	}
	get exhausted(): boolean {
		return this.used >= this.limit;
	}
	take(): boolean {
		if (this.exhausted) return false;
		this.used++;
		return true;
	}
	get message(): string {
		return `工具预算已用 ${this.used}/${this.limit}，剩余 ${this.limit - this.used} 次。${this.used >= Math.ceil(this.limit * 0.8) ? "预算接近耗尽：优先处理已知失败、执行必需回归并如实结束；未验证完成时保留未完成状态。" : ""}`;
	}
}
