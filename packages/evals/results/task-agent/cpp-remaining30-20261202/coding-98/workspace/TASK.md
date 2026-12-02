# 验证二叉搜索树
来源： https://leetcode.cn/problems/validate-binary-search-tree/
获取时间： 2026-12-01T01:55:38.816Z
题面 SHA256： 6eb3cc799cf28249ccb3750b0712a2b0be7e6bbb17208d3e8dcad204cff01d33

## 官方完整题面（HTML）
<p>给你一个二叉树的根节点 <code>root</code> ，判断其是否是一个有效的二叉搜索树。</p>

<p><strong>有效</strong> 二叉搜索树定义如下：</p>

<ul>
	<li>节点的左<span data-keyword="subtree">子树</span>只包含<strong>&nbsp;严格小于 </strong>当前节点的数。</li>
	<li>节点的右子树只包含 <strong>严格大于</strong> 当前节点的数。</li>
	<li>所有左子树和右子树自身必须也是二叉搜索树。</li>
</ul>

<p>&nbsp;</p>

<p><strong>示例 1：</strong></p>
<img alt="" src="https://assets.leetcode.com/uploads/2020/12/01/tree1.jpg" style="width: 302px; height: 182px;" />
<pre>
<strong>输入：</strong>root = [2,1,3]
<strong>输出：</strong>true
</pre>

<p><strong>示例 2：</strong></p>
<img alt="" src="https://assets.leetcode.com/uploads/2020/12/01/tree2.jpg" style="width: 422px; height: 292px;" />
<pre>
<strong>输入：</strong>root = [5,1,4,null,null,3,6]
<strong>输出：</strong>false
<strong>解释：</strong>根节点的值是 5 ，但是右子节点的值是 4 。
</pre>

<p>&nbsp;</p>

<p><strong>提示：</strong></p>

<ul>
	<li>树中节点数目范围在<code>[1, 10<sup>4</sup>]</code> 内</li>
	<li><code>-2<sup>31</sup> &lt;= Node.val &lt;= 2<sup>31</sup> - 1</code></li>
</ul>


## 官方 C++ 模板（必须遵守）
```cpp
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
        
    }
};
```

## 评测接口适配
必须在 solution.cpp 中按上方力扣官方模板实现。严格保留函数名、参数顺序、参数类型和返回类型；类题保留类名、构造函数与方法签名。使用 C++17，保留 class Solution 及 public 方法；设计题保留其官方类。不要添加 TypeScript、solve(input)、main 或额外输入输出处理代码。ListNode、TreeNode 由平台和测试器提供，不要重复定义。返回链表／树节点对象，不能返回数组代替；void 函数必须原地修改传入对象。辅助函数可以添加。
input={root:(number|null)[]}；使用紧凑层序编码，仅为非空父节点消费子节点槽位。判断是否为严格二叉搜索树，不允许重复值。
以下 input 与公开示例仅描述测试数据的 JSON 编码，并非待实现函数签名；其中“返回数组”对链表／树题仅指测试器序列化后的输出，void 题指修改后的输入。测试器在外部构造真实链表／树、按官方参数调用函数，再序列化返回值；void 题检查原输入修改结果。数据流题由测试器创建 MedianFinder 并调用 addNum/findMedian。算法及复杂度要求以官方题面为准。
仅修改 solution.cpp，不得修改 public-tests.mjs。
补充本地公开示例：
[
  {
    "input": {
      "root": [
        2,
        1,
        3
      ]
    },
    "expected": true
  },
  {
    "input": {
      "root": [
        5,
        1,
        7,
        null,
        null,
        4,
        8
      ]
    },
    "expected": false
  }
]
