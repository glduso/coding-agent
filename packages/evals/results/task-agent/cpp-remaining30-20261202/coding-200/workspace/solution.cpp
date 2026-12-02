class Solution {
public:
    int numIslands(vector<vector<char>>& grid) {
        int m = static_cast<int>(grid.size());
        if (m == 0) return 0;
        int n = static_cast<int>(grid[0].size());
        int count = 0;
        vector<pair<int, int>> stack;
        stack.reserve(static_cast<size_t>(m) * static_cast<size_t>(n));
        const int dr[4] = {1, -1, 0, 0};
        const int dc[4] = {0, 0, 1, -1};
        for (int i = 0; i < m; ++i) {
            for (int j = 0; j < n; ++j) {
                if (grid[i][j] != '1') continue;
                ++count;
                grid[i][j] = '0';
                stack.clear();
                stack.push_back({i, j});
                while (!stack.empty()) {
                    auto [r, c] = stack.back();
                    stack.pop_back();
                    for (int k = 0; k < 4; ++k) {
                        int nr = r + dr[k];
                        int nc = c + dc[k];
                        if (nr < 0 || nr >= m || nc < 0 || nc >= n) continue;
                        if (grid[nr][nc] != '1') continue;
                        grid[nr][nc] = '0';
                        stack.push_back({nr, nc});
                    }
                }
            }
        }
        return count;
    }
};
