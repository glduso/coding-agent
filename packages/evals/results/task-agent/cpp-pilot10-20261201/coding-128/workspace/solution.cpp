#include <vector>
#include <unordered_set>

using namespace std;

class Solution {
public:
    int longestConsecutive(vector<int>& nums) {
        unordered_set<int> values(nums.begin(), nums.end());
        int best = 0;
        for (int v : values) {
            if (values.count(v - 1)) continue;  // 只从序列起点开始扩展
            int cur = v;
            int len = 1;
            while (values.count(cur + 1)) {
                ++cur;
                ++len;
            }
            if (len > best) best = len;
        }
        return best;
    }
};
