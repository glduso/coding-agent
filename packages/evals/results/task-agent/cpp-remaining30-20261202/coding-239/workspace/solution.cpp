class Solution {
public:
    vector<int> maxSlidingWindow(vector<int>& nums, int k) {
        const int n = static_cast<int>(nums.size());
        vector<int> res;
        if (n == 0 || k <= 0) return res;
        res.reserve(n - k + 1);
        deque<int> dq;  // 保存下标，对应值单调递减
        for (int i = 0; i < n; ++i) {
            while (!dq.empty() && nums[dq.back()] <= nums[i]) dq.pop_back();
            dq.push_back(i);
            if (dq.front() <= i - k) dq.pop_front();
            if (i >= k - 1) res.push_back(nums[dq.front()]);
        }
        return res;
    }
};
