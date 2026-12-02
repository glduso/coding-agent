#include <vector>
using std::vector;

class Solution {
public:
    bool searchMatrix(vector<vector<int>>& matrix, int target) {
        const int m = static_cast<int>(matrix.size());
        if (m == 0) return false;
        const int n = static_cast<int>(matrix[0].size());
        if (n == 0) return false;

        // 从右上角开始阶梯式搜索：
        // 当前值 > target：该列下方都不小于当前值，整列排除，列左移；
        // 当前值 < target：该行左侧都不大于当前值，整行排除，行下移。
        int i = 0;
        int j = n - 1;
        while (i < m && j >= 0) {
            const int cur = matrix[i][j];
            if (cur == target) return true;
            if (cur > target) {
                --j;
            } else {
                ++i;
            }
        }
        return false;
    }
};
