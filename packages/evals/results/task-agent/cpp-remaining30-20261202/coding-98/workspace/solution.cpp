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
    bool isValidBST(TreeNode* root) {
        // 中序遍历应为严格递增序列
        long long prev = 0;
        bool hasPrev = false;
        TreeNode* node = root;
        std::vector<TreeNode*> stack;
        while (node != nullptr || !stack.empty()) {
            while (node != nullptr) {
                stack.push_back(node);
                node = node->left;
            }
            node = stack.back();
            stack.pop_back();
            if (hasPrev && static_cast<long long>(node->val) <= prev) {
                return false;
            }
            prev = static_cast<long long>(node->val);
            hasPrev = true;
            node = node->right;
        }
        return true;
    }
};
