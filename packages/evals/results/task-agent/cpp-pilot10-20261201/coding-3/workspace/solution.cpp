class Solution {
public:
    int lengthOfLongestSubstring(string s) {
        int last[256];
        for (int i = 0; i < 256; ++i) last[i] = -1;
        int best = 0;
        int left = 0;
        for (int right = 0; right < static_cast<int>(s.size()); ++right) {
            unsigned char c = static_cast<unsigned char>(s[right]);
            if (last[c] >= left) left = last[c] + 1;
            last[c] = right;
            if (right - left + 1 > best) best = right - left + 1;
        }
        return best;
    }
};
