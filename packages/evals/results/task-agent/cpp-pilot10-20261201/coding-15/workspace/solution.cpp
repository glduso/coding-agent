class Solution {
public:
    vector<vector<int>> threeSum(vector<int>& nums) {
        vector<vector<int>> result;
        const int n = static_cast<int>(nums.size());
        if (n < 3) {
            return result;
        }
        sort(nums.begin(), nums.end());
        for (int i = 0; i + 2 < n; ++i) {
            if (nums[i] > 0) {
                break;
            }
            if (i > 0 && nums[i] == nums[i - 1]) {
                continue;
            }
            int left = i + 1;
            int right = n - 1;
            while (left < right) {
                const int sum = nums[i] + nums[left] + nums[right];
                if (sum == 0) {
                    result.push_back({nums[i], nums[left], nums[right]});
                    const int leftValue = nums[left];
                    const int rightValue = nums[right];
                    while (left < right && nums[left] == leftValue) {
                        ++left;
                    }
                    while (left < right && nums[right] == rightValue) {
                        --right;
                    }
                } else if (sum < 0) {
                    ++left;
                } else {
                    --right;
                }
            }
        }
        return result;
    }
};
