# 最小覆盖子串
来源： https://leetcode.cn/problems/minimum-window-substring/
获取时间： 2026-12-01T01:55:38.816Z
题面 SHA256： cc6bb2b9ecea550af7adf67ff70e55730702331171353f0bb0e49b2da973e8de

## 官方完整题面（HTML）
<p>给定两个字符串&nbsp;<code>s</code> 和&nbsp;<code>t</code>，长度分别是&nbsp;<code>m</code> 和&nbsp;<code>n</code>，返回 s 中的&nbsp;<strong>最短窗口 <span data-keyword="substring-nonempty">子串</span></strong>，使得该子串包含 <code>t</code> 中的每一个字符（<strong>包括重复字符</strong>）。如果没有这样的子串，返回空字符串<em>&nbsp;</em><code>""</code>。</p>

<p>测试用例保证答案唯一。</p>

<p>&nbsp;</p>

<p><strong>示例 1：</strong></p>

<pre>
<strong>输入：</strong>s = "ADOBECODEBANC", t = "ABC"
<strong>输出：</strong>"BANC"
<strong>解释：</strong>最小覆盖子串 "BANC" 包含来自字符串 t 的 'A'、'B' 和 'C'。
</pre>

<p><strong>示例 2：</strong></p>

<pre>
<strong>输入：</strong>s = "a", t = "a"
<strong>输出：</strong>"a"
<strong>解释：</strong>整个字符串 s 是最小覆盖子串。
</pre>

<p><strong>示例 3:</strong></p>

<pre>
<strong>输入:</strong> s = "a", t = "aa"
<strong>输出:</strong> ""
<strong>解释:</strong> t 中两个字符 'a' 均应包含在 s 的子串中，
因此没有符合条件的子字符串，返回空字符串。</pre>

<p>&nbsp;</p>

<p><strong>提示：</strong></p>

<ul>
	<li><code>m == s.length</code></li>
	<li><code>n == t.length</code></li>
	<li><code>1 &lt;= m, n &lt;= 10<sup>5</sup></code></li>
	<li><code>s</code> 和 <code>t</code> 由英文字母组成</li>
</ul>

<p>&nbsp;</p>
<strong>进阶：</strong>你能设计一个在 <code>O(m + n)</code> 时间内解决此问题的算法吗？

## 官方 C++ 模板（必须遵守）
```cpp
class Solution {
public:
    string minWindow(string s, string t) {
        
    }
};
```

## 评测接口适配
必须在 solution.cpp 中按上方力扣官方模板实现。严格保留函数名、参数顺序、参数类型和返回类型；类题保留类名、构造函数与方法签名。使用 C++17，保留 class Solution 及 public 方法；设计题保留其官方类。不要添加 TypeScript、solve(input)、main 或额外输入输出处理代码。ListNode、TreeNode 由平台和测试器提供，不要重复定义。返回链表／树节点对象，不能返回数组代替；void 函数必须原地修改传入对象。辅助函数可以添加。
input={s:string,t:string}；返回 s 中包含非空 t 全部字符及其重复次数的最短连续子串，不存在则返回 ''。用例的最小覆盖子串唯一。
以下 input 与公开示例仅描述测试数据的 JSON 编码，并非待实现函数签名；其中“返回数组”对链表／树题仅指测试器序列化后的输出，void 题指修改后的输入。测试器在外部构造真实链表／树、按官方参数调用函数，再序列化返回值；void 题检查原输入修改结果。数据流题由测试器创建 MedianFinder 并调用 addNum/findMedian。算法及复杂度要求以官方题面为准。
仅修改 solution.cpp，不得修改 public-tests.mjs。
补充本地公开示例：
[
  {
    "input": {
      "s": "xyabzc",
      "t": "abc"
    },
    "expected": "abzc"
  },
  {
    "input": {
      "s": "a",
      "t": "aa"
    },
    "expected": ""
  }
]
