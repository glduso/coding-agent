/**
 * Definition for singly-linked list.
 * struct ListNode {
 *     int val;
 *     ListNode *next;
 *     ListNode() : val(0), next(nullptr) {}
 *     ListNode(int x) : val(x), next(nullptr) {}
 *     ListNode(int x, ListNode *next) : val(x), next(next) {}
 * };
 */
class Solution {
public:
    ListNode* reverseKGroup(ListNode* head, int k) {
        ListNode dummy(0, head);
        ListNode* groupPrev = &dummy;

        while (true) {
            // 探测当前组是否有 k 个节点
            ListNode* probe = groupPrev;
            for (int i = 0; i < k; ++i) {
                probe = probe->next;
                if (!probe) return dummy.next;
            }
            ListNode* groupEnd = probe;          // 本组原最后一个节点
            ListNode* nextGroup = groupEnd->next;  // 下一组起点

            // 原地反转 [groupPrev->next, groupEnd] 这一段
            ListNode* prev = nextGroup;
            ListNode* cur = groupPrev->next;
            while (cur != nextGroup) {
                ListNode* nxt = cur->next;
                cur->next = prev;
                prev = cur;
                cur = nxt;
            }
            ListNode* newGroupHead = prev;        // 原 groupEnd
            ListNode* oldGroupHead = groupPrev->next;
            groupPrev->next = newGroupHead;
            groupPrev = oldGroupHead;
        }
    }
};