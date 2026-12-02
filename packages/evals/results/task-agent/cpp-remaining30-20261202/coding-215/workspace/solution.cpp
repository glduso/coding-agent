class Solution {
public:
    int findKthLargest(vector<int>& nums, int k) {
        int target = static_cast<int>(nums.size()) - k;
        int lo = 0;
        int hi = static_cast<int>(nums.size()) - 1;
        while (lo < hi) {
            int mid = lo + (hi - lo) / 2;
            // 三项取中，将中位数放到 lo 位置作为枢轴
            if (nums[mid] < nums[lo]) std::swap(nums[mid], nums[lo]);
            if (nums[hi] < nums[lo]) std::swap(nums[hi], nums[lo]);
            if (nums[hi] < nums[mid]) std::swap(nums[hi], nums[mid]);
            std::swap(nums[lo], nums[mid]);
            int pivot = nums[lo];
            // 三路分区：[lo, lt) < pivot, [lt, gt] == pivot, (gt, hi] > pivot
            int lt = lo;
            int gt = hi;
            int i = lo;
            while (i <= gt) {
                if (nums[i] < pivot) {
                    std::swap(nums[lt], nums[i]);
                    ++lt;
                    ++i;
                } else if (nums[i] > pivot) {
                    std::swap(nums[i], nums[gt]);
                    --gt;
                } else {
                    ++i;
                }
            }
            if (target < lt) {
                hi = lt - 1;
            } else if (target > gt) {
                lo = gt + 1;
            } else {
                return pivot;
            }
        }
        return nums[lo];
    }
};
