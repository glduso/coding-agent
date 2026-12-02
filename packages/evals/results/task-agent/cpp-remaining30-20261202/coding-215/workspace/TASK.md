# 数组中的第K个最大元素
来源： https://leetcode.cn/problems/kth-largest-element-in-an-array/
获取时间： 2026-12-01T01:55:38.816Z
题面 SHA256： 8f73d3a1149d31b0acb1e740a184c6578427b346d90f56f3bfcc7eb25a289788

## 官方完整题面（HTML）
<p>给定整数数组 <code>nums</code> 和整数 <code>k</code>，请返回数组中第 <code><strong>k</strong></code> 个最大的元素。</p>

<p>请注意，你需要找的是数组排序后的第 <code>k</code> 个最大的元素，而不是第 <code>k</code> 个不同的元素。</p>

<p>你必须设计并实现时间复杂度为 <code>O(n)</code> 的算法解决此问题。</p>

<p>&nbsp;</p>

<p><strong>示例 1:</strong></p>

<pre>
<strong>输入:</strong> <code>[3,2,1,5,6,4],</code> k = 2
<strong>输出:</strong> 5
</pre>

<p><strong>示例&nbsp;2:</strong></p>

<pre>
<strong>输入:</strong> <code>[3,2,3,1,2,4,5,5,6], </code>k = 4
<strong>输出:</strong> 4</pre>

<p>&nbsp;</p>

<p><strong>提示： </strong></p>

<ul>
	<li><code>1 &lt;= k &lt;= nums.length &lt;= 10<sup>5</sup></code></li>
	<li><code>-10<sup>4</sup>&nbsp;&lt;= nums[i] &lt;= 10<sup>4</sup></code></li>
</ul>


## 官方 C++ 模板（必须遵守）
```cpp
class Solution {
public:
    int findKthLargest(vector<int>& nums, int k) {
        
    }
};
```

## 评测接口适配
必须在 solution.cpp 中按上方力扣官方模板实现。严格保留函数名、参数顺序、参数类型和返回类型；类题保留类名、构造函数与方法签名。使用 C++17，保留 class Solution 及 public 方法；设计题保留其官方类。不要添加 TypeScript、solve(input)、main 或额外输入输出处理代码。ListNode、TreeNode 由平台和测试器提供，不要重复定义。返回链表／树节点对象，不能返回数组代替；void 函数必须原地修改传入对象。辅助函数可以添加。
input={nums:number[],k:number}；返回第 k 大元素，重复值分别计数。1<=k<=length。
以下 input 与公开示例仅描述测试数据的 JSON 编码，并非待实现函数签名；其中“返回数组”对链表／树题仅指测试器序列化后的输出，void 题指修改后的输入。测试器在外部构造真实链表／树、按官方参数调用函数，再序列化返回值；void 题检查原输入修改结果。数据流题由测试器创建 MedianFinder 并调用 addNum/findMedian。算法及复杂度要求以官方题面为准。
仅修改 solution.cpp，不得修改 public-tests.mjs。
补充本地公开示例：
[
  {
    "input": {
      "nums": [
        3,
        1,
        5,
        2,
        4
      ],
      "k": 2
    },
    "expected": 4
  },
  {
    "input": {
      "nums": [
        2,
        2,
        1
      ],
      "k": 2
    },
    "expected": 2
  }
]
