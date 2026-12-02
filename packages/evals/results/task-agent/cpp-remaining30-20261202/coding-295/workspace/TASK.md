# 数据流的中位数
来源： https://leetcode.cn/problems/find-median-from-data-stream/
获取时间： 2026-12-01T01:55:38.816Z
题面 SHA256： cb9a8b6a962185b9b8a93f858175103ed6bebaaec07fe27ce7166ac6bfeadf83

## 官方完整题面（HTML）
<p><strong>中位数</strong>是有序整数列表中的中间值。如果列表的大小是偶数，则没有中间值，中位数是两个中间值的平均值。</p>

<ul>
	<li>例如 <code>arr = [2,3,4]</code>&nbsp;的中位数是 <code>3</code>&nbsp;。</li>
	<li>例如&nbsp;<code>arr = [2,3]</code> 的中位数是 <code>(2 + 3) / 2 = 2.5</code> 。</li>
</ul>

<p>实现 MedianFinder 类:</p>

<ul>
	<li>
	<p><code>MedianFinder()</code> 初始化 <code>MedianFinder</code>&nbsp;对象。</p>
	</li>
	<li>
	<p><code>void addNum(int num)</code> 将数据流中的整数 <code>num</code> 添加到数据结构中。</p>
	</li>
	<li>
	<p><code>double findMedian()</code> 返回到目前为止所有元素的中位数。与实际答案相差&nbsp;<code>10<sup>-5</sup></code>&nbsp;以内的答案将被接受。</p>
	</li>
</ul>

<p><strong>示例 1：</strong></p>

<pre>
<strong>输入</strong>
["MedianFinder", "addNum", "addNum", "findMedian", "addNum", "findMedian"]
[[], [1], [2], [], [3], []]
<strong>输出</strong>
[null, null, null, 1.5, null, 2.0]

<strong>解释</strong>
MedianFinder medianFinder = new MedianFinder();
medianFinder.addNum(1);    // arr = [1]
medianFinder.addNum(2);    // arr = [1, 2]
medianFinder.findMedian(); // 返回 1.5 ((1 + 2) / 2)
medianFinder.addNum(3);    // arr[1, 2, 3]
medianFinder.findMedian(); // return 2.0</pre>

<p><strong>提示:</strong></p>

<ul>
	<li><code>-10<sup>5</sup>&nbsp;&lt;= num &lt;= 10<sup>5</sup></code></li>
	<li>在调用 <code>findMedian</code>&nbsp;之前，数据结构中至少有一个元素</li>
	<li>最多&nbsp;<code>5 * 10<sup>4</sup></code>&nbsp;次调用&nbsp;<code>addNum</code>&nbsp;和&nbsp;<code>findMedian</code></li>
</ul>


## 官方 C++ 模板（必须遵守）
```cpp
class MedianFinder {
public:
    MedianFinder() {
        
    }
    
    void addNum(int num) {
        
    }
    
    double findMedian() {
        
    }
};

/**
 * Your MedianFinder object will be instantiated and called as such:
 * MedianFinder* obj = new MedianFinder();
 * obj->addNum(num);
 * double param_2 = obj->findMedian();
 */
```

## 评测接口适配
必须在 solution.cpp 中按上方力扣官方模板实现。严格保留函数名、参数顺序、参数类型和返回类型；类题保留类名、构造函数与方法签名。使用 C++17，保留 class Solution 及 public 方法；设计题保留其官方类。不要添加 TypeScript、solve(input)、main 或额外输入输出处理代码。ListNode、TreeNode 由平台和测试器提供，不要重复定义。返回链表／树节点对象，不能返回数组代替；void 函数必须原地修改传入对象。辅助函数可以添加。
input={operations:(['add',number]|['median'])[]}；维护数据流，仅按顺序返回中位数查询结果。每次查询前至少已插入一个数值。
以下 input 与公开示例仅描述测试数据的 JSON 编码，并非待实现函数签名；其中“返回数组”对链表／树题仅指测试器序列化后的输出，void 题指修改后的输入。测试器在外部构造真实链表／树、按官方参数调用函数，再序列化返回值；void 题检查原输入修改结果。数据流题由测试器创建 MedianFinder 并调用 addNum/findMedian。算法及复杂度要求以官方题面为准。
仅修改 solution.cpp，不得修改 public-tests.mjs。
补充本地公开示例：
[
  {
    "input": {
      "operations": [
        [
          "add",
          1
        ],
        [
          "add",
          2
        ],
        [
          "median"
        ],
        [
          "add",
          3
        ],
        [
          "median"
        ]
      ]
    },
    "expected": [
      1.5,
      2
    ]
  },
  {
    "input": {
      "operations": [
        [
          "add",
          -2
        ],
        [
          "median"
        ]
      ]
    },
    "expected": [
      -2
    ]
  }
]
