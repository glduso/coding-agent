#include <vector>
#include <algorithm>
#include <climits>

using namespace std;

class Solution {
public:
    double findMedianSortedArrays(vector<int>& nums1, vector<int>& nums2) {
        // 在较短数组上二分划分点，复杂度 O(log(min(m, n)))
        const vector<int>& a = nums1;
        const vector<int>& b = nums2;
        if (a.size() > b.size()) return findMedianSortedArrays(nums2, nums1);

        const int m = static_cast<int>(a.size());
        const int n = static_cast<int>(b.size());
        const int half = (m + n + 1) / 2;  // 左半部分所需的元素个数

        int lo = 0, hi = m;
        while (lo <= hi) {
            int i = lo + (hi - lo) / 2;  // a 左半部分元素个数
            int j = half - i;            // b 左半部分元素个数

            int aLeft = (i == 0) ? INT_MIN : a[i - 1];
            int aRight = (i == m) ? INT_MAX : a[i];
            int bLeft = (j == 0) ? INT_MIN : b[j - 1];
            int bRight = (j == n) ? INT_MAX : b[j];

            if (aLeft <= bRight && bLeft <= aRight) {
                if ((m + n) % 2 == 1) {
                    return static_cast<double>(max(aLeft, bLeft));
                }
                return (static_cast<double>(max(aLeft, bLeft)) +
                        static_cast<double>(min(aRight, bRight))) / 2.0;
            } else if (aLeft > bRight) {
                hi = i - 1;  // a 划分点偏右，左移
            } else {
                lo = i + 1;  // a 划分点偏左，右移
            }
        }
        return 0.0;  // 输入保证合法，不会到达
    }
};
