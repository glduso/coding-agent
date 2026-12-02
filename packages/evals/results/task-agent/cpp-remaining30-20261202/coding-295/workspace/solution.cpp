class MedianFinder {
public:
    MedianFinder() {
        
    }
    
    void addNum(int num) {
        if (low.empty() || num <= low.top()) {
            low.push(num);
        } else {
            high.push(num);
        }
        // 平衡：low 的元素个数最多比 high 多 1
        if (low.size() > high.size() + 1) {
            high.push(low.top());
            low.pop();
        } else if (high.size() > low.size()) {
            low.push(high.top());
            high.pop();
        }
    }
    
    double findMedian() {
        if (low.size() > high.size()) {
            return static_cast<double>(low.top());
        }
        return (static_cast<double>(low.top()) + static_cast<double>(high.top())) / 2.0;
    }

private:
    std::priority_queue<int> low;                            // 较小的一半，大顶堆
    std::priority_queue<int, std::vector<int>, std::greater<int>> high;  // 较大的一半，小顶堆
};

/**
 * Your MedianFinder object will be instantiated and called as such:
 * MedianFinder* obj = new MedianFinder();
 * obj->addNum(num);
 * double param_2 = obj->findMedian();
 */
