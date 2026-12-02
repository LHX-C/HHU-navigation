#include <clocale>
#include <cmath>
#include <cstdlib>
#include <iostream>
#include <limits>
#include <sstream>
#include <string>

#ifdef _WIN32
#define NOMINMAX
#include <windows.h>
#endif

using namespace std;

struct Road {
    int from;
    int to;
    int distance;
    bool mainRoad;
    double slopePercent = 0;
    int delay = 0;
    bool stairs = false;
};

struct Edge {
    int to;
    int next;
    int roadIndex;
    double slopePercent;
    bool closed;
};

enum class RoutePreference {
    Distance,
    Time,
    Accessible
};

enum class TravelMode {
    Walk,
    Bicycle
};

constexpr int PLACE_COUNT = 25;
constexpr int MAX_STOPS = 5;
constexpr int MAX_CHECKPOINTS = MAX_STOPS + 2;
constexpr int MAX_SLOPE_PERCENT = 30;
constexpr double INF = numeric_limits<double>::infinity();

struct RouteResult {
    bool reachable = false;
    int edges[PLACE_COUNT - 1]{};
    int edgeCount = 0;
    int distance = 0;
    int seconds = 0;
};

const string PLACE_NAMES[PLACE_COUNT] = {
    "北门", "西门", "东门", "南门", "图书馆",
    "公共教学楼", "学生服务中心", "行政楼", "人工智能与自动化学院楼", "信息科学与工程学院",
    "水土保持与应急管理学院", "经济与金融学院", "未来技术学院", "明义书院与国际交流中心", "学生宿舍一区",
    "一食堂", "学生宿舍二区", "二食堂", "学生宿舍三区", "三食堂",
    "体育运动区", "校医院", "机电学院与工程训练中心", "新能源与材料学院", "展览馆、音乐厅与剧场"
};

const string PLACE_GROUPS[PLACE_COUNT] = {
    "四个校门", "四个校门", "四个校门", "四个校门", "教学与学院",
    "教学与学院", "服务与餐饮", "教学与学院", "教学与学院", "教学与学院",
    "教学与学院", "教学与学院", "教学与学院", "文化与运动", "宿舍区",
    "服务与餐饮", "宿舍区", "服务与餐饮", "宿舍区", "服务与餐饮",
    "文化与运动", "服务与餐饮", "教学与学院", "教学与学院", "文化与运动"
};

// 各行依次记录起点、终点、距离、大路标志、正向坡度（%）、延迟和台阶。
// 大路分类和默认坡度均为演示数据。
const Road ROADS[] = {
    {0, 5, 180, true}, {0, 11, 240, true}, {0, 16, 300, true, 3}, {1, 15, 160, false, 0, 0, true},
    {1, 14, 220, true}, {1, 8, 320, false, 0, 90, true}, {2, 17, 230, true}, {2, 18, 180, true},
    {2, 21, 100, true}, {3, 20, 340, true}, {3, 22, 210, true}, {3, 23, 420, false},
    {5, 4, 120, true}, {5, 11, 150, false}, {5, 24, 190, false}, {5, 8, 260, true},
    {4, 6, 110, true}, {4, 7, 155, true}, {4, 24, 200, false}, {6, 7, 145, false},
    {6, 16, 220, true}, {6, 17, 190, true}, {6, 24, 130, false}, {7, 9, 290, true},
    {7, 18, 320, true}, {7, 22, 210, true, -3.5}, {7, 24, 130, true}, {8, 9, 150, true},
    {8, 12, 200, true, 4.5}, {8, 15, 190, true}, {9, 10, 150, true, 5.5}, {9, 14, 210, true},
    {10, 20, 160, true}, {10, 22, 410, false}, {12, 13, 150, true}, {13, 14, 250, true},
    {13, 15, 180, false}, {14, 20, 160, false}, {16, 17, 170, true, -2.5}, {17, 18, 220, false},
    {18, 19, 170, true}, {18, 21, 130, false}, {19, 23, 210, true}, {20, 22, 520, false},
    {22, 23, 160, true}, {22, 24, 190, false}, {4, 8, 235, true}, {6, 21, 300, false},
    {7, 3, 240, true}, {12, 11, 225, true}
};

constexpr int ROAD_COUNT = sizeof(ROADS) / sizeof(ROADS[0]);

// 邻接表用两个数组保存。每条物理道路的正反弧下标相邻。
int firstEdge[PLACE_COUNT];
Edge edges[2 * ROAD_COUNT];
bool lineInputConsumed = false;

void insertEdge(int index, int from, int to, int roadIndex) {
    edges[index] = {to, firstEdge[from], roadIndex, 0, false};
    firstEdge[from] = index;
}

int reverseEdgeIndex(int index) {
    return index % 2 == 0 ? index + 1 : index - 1;
}

void setRoadSlope(int roadIndex, double forwardSlopePercent) {
    edges[2 * roadIndex].slopePercent = forwardSlopePercent;
    edges[2 * roadIndex + 1].slopePercent = -forwardSlopePercent;
}

void buildRoadMap() {
    for (int& head : firstEdge) {
        head = -1;
    }
    for (int i = 0; i < ROAD_COUNT; ++i) {
        const Road& road = ROADS[i];
        insertEdge(2 * i, road.from, road.to, i);
        insertEdge(2 * i + 1, road.to, road.from, i);
        setRoadSlope(i, road.slopePercent);
    }
}

int readNumber(const string& prompt, int minimum, int maximum) {
    int value;
    while (true) {
        cout << prompt;
        if (cin >> value && value >= minimum && value <= maximum) {
            return value;
        }
        if (cin.eof()) {
            exit(0);
        }
        cout << "输入无效，请输入 " << minimum << " 到 " << maximum << " 之间的数字。\n";
        cin.clear();
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
    }
}

int readPlace(const string& prompt) {
    return readNumber(prompt, 1, PLACE_COUNT) - 1;
}

void waitForEnter() {
    cout << "\n按回车返回菜单……";
    if (!lineInputConsumed) {
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
    }
    lineInputConsumed = false;
    cin.get();
}

string durationText(int seconds) {
    if (seconds < 60) {
        return to_string(seconds) + " 秒";
    }
    int minutes = seconds / 60;
    string remainder = seconds % 60 == 0 ? "" : " " + to_string(seconds % 60) + " 秒";
    if (minutes < 60) {
        return to_string(minutes) + " 分钟" + remainder;
    }
    return to_string(minutes / 60) + " 小时 " + to_string(minutes % 60) + " 分钟" + remainder;
}

double boundedFactor(double factor, double lower, double upper) {
    if (factor < lower) return lower;
    if (factor > upper) return upper;
    return factor;
}

int edgeSeconds(const Edge& edge, TravelMode mode) {
    double slope = edge.slopePercent / 100.0;
    double speed = mode == TravelMode::Bicycle
        ? 4.20 * boundedFactor(1 - 7 * slope, 0.25, 1.40)
        : 1.25 * boundedFactor(1 - 3 * slope, 0.55, 1.30);
    const Road& road = ROADS[edge.roadIndex];
    return static_cast<int>(ceil(road.distance / speed)) + road.delay;
}

bool canUseEdge(const Edge& edge, TravelMode mode, RoutePreference preference) {
    if (edge.closed) {
        return false;
    }
    const Road& road = ROADS[edge.roadIndex];
    if (mode == TravelMode::Bicycle) {
        return road.mainRoad && !road.stairs;
    }
    return preference != RoutePreference::Accessible || !road.stairs;
}

double edgeCost(const Edge& edge, TravelMode mode, RoutePreference preference) {
    if (preference == RoutePreference::Time) {
        return edgeSeconds(edge, mode);
    }
    const Road& road = ROADS[edge.roadIndex];
    if (preference == RoutePreference::Accessible) {
        double slope = edge.slopePercent / 100.0;
        double uphill = slope > 0 ? slope : 0;
        double penalty = mode == TravelMode::Bicycle ? 12.0 : 6.0;
        return road.distance * (1 + penalty * uphill + 2 * std::abs(slope));
    }
    return road.distance;
}

// Dijkstra 逐轮线性选取当前代价最小的未确定顶点，再松弛其出弧。
void shortestPaths(int start, TravelMode mode, RoutePreference preference,
                   double bestCost[], int previousEdge[]) {
    bool visited[PLACE_COUNT]{};
    for (int i = 0; i < PLACE_COUNT; ++i) {
        bestCost[i] = INF;
        previousEdge[i] = -1;
    }
    bestCost[start] = 0;

    for (int step = 0; step < PLACE_COUNT; ++step) {
        int current = -1;
        for (int i = 0; i < PLACE_COUNT; ++i) {
            if (!visited[i] && (current == -1 || bestCost[i] < bestCost[current])) {
                current = i;
            }
        }
        if (current == -1 || bestCost[current] == INF) {
            break;
        }
        visited[current] = true;
        for (int i = firstEdge[current]; i != -1; i = edges[i].next) {
            const Edge& edge = edges[i];
            if (!canUseEdge(edge, mode, preference)) {
                continue;
            }
            double candidate = bestCost[current] + edgeCost(edge, mode, preference);
            if (candidate < bestCost[edge.to]) {
                bestCost[edge.to] = candidate;
                previousEdge[edge.to] = i;
            }
        }
    }
}

RouteResult findRoute(int start, int end, TravelMode mode, RoutePreference preference) {
    double bestCost[PLACE_COUNT];
    int previousEdge[PLACE_COUNT];
    shortestPaths(start, mode, preference, bestCost, previousEdge);
    if (bestCost[end] == INF) {
        return {};
    }

    RouteResult result;
    result.reachable = true;
    int stack[PLACE_COUNT - 1];
    int count = 0;
    for (int place = end; place != start;) {
        int index = previousEdge[place];
        stack[count++] = index;
        place = edges[reverseEdgeIndex(index)].to;
    }
    while (count > 0) {
        int index = stack[--count];
        const Edge& edge = edges[index];
        result.edges[result.edgeCount++] = index;
        result.distance += ROADS[edge.roadIndex].distance;
        result.seconds += edgeSeconds(edge, mode);
    }
    return result;
}

void printPlaceDirectory() {
    cout << "\n校园地点\n";
    const string groups[] = {"四个校门", "教学与学院", "宿舍区", "服务与餐饮", "文化与运动"};
    for (const string& group : groups) {
        cout << "\n【" << group << "】\n";
        for (int i = 0; i < PLACE_COUNT; ++i) {
            if (PLACE_GROUPS[i] == group) {
                cout << "  " << (i + 1 < 10 ? "0" : "") << i + 1 << "  " << PLACE_NAMES[i] << '\n';
            }
        }
    }
}

void browsePlaces() {
    cout << "\n当前示意图包含 " << PLACE_COUNT << " 个地点和 " << ROAD_COUNT << " 条室外道路。\n";
    printPlaceDirectory();
}

void searchPlace() {
    cin.ignore(numeric_limits<streamsize>::max(), '\n');
    cout << "输入地点名称或编号：";
    string query;
    getline(cin, query);
    lineInputConsumed = true;
    if (query.empty()) {
        cout << "没有输入搜索内容。\n";
        return;
    }

    bool found = false;
    for (int i = 0; i < PLACE_COUNT; ++i) {
        string id = to_string(i + 1);
        if (PLACE_NAMES[i].find(query) != string::npos || id == query) {
            cout << (i + 1 < 10 ? "0" : "") << i + 1 << "  " << PLACE_NAMES[i]
                 << "  ·  " << PLACE_GROUPS[i] << '\n';
            found = true;
        }
    }
    if (!found) {
        cout << "没有找到匹配地点，请检查名称或编号。\n";
    }
}

RoutePreference choosePreference() {
    cout << "\n路线偏好\n1. 距离最短\n"
         << "2. 更省时间（考虑坡度和拥挤耗时）\n"
         << "3. 平缓好走（避开台阶，并为坡度增加代价）\n";
    int choice = readNumber("请选择：", 1, 3);
    if (choice == 2) {
        return RoutePreference::Time;
    }
    if (choice == 3) {
        return RoutePreference::Accessible;
    }
    return RoutePreference::Distance;
}

TravelMode chooseTravelMode() {
    cout << "\n出行方式\n1. 步行\n2. 自行车（只走大路）\n";
    return readNumber("请选择：", 1, 2) == 2 ? TravelMode::Bicycle : TravelMode::Walk;
}

int stopMinutes(int place) {
    if (place == 15 || place == 17 || place == 19) {
        return 30;
    }
    return 0;
}

struct StopOrderSearch {
    double costs[MAX_CHECKPOINTS][MAX_CHECKPOINTS]{};
    bool used[MAX_STOPS]{};
    int currentOrder[MAX_STOPS]{};
    int bestOrder[MAX_STOPS]{};
    double bestCost = INF;
};

// 各段代价非负，已经不优于最佳解的前缀无需继续枚举。
void enumerateStopOrders(StopOrderSearch& search, int stopCount, int depth,
                         int previous, double total) {
    if (total >= search.bestCost) {
        return;
    }
    if (depth == stopCount) {
        double cost = total + search.costs[previous][stopCount + 1];
        if (cost < search.bestCost) {
            search.bestCost = cost;
            for (int i = 0; i < stopCount; ++i) {
                search.bestOrder[i] = search.currentOrder[i];
            }
        }
        return;
    }
    for (int i = 0; i < stopCount; ++i) {
        if (!search.used[i]) {
            int next = i + 1;
            search.used[i] = true;
            search.currentOrder[depth] = next;
            enumerateStopOrders(search, stopCount, depth + 1, next,
                                total + search.costs[previous][next]);
            search.used[i] = false;
        }
    }
}

bool chooseStopOrder(int checkpoints[], int stopCount, TravelMode mode, RoutePreference preference) {
    StopOrderSearch search;
    // 只需从起点和途经点出发。上、下坡不同，所以 D[i][j] 不能当成 D[j][i]。
    for (int i = 0; i <= stopCount; ++i) {
        double costs[PLACE_COUNT];
        int previousEdge[PLACE_COUNT];
        shortestPaths(checkpoints[i], mode, preference, costs, previousEdge);
        for (int j = 1; j <= stopCount + 1; ++j) {
            search.costs[i][j] = costs[checkpoints[j]];
        }
    }
    enumerateStopOrders(search, stopCount, 0, 0, 0);
    if (search.bestCost == INF) {
        return false;
    }
    int order[MAX_STOPS];
    for (int i = 0; i < stopCount; ++i) {
        order[i] = checkpoints[search.bestOrder[i]];
    }
    for (int i = 0; i < stopCount; ++i) {
        checkpoints[i + 1] = order[i];
    }
    return true;
}

string slopeText(double slopePercent) {
    if (slopePercent == 0) {
        return "平路";
    }
    ostringstream label;
    label << (slopePercent > 0 ? "上坡 " : "下坡 ") << std::abs(slopePercent) << '%';
    return label.str();
}

void planRoute() {
    printPlaceDirectory();
    int start = readPlace("\n起点编号：");
    int end = readPlace("终点编号：");
    TravelMode mode = chooseTravelMode();
    RoutePreference preference = choosePreference();
    int stopCount = readNumber("途经地点数量（0–5）：", 0, 5);

    int checkpoints[MAX_CHECKPOINTS]{};
    checkpoints[0] = start;
    checkpoints[stopCount + 1] = end;
    for (int position = 1; position <= stopCount;) {
        int stop = readPlace("途经地点编号：");
        bool duplicate = false;
        for (int i = 1; i < position; ++i) {
            if (checkpoints[i] == stop) {
                duplicate = true;
                break;
            }
        }
        if (stop == start || stop == end || duplicate) {
            cout << "途经地点不能和起终点相同，也不能重复。\n";
            continue;
        }
        checkpoints[position++] = stop;
    }

    if (stopCount > 1) {
        cout << "\n1. 按输入顺序前往\n2. 自动安排途经顺序\n";
        int choice = readNumber("请选择：", 1, 2);
        if (choice == 2 && !chooseStopOrder(checkpoints, stopCount, mode, preference)) {
            cout << "当前出行方式和道路状态下无法经过所有途经地点。\n";
            return;
        }
    }

    RouteResult segments[MAX_STOPS + 1];
    int totalDistance = 0;
    int totalSeconds = 0;
    for (int i = 0; i <= stopCount; ++i) {
        RouteResult& segment = segments[i];
        segment = findRoute(checkpoints[i], checkpoints[i + 1], mode, preference);
        if (!segment.reachable) {
            cout << "\n没有可通行路线：" << PLACE_NAMES[checkpoints[i]]
                 << " → " << PLACE_NAMES[checkpoints[i + 1]] << "。";
            if (mode == TravelMode::Bicycle) {
                cout << "自行车只能走未封闭的大路。";
            }
            cout << '\n';
            return;
        }
        totalDistance += segment.distance;
        totalSeconds += segment.seconds;
    }

    int dwellMinutes = 0;
    for (int i = 1; i <= stopCount; ++i) {
        dwellMinutes += stopMinutes(checkpoints[i]);
    }
    cout << "\n路线已生成\n";
    cout << "出行方式：" << (mode == TravelMode::Bicycle ? "自行车" : "步行") << '\n';
    if (preference == RoutePreference::Distance) {
        cout << "路线偏好：距离最短\n";
    } else if (preference == RoutePreference::Time) {
        cout << "路线偏好：更省时间\n";
    } else {
        cout << "路线偏好：平缓好走\n";
    }
    cout << "途经顺序：";
    for (int i = 1; i <= stopCount; ++i) {
        cout << PLACE_NAMES[checkpoints[i]];
        if (i < stopCount) {
            cout << " → ";
        }
    }
    if (stopCount == 0) {
        cout << "无";
    }
    cout << "\n总距离：" << totalDistance << " 米\n";
    cout << (mode == TravelMode::Bicycle ? "预计骑行：" : "预计步行：") << durationText(totalSeconds) << '\n';
    cout << "预计总耗时：" << durationText(totalSeconds + dwellMinutes * 60)
         << "（含途经点停留 " << dwellMinutes << " 分钟）\n";
    cout << "\n路线说明\n";
    for (int i = 0; i <= stopCount; ++i) {
        const RouteResult& segment = segments[i];
        cout << i + 1 << ". " << PLACE_NAMES[checkpoints[i]];
        for (int j = 0; j < segment.edgeCount; ++j) {
            const Edge& edge = edges[segment.edges[j]];
            cout << " → " << PLACE_NAMES[edge.to];
            if (edge.slopePercent != 0) {
                cout << "（" << slopeText(edge.slopePercent) << "）";
            }
        }
        cout << "，约 " << segment.distance << " 米，" << durationText(segment.seconds) << '\n';
    }
}

void showRoads() {
    cout << "\n道路列表（坡度为演示数据）\n";
    for (int i = 0; i < ROAD_COUNT; ++i) {
        const Road& road = ROADS[i];
        const Edge& forward = edges[2 * i];
        const Edge& backward = edges[2 * i + 1];
        cout << (i + 1 < 10 ? "0" : "") << i + 1 << ". "
             << PLACE_NAMES[road.from] << " ↔ " << PLACE_NAMES[road.to]
             << "（" << road.distance << " 米，" << (road.mainRoad ? "大路" : "小路") << "）";
        if (road.stairs) {
            cout << " [台阶]";
        }
        cout << "  正向：" << slopeText(forward.slopePercent)
             << (forward.closed ? " [已封闭]" : "")
             << "  反向：" << slopeText(backward.slopePercent)
             << (backward.closed ? " [已封闭]" : "") << '\n';
    }
}

void changeSlope() {
    showRoads();
    int index = readNumber("\n输入要设置坡度的道路编号：", 1, ROAD_COUNT) - 1;
    const Road& road = ROADS[index];
    cin.ignore(numeric_limits<streamsize>::max(), '\n');
    cout << "设置正向 [" << PLACE_NAMES[road.from] << " → " << PLACE_NAMES[road.to]
         << "] 的坡度。正数为上坡，负数为下坡，0 为平路，反向自动取相反值。\n";
    while (true) {
        cout << "输入 -30 到 30 的坡度百分数（例如 4.5）：";
        string input;
        if (!getline(cin, input)) {
            exit(0);
        }
        istringstream value(input);
        double percent;
        if (value >> percent) {
            value >> ws;
            if (value.eof() && isfinite(percent) && std::abs(percent) <= MAX_SLOPE_PERCENT) {
                setRoadSlope(index, percent);
                lineInputConsumed = true;
                cout << "坡度已更新。正向：" << slopeText(edges[2 * index].slopePercent)
                     << "，反向：" << slopeText(edges[2 * index + 1].slopePercent) << "。\n";
                return;
            }
        }
        cout << "请输入有效坡度。\n";
    }
}

void changeRoadState(bool close) {
    if (!close) {
        bool anyClosed = false;
        for (const Edge& edge : edges) {
            if (edge.closed) {
                anyClosed = true;
                break;
            }
        }
        if (!anyClosed) {
            cout << "\n当前没有封闭道路。\n";
            return;
        }
        cout << "\n1. 恢复指定道路\n2. 恢复全部道路\n";
        if (readNumber("请选择：", 1, 2) == 2) {
            for (Edge& edge : edges) {
                edge.closed = false;
            }
            cout << "所有道路均已恢复通行。\n";
            return;
        }
    }

    showRoads();
    int index = readNumber(close ? "\n输入要临时封闭的道路编号：" : "\n输入要恢复的道路编号：",
                           1, ROAD_COUNT) - 1;
    const Road& road = ROADS[index];
    cout << "1. 双向\n2. " << PLACE_NAMES[road.from] << " → " << PLACE_NAMES[road.to]
         << "\n3. " << PLACE_NAMES[road.to] << " → " << PLACE_NAMES[road.from] << '\n';
    int direction = readNumber("请选择操作方向：", 1, 3);
    if (direction != 3) {
        edges[2 * index].closed = close;
    }
    if (direction != 2) {
        edges[2 * index + 1].closed = close;
    }
    cout << (close ? "已封闭所选方向，下一次查询将避开。" : "所选方向已恢复通行。") << '\n';
}

void showMenu() {
    cout << "\n============================================================\n";
    cout << "  河海大学校园步行与自行车导航\n";
    cout << "============================================================\n";
    cout << "1. 浏览地点\n";
    cout << "2. 查找地点\n";
    cout << "3. 查询路线\n";
    cout << "4. 临时封闭道路\n";
    cout << "5. 恢复道路通行\n";
    cout << "6. 设置道路坡度\n";
    cout << "0. 退出\n";
}

int main() {
#ifdef _WIN32
    SetConsoleOutputCP(CP_UTF8);
    SetConsoleCP(CP_UTF8);
#endif
    setlocale(LC_ALL, "");
    buildRoadMap();

    while (true) {
        showMenu();
        int choice = readNumber("\n请选择功能：", 0, 6);
        if (choice == 0) {
            cout << "已退出校园导航。\n";
            return 0;
        }
        switch (choice) {
            case 1: browsePlaces(); break;
            case 2: searchPlace(); break;
            case 3: planRoute(); break;
            case 4: changeRoadState(true); break;
            case 5: changeRoadState(false); break;
            case 6: changeSlope(); break;
        }
        waitForEnter();
    }
}
