class Solution {
public:
    vector<vector<int>> merge(vector<vector<int>>& intervals) {
        if (intervals.empty()) {
            return {};
        }

        // 按区间起点升序排序（起点相同则按终点升序）
        sort(intervals.begin(), intervals.end(),
             [](const vector<int>& a, const vector<int>& b) {
                 if (a[0] != b[0]) {
                     return a[0] < b[0];
                 }
                 return a[1] < b[1];
             });

        vector<vector<int>> merged;
        merged.reserve(intervals.size());
        merged.push_back(intervals[0]);

        for (size_t i = 1; i < intervals.size(); ++i) {
            const vector<int>& cur = intervals[i];
            vector<int>& last = merged.back();

            // 闭区间重叠判定：当前起点 <= 已合并区间终点（相邻端点视为重叠）
            if (cur[0] <= last[1]) {
                if (cur[1] > last[1]) {
                    last[1] = cur[1];
                }
            } else {
                merged.push_back(cur);
            }
        }

        return merged;
    }
};
