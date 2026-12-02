class Solution {
public:
    vector<int> findAnagrams(string s, string p) {
        vector<int> result;
        const int n = static_cast<int>(s.size());
        const int m = static_cast<int>(p.size());
        if (n < m) return result;

        int need[26] = {0};
        int window[26] = {0};
        for (char c : p) ++need[c - 'a'];
        for (int i = 0; i < m; ++i) ++window[s[i] - 'a'];

        auto matches = [&]() {
            for (int k = 0; k < 26; ++k) {
                if (need[k] != window[k]) return false;
            }
            return true;
        };

        if (matches()) result.push_back(0);
        for (int right = m; right < n; ++right) {
            ++window[s[right] - 'a'];
            --window[s[right - m] - 'a'];
            if (matches()) result.push_back(right - m + 1);
        }
        return result;
    }
};