class Solution {
public:
    vector<int> productExceptSelf(vector<int>& nums) {
        const size_t n = nums.size();
        vector<int> ans(n, 1);
        // ans[i] = nums[0..i-1] 的乘积
        for (size_t i = 1; i < n; ++i) {
            ans[i] = ans[i - 1] * nums[i - 1];
        }
        // 反向累乘右侧后缀积
        int suffix = 1;
        for (size_t i = n; i-- > 0;) {
            ans[i] *= suffix;
            suffix *= nums[i];
        }
        return ans;
    }
};