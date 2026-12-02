class Solution {
public:
    void rotate(vector<vector<int>>& matrix) {
        int n = static_cast<int>(matrix.size());
        // 1. 沿主对角线转置
        for (int i = 0; i < n; ++i) {
            for (int j = i + 1; j < n; ++j) {
                std::swap(matrix[i][j], matrix[j][i]);
            }
        }
        // 2. 逐行左右反转，得到顺时针 90 度旋转
        for (int i = 0; i < n; ++i) {
            for (int l = 0, r = n - 1; l < r; ++l, --r) {
                std::swap(matrix[i][l], matrix[i][r]);
            }
        }
    }
};
