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
    ListNode* removeNthFromEnd(ListNode* head, int n) {
        // dummy 哨兵结点，便于统一处理删除头结点的情况
        ListNode dummy(0, head);
        ListNode* fast = &dummy;
        ListNode* slow = &dummy;

        // fast 先前进 n 步
        for (int i = 0; i < n; ++i) {
            fast = fast->next;
        }

        // fast 与 slow 同步前进，直到 fast 到达链表末尾
        while (fast->next != nullptr) {
            fast = fast->next;
            slow = slow->next;
        }

        // 此时 slow->next 即为倒数第 n 个结点
        ListNode* target = slow->next;
        slow->next = target->next;
        delete target;

        return dummy.next;
    }
};