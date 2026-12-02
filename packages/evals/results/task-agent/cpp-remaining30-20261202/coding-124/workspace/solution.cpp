/**
 * Definition for a binary tree node.
 * struct TreeNode {
 *     int val;
 *     TreeNode *left;
 *     TreeNode *right;
 *     TreeNode() : val(0), left(nullptr), right(nullptr) {}
 *     TreeNode(int x) : val(x), left(nullptr), right(nullptr) {}
 *     TreeNode(int x, TreeNode *left, TreeNode *right) : val(x), left(left), right(right) {}
 * };
 */
class Solution {
public:
    int maxPathSum(TreeNode* root) {
        int best = INT_MIN;
        gain(root, best);
        return best;
    }

private:
    // 返回以 node 为起点向下延伸的最大单侧增益（负增益截断为 0）
    int gain(TreeNode* node, int& best) {
        if (node == nullptr) return 0;
        int left = std::max(0, gain(node->left, best));
        int right = std::max(0, gain(node->right, best));
        // 以当前节点为最高点的路径和
        best = std::max(best, node->val + left + right);
        return node->val + std::max(left, right);
    }
};