class Solution {
public:
    bool canFinish(int numCourses, vector<vector<int>>& prerequisites) {
        vector<vector<int>> graph(numCourses);
        vector<int> indegree(numCourses, 0);
        for (const auto& p : prerequisites) {
            int from = p[1];
            int to = p[0];
            graph[from].push_back(to);
            ++indegree[to];
        }

        vector<int> queue;
        queue.reserve(numCourses);
        for (int i = 0; i < numCourses; ++i) {
            if (indegree[i] == 0) queue.push_back(i);
        }

        int finished = 0;
        for (size_t head = 0; head < queue.size(); ++head) {
            int course = queue[head];
            ++finished;
            for (int next : graph[course]) {
                if (--indegree[next] == 0) queue.push_back(next);
            }
        }

        return finished == numCourses;
    }
};
