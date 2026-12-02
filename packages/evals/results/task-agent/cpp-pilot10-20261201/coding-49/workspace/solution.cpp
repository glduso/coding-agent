class Solution {
public:
    vector<vector<string>> groupAnagrams(vector<string>& strs) {
        unordered_map<string, vector<string>> groups;
        groups.reserve(strs.size());
        for (const string& s : strs) {
            int count[26] = {0};
            for (char c : s) {
                ++count[c - 'a'];
            }
            string key;
            key.reserve(26 + 20);
            for (int i = 0; i < 26; ++i) {
                key += to_string(count[i]);
                key += ',';
            }
            groups[key].push_back(s);
        }
        vector<vector<string>> result;
        result.reserve(groups.size());
        for (auto& entry : groups) {
            result.push_back(std::move(entry.second));
        }
        return result;
    }
};
