#include <bits/stdc++.h>
using namespace std;

class Solution {
public:
    void setZeroes(vector<vector<int>>& matrix) {
        const int m = static_cast<int>(matrix.size());
        if (m == 0) return;
        const int n = static_cast<int>(matrix[0].size());
        if (n == 0) return;

        bool firstRowZero = false;
        for (int j = 0; j < n; ++j) {
            if (matrix[0][j] == 0) { firstRowZero = true; break; }
        }
        bool firstColZero = false;
        for (int i = 0; i < m; ++i) {
            if (matrix[i][0] == 0) { firstColZero = true; break; }
        }

        for (int i = 1; i < m; ++i) {
            for (int j = 1; j < n; ++j) {
                if (matrix[i][j] == 0) {
                    matrix[i][0] = 0;
                    matrix[0][j] = 0;
                }
            }
        }

        for (int i = 1; i < m; ++i) {
            for (int j = 1; j < n; ++j) {
                if (matrix[i][0] == 0 || matrix[0][j] == 0) {
                    matrix[i][j] = 0;
                }
            }
        }

        if (firstRowZero) {
            for (int j = 0; j < n; ++j) matrix[0][j] = 0;
        }
        if (firstColZero) {
            for (int i = 0; i < m; ++i) matrix[i][0] = 0;
        }
    }
};

int main() {
    int pass = 0, total = 0;
    auto run = [&](vector<vector<int>> in, vector<vector<int>> exp, const char* n) {
        ++total;
        Solution s;
        s.setZeroes(in);
        bool ok = (in == exp);
        if (ok) ++pass;
        cout << n << (ok ? " PASS" : " FAIL") << "\n";
    };
    run({{1,1,1},{1,0,1},{1,1,1}}, {{1,0,1},{0,0,0},{1,0,1}}, "ex1");
    run({{0,1,2,0},{3,4,5,2},{1,3,1,5}}, {{0,0,0,0},{0,4,5,0},{0,3,1,0}}, "ex2");
    run({{1,2},{3,0}}, {{1,0},{0,0}}, "local1");
    run({{1,2,3}}, {{1,2,3}}, "local2");
    run({{0}}, {{0}}, "1x1zero");
    run({{1}}, {{1}}, "1x1nonzero");
    run({{1,0,1},{1,1,1}}, {{0,0,0},{1,0,1}}, "row0zero");
    run({{1,1,1},{0,1,1}}, {{0,1,1},{0,0,0}}, "col0zero");
    run({{0,0},{0,0}}, {{0,0},{0,0}}, "allzero");
    run({{1,2,3},{4,5,6}}, {{1,2,3},{4,5,6}}, "nozero");
    {
        vector<vector<int>> b(200, vector<int>(200, 5));
        b[123][45] = 0;
        Solution s; s.setZeroes(b);
        bool ok = true;
        for (int i = 0; i < 200; ++i)
            for (int j = 0; j < 200; ++j) {
                int w = (i == 123 || j == 45) ? 0 : 5;
                if (b[i][j] != w) ok = false;
            }
        ++total; if (ok) ++pass;
        cout << "big200 " << (ok ? "PASS" : "FAIL") << "\n";
    }
    {
        mt19937 rng(12345);
        int bad = 0;
        for (int t = 0; t < 300; ++t) {
            int m = 1 + rng() % 6, n = 1 + rng() % 6;
            vector<vector<int>> a(m, vector<int>(n));
            for (auto& r : a) for (auto& v : r) v = (int)(rng() % 3);
            vector<vector<int>> ref = a;
            vector<char> rz(m, 0), cz(n, 0);
            for (int i = 0; i < m; ++i) for (int j = 0; j < n; ++j)
                if (ref[i][j] == 0) { rz[i] = 1; cz[j] = 1; }
            for (int i = 0; i < m; ++i) for (int j = 0; j < n; ++j)
                if (rz[i] || cz[j]) ref[i][j] = 0;
            vector<vector<int>> cur = a;
            Solution s; s.setZeroes(cur);
            if (!(cur == ref)) ++bad;
        }
        ++total; if (bad == 0) ++pass;
        cout << "random300 " << (bad == 0 ? "PASS" : "FAIL") << " mismatch=" << bad << "\n";
    }
    cout << "SUMMARY " << pass << "/" << total << "\n";
    return pass == total ? 0 : 1;
}
