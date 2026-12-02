class Solution {
public:
    bool exist(vector<vector<char>>& board, string word) {
        if (word.empty()) return true;
        if (board.empty() || board[0].empty()) return false;
        rows_ = static_cast<int>(board.size());
        cols_ = static_cast<int>(board[0].size());
        board_ = &board;
        word_ = &word;
        for (int r = 0; r < rows_; ++r) {
            for (int c = 0; c < cols_; ++c) {
                if (dfs(r, c, 0)) return true;
            }
        }
        return false;
    }

private:
    bool dfs(int r, int c, int index) {
        vector<vector<char>>& board = *board_;
        const string& word = *word_;
        if (r < 0 || r >= rows_ || c < 0 || c >= cols_) return false;
        char ch = board[r][c];
        if (ch != word[index]) return false;
        if (index + 1 == static_cast<int>(word.size())) return true;
        board[r][c] = '#';  // 原地标记已使用，避免同一单元格重复使用
        bool found = dfs(r + 1, c, index + 1) || dfs(r - 1, c, index + 1) ||
                     dfs(r, c + 1, index + 1) || dfs(r, c - 1, index + 1);
        board[r][c] = ch;  // 回溯恢复
        return found;
    }

    int rows_ = 0;
    int cols_ = 0;
    vector<vector<char>>* board_ = nullptr;
    const string* word_ = nullptr;
};
