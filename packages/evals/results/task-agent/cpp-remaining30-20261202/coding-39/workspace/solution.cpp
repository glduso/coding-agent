class Solution {
public:
    vector<vector<int>> combinationSum(vector<int>& candidates, int target) {
        vector<vector<int>> result;
        vector<int> path;
        sort(candidates.begin(), candidates.end());
        backtrack(candidates, target, 0, path, result);
        return result;
    }

private:
    void backtrack(const vector<int>& candidates, int remain, size_t start,
                   vector<int>& path, vector<vector<int>>& result) {
        if (remain == 0) {
            result.push_back(path);
            return;
        }
        for (size_t i = start; i < candidates.size(); ++i) {
            if (candidates[i] > remain) {
                break;  // 已排序，后续元素更大，无需继续尝试
            }
            path.push_back(candidates[i]);
            // 允许重复选取同一数字，因此下一层起点仍为 i
            backtrack(candidates, remain - candidates[i], i, path, result);
            path.pop_back();
        }
    }
};
