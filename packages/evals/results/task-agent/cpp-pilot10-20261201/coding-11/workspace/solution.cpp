#include <vector>
#include <algorithm>

using namespace std;

class Solution {
public:
    int maxArea(vector<int>& height) {
        int left = 0;
        int right = static_cast<int>(height.size()) - 1;
        long long best = 0;

        while (left < right) {
            int h = min(height[left], height[right]);
            long long area = static_cast<long long>(h) * static_cast<long long>(right - left);
            if (area > best) {
                best = area;
            }
            // 移动较短的一侧，才有可能获得更大的面积
            if (height[left] < height[right]) {
                ++left;
            } else {
                --right;
            }
        }

        return static_cast<int>(best);
    }
};
