class Solution {
public:
    string minWindow(string s, string t) {
        if (s.empty() || t.empty() || s.size() < t.size()) return "";

        // need[c] > 0：窗口中还缺少字符 c 的数量；need[c] < 0：窗口中字符 c 的富余数量
        vector<int> need(128, 0);
        int required = 0; // t 中不同字符的种类数
        for (size_t i = 0; i < t.size(); ++i) {
            unsigned char c = static_cast<unsigned char>(t[i]);
            if (need[c]++ == 0) ++required;
        }

        int left = 0;
        int matched = 0; // 已满足数量的字符种类数
        int bestLen = INT_MAX;
        int bestStart = 0;
        const int n = static_cast<int>(s.size());

        for (int right = 0; right < n; ++right) {
            unsigned char rc = static_cast<unsigned char>(s[right]);
            if (--need[rc] == 0) ++matched; // 该字符需求刚好被满足

            while (matched == required) {
                if (right - left + 1 < bestLen) {
                    bestLen = right - left + 1;
                    bestStart = left;
                }
                unsigned char lc = static_cast<unsigned char>(s[left]);
                if (++need[lc] > 0) --matched; // 移出后该字符不再被满足
                ++left;
            }
        }

        return bestLen == INT_MAX ? string() : s.substr(bestStart, bestLen);
    }
};
