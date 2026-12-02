class Solution {
public:
    int subarraySum(vector<int>& nums, int k) {
        unordered_map<long long, int> prefixCount;
        prefixCount.reserve(nums.size() * 2 + 1);
        prefixCount[0] = 1;
        long long sum = 0;
        int result = 0;
        for (int value : nums) {
            sum += value;
            auto it = prefixCount.find(sum - k);
            if (it != prefixCount.end()) {
                result += it->second;
            }
            ++prefixCount[sum];
        }
        return result;
    }
};
