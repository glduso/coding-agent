# 岛屿数量
来源： https://leetcode.cn/problems/number-of-islands/
获取时间： 2026-12-01T01:55:38.816Z
题面 SHA256： 10a22fad93fdb92f5db5b577ba9b5645dac433300433a8c4101b1bffffe8473d

## 官方完整题面（HTML）
<p>给你一个由&nbsp;<code>'1'</code>（陆地）和 <code>'0'</code>（水）组成的的二维网格，请你计算网格中岛屿的数量。</p>

<p>岛屿总是被水包围，并且每座岛屿只能由水平方向和/或竖直方向上相邻的陆地连接形成。</p>

<p>此外，你可以假设该网格的四条边均被水包围。</p>

<p>&nbsp;</p>

<p><strong>示例 1：</strong></p>

<pre>
<strong>输入：</strong>grid = [
&nbsp; ['1','1','1','1','0'],
&nbsp; ['1','1','0','1','0'],
&nbsp; ['1','1','0','0','0'],
&nbsp; ['0','0','0','0','0']
]
<strong>输出：</strong>1
</pre>

<p><strong>示例 2：</strong></p>

<pre>
<strong>输入：</strong>grid = [
&nbsp; ['1','1','0','0','0'],
&nbsp; ['1','1','0','0','0'],
&nbsp; ['0','0','1','0','0'],
&nbsp; ['0','0','0','1','1']
]
<strong>输出：</strong>3
</pre>

<p>&nbsp;</p>

<p><strong>提示：</strong></p>

<ul>
	<li><code>m == grid.length</code></li>
	<li><code>n == grid[i].length</code></li>
	<li><code>1 &lt;= m, n &lt;= 300</code></li>
	<li><code>grid[i][j]</code> 的值为 <code>'0'</code> 或 <code>'1'</code></li>
</ul>


## 官方 C++ 模板（必须遵守）
```cpp
class Solution {
public:
    int numIslands(vector<vector<char>>& grid) {
        
    }
};
```

## 评测接口适配
必须在 solution.cpp 中按上方力扣官方模板实现。严格保留函数名、参数顺序、参数类型和返回类型；类题保留类名、构造函数与方法签名。使用 C++17，保留 class Solution 及 public 方法；设计题保留其官方类。不要添加 TypeScript、solve(input)、main 或额外输入输出处理代码。ListNode、TreeNode 由平台和测试器提供，不要重复定义。返回链表／树节点对象，不能返回数组代替；void 函数必须原地修改传入对象。辅助函数可以添加。
input={grid:string[][]}；矩形网格包含 '0' 或 '1'。统计上下左右四方向连通的陆地分量。
以下 input 与公开示例仅描述测试数据的 JSON 编码，并非待实现函数签名；其中“返回数组”对链表／树题仅指测试器序列化后的输出，void 题指修改后的输入。测试器在外部构造真实链表／树、按官方参数调用函数，再序列化返回值；void 题检查原输入修改结果。数据流题由测试器创建 MedianFinder 并调用 addNum/findMedian。算法及复杂度要求以官方题面为准。
仅修改 solution.cpp，不得修改 public-tests.mjs。
补充本地公开示例：
[
  {
    "input": {
      "grid": [
        [
          "1",
          "0"
        ],
        [
          "0",
          "1"
        ]
      ]
    },
    "expected": 2
  },
  {
    "input": {
      "grid": [
        [
          "0"
        ]
      ]
    },
    "expected": 0
  }
]
