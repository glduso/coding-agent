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
    TreeNode* buildTree(vector<int>& preorder, vector<int>& inorder) {
        unordered_map<int, int> pos;
        pos.reserve(inorder.size() * 2);
        for (int i = 0; i < static_cast<int>(inorder.size()); ++i) {
            pos[inorder[i]] = i;
        }
        return build(preorder, 0, pos, 0, static_cast<int>(inorder.size()) - 1);
    }

private:
    TreeNode* build(const vector<int>& preorder, int preIndex,
                    const unordered_map<int, int>& pos, int inLeft, int inRight) {
        if (inLeft > inRight || preIndex >= static_cast<int>(preorder.size())) {
            return nullptr;
        }
        int rootVal = preorder[preIndex];
        auto it = pos.find(rootVal);
        if (it == pos.end()) {
            return nullptr;
        }
        int mid = it->second;
        // 左子树在前序中紧随根节点，占 mid - inLeft 个元素
        int leftSize = mid - inLeft;
        TreeNode* root = new TreeNode(rootVal);
        root->left = build(preorder, preIndex + 1, pos, inLeft, mid - 1);
        root->right = build(preorder, preIndex + 1 + leftSize, pos, mid + 1, inRight);
        return root;
    }
};
