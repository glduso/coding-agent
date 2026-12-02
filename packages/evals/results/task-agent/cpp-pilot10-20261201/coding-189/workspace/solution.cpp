class Solution {
public:
    void rotate(vector<int>& nums, int k) {
        int n = static_cast<int>(nums.size());
        if (n <= 1) return;
        k %= n;
        if (k == 0) return;
        // 三次反转：整体反转 -> 前 k 个反转 -> 后 n-k 个反转，O(n) 时间、O(1) 空间
        std::reverse(nums.begin(), nums.end());
        std::reverse(nums.begin(), nums.begin() + k);
        std::reverse(nums.begin() + k, nums.end());
    }
};
